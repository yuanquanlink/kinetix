/**
 * KINETIX 小程序 · 识别层（VKSession）
 *
 * 职责：调用微信 VKSession 检测人体关键点，并把结果**重排成 MediaPipe 33 点格式**，
 * 这样算法层（pose-core.ts）可以零改动复用。
 *
 * 关键设计：
 * - 算法层继续用 MediaPipe 的「逻辑索引」（11/12 肩、23/24 髋、25/26 膝、27/28 踝、0 鼻）
 * - 本文件负责把 VKSession 的 N 个点按 VK_INDEX 映射塞进这 33 个位置
 * - 未映射的位置留空，算法层会通过 visibility 过滤掉
 */

import type { Landmark } from './pose-core'

/** 一帧检测结果 */
export type PoseFrame = {
  pose: Landmark[]
  /** 整体置信度 0~1 */
  score: number
  /** 检测耗时 ms */
  cost: number
  /** 关键点总数（用于确认 VKSession 返回多少个点） */
  rawCount: number
}

/**
 * VKSession 关键点索引映射表 —— **必须真机校准后填写**。
 *
 * 校准方法：跑 PoC 的「静态图检测」页（KINETIX-miniapp-poc），
 * 看标注图上每个索引号落在哪个身体部位，然后填到下面。
 *
 * 例如 shoulderLeft: 3 表示「VKSession 数组里第 3 个点是人体左肩」。
 * 注意左右不要弄反（以画面位置为准）。
 */
export const VK_INDEX = {
  head: null as number | null,
  neck: null as number | null,
  shoulderLeft: null as number | null,
  shoulderRight: null as number | null,
  hipLeft: null as number | null,
  hipRight: null as number | null,
  kneeLeft: null as number | null,
  kneeRight: null as number | null,
  ankleLeft: null as number | null,
  ankleRight: null as number | null,
}

/** 映射是否已校准（至少肩与髋齐了才够算体态指标） */
export function isIndexMapped(): boolean {
  return (
    VK_INDEX.shoulderLeft !== null &&
    VK_INDEX.shoulderRight !== null &&
    VK_INDEX.hipLeft !== null &&
    VK_INDEX.hipRight !== null
  )
}

/** MediaPipe 33 点里我们实际用到的索引 → VK_INDEX 的对应关系 */
const MP_FROM_VK: Array<[number, number | null]> = [
  [0, VK_INDEX.head],
  [11, VK_INDEX.shoulderLeft],
  [12, VK_INDEX.shoulderRight],
  [23, VK_INDEX.hipLeft],
  [24, VK_INDEX.hipRight],
  [25, VK_INDEX.kneeLeft],
  [26, VK_INDEX.kneeRight],
  [27, VK_INDEX.ankleLeft],
  [28, VK_INDEX.ankleRight],
]

/**
 * 把 VKSession 的关键点重排成 MediaPipe 33 点格式。
 * 未映射或缺失的位置为 undefined，算法层会用 visibility 判定后跳过。
 */
export function remapToMediaPipe(points: any[], confidence: number[]): Landmark[] {
  const out: Landmark[] = new Array(33)

  for (const [mpIndex, vkIndex] of MP_FROM_VK) {
    if (vkIndex === null) continue
    const source = points[vkIndex]
    if (!source) continue
    out[mpIndex] = {
      x: source.x,
      y: source.y,
      visibility: confidence && confidence[vkIndex] !== undefined ? confidence[vkIndex] : 1,
    }
  }

  // 补全未映射位置，避免算法层读到 undefined 报错
  for (let i = 0; i < 33; i += 1) {
    if (!out[i]) out[i] = { x: 0, y: 0, visibility: 0 }
  }

  return out
}

/** 按最长边等比缩放，控制解码开销 */
export function fitSize(width: number, height: number, maxEdge: number) {
  const scale = Math.min(1, maxEdge / Math.max(width, height))
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

/**
 * 创建并启动 body 检测会话。
 * mode 2 = 手动传入静态图像；mode 1 = 摄像头实时。
 * 注意：`version: 'v1'` 是社区实践必需的参数，缺少会返回 2003000 会话不可用。
 */
export function createBodySession(mode: 1 | 2 = 2): Promise<any> {
  return new Promise((resolve, reject) => {
    let session: any
    try {
      session = (wx as any).createVKSession({
        track: { body: { mode } },
        version: 'v1',
      })
    } catch (err) {
      reject(new Error('当前设备或微信版本不支持 VKSession（需基础库 2.28.0+，鸿蒙暂不支持）'))
      return
    }

    session.start((errno: number) => {
      if (errno) {
        const hint =
          errno === 2003000
            ? '会话不可用：鸿蒙版微信暂不支持 VKSession，请换安卓或 iOS'
            : `VKSession 启动失败（errno ${errno}）`
        reject(new Error(hint))
        return
      }
      resolve(session)
    })
  })
}

/** 把图片解码成 RGBA 像素数据（detectBody 要的是像素数据，不是图片文件） */
export function decodeToRgba(
  filePath: string,
  width: number,
  height: number,
): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    let canvas: any
    try {
      canvas = (wx as any).createOffscreenCanvas({ type: '2d', width, height })
    } catch (err) {
      reject(new Error('图片解码环境不可用'))
      return
    }

    const ctx = canvas.getContext('2d')
    const image = canvas.createImage()
    image.onload = () => {
      try {
        ctx.drawImage(image, 0, 0, width, height)
        const imageData = ctx.getImageData(0, 0, width, height)
        resolve(imageData.data.buffer)
      } catch (err) {
        reject(new Error('图片像素读取失败'))
      }
    }
    image.onerror = () => reject(new Error('图片无法读取，请换用 JPG 或 PNG'))
    image.src = filePath
  })
}

/** 读取图片宽高 */
function getImageInfo(src: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    ;(wx as any).getImageInfo({
      src,
      success: (res: any) => resolve({ width: res.width, height: res.height }),
      fail: () => reject(new Error('图片信息读取失败')),
    })
  })
}

/**
 * 用会话检测单张图片，返回 MediaPipe 33 点格式的关键点。
 * 每调一次 detectBody 会触发一次 updateAnchors 事件。
 */
export function detectOnce(
  session: any,
  filePath: string,
  maxEdge = 640,
): Promise<PoseFrame> {
  return new Promise((resolve, reject) => {
    getImageInfo(filePath)
      .then((info) => {
        const size = fitSize(info.width, info.height, maxEdge)

        return decodeToRgba(filePath, size.width, size.height).then((frameBuffer) => {
          let settled = false
          const timer = setTimeout(() => {
            if (settled) return
            settled = true
            session.off('updateAnchors', handler)
            reject(new Error('检测超时，请重试'))
          }, 15000)

          const handler = (anchors: any[]) => {
            if (settled) return
            settled = true
            clearTimeout(timer)
            session.off('updateAnchors', handler)

            const anchor = anchors && anchors[0]
            if (!anchor || !anchor.points || !anchor.points.length) {
              reject(new Error('没有检测到完整人体，请让全身入镜并保持站立'))
              return
            }

            resolve({
              pose: remapToMediaPipe(anchor.points, anchor.confidence || []),
              score: anchor.score ?? 0.8,
              cost: 0,
              rawCount: anchor.points.length,
            })
          }

          session.on('updateAnchors', handler)
          session.detectBody({
            frameBuffer,
            width: size.width,
            height: size.height,
            scoreThreshold: 0.5,
            sourceType: 1,
          })
        })
      })
      .catch(reject)
  })
}
