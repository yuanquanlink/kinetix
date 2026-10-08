import Taro from '@tarojs/taro'
import {
  API_BASE_URL,
  CLOUDBASE_ENV_ID,
  CLOUDBASE_SERVICE,
  USE_CLOUDBASE_CONTAINER,
} from '../config/runtime'

export type TransportMethod = 'GET' | 'POST' | 'PATCH' | 'DELETE'

type TransportOptions = {
  method?: TransportMethod
  data?: unknown
  header?: Record<string, string>
  timeout?: number
}

export function isWeapp() {
  return Taro.getEnv() === Taro.ENV_TYPE.WEAPP
}

let cloudReady: Promise<void> | null = null

export function usingCloudContainer() {
  return isWeapp() && USE_CLOUDBASE_CONTAINER
}

export function transportConfigured() {
  return usingCloudContainer()
    ? Boolean(CLOUDBASE_ENV_ID && CLOUDBASE_SERVICE)
    : /^https?:\/\//.test(API_BASE_URL)
}

export function initCloudContainer() {
  if (!usingCloudContainer()) return Promise.resolve()
  if (!cloudReady) {
    cloudReady = Promise.resolve(Taro.cloud.init({
      env: CLOUDBASE_ENV_ID,
      traceUser: true,
    })).then(() => undefined)
  }
  return cloudReady
}

export async function transportRequest<T>(path: string, options: TransportOptions = {}) {
  const method = options.method || 'GET'
  if (usingCloudContainer()) {
    await initCloudContainer()
    return Taro.cloud.callContainer<T>({
      config: { env: CLOUDBASE_ENV_ID },
      path,
      method,
      data: options.data as any,
      header: {
        'X-WX-SERVICE': CLOUDBASE_SERVICE,
        ...options.header,
      },
      timeout: options.timeout || 30000,
    })
  }
  return Taro.request<T>({
    url: `${API_BASE_URL}${path}`,
    method,
    data: options.data,
    header: options.header,
    timeout: options.timeout || 30000,
  })
}

function contentTypeFor(path: string) {
  const lower = path.toLowerCase()
  if (lower.endsWith('.png')) return 'image/png'
  if (lower.endsWith('.webp')) return 'image/webp'
  if (lower.endsWith('.mov')) return 'video/quicktime'
  if (lower.endsWith('.mp4')) return 'video/mp4'
  return 'image/jpeg'
}

export async function readLocalFileBase64(filePath: string, maximumBytes: number) {
  if (!isWeapp()) throw new Error('当前环境不支持小程序文件读取')
  const fileInfo = await Taro.getFileInfo({ filePath })
  const size = 'size' in fileInfo ? fileInfo.size : 0
  if (size > maximumBytes) {
    throw new Error(`文件过大，请控制在 ${Math.floor(maximumBytes / 1024 / 1024)}MB 以内`)
  }
  const data = await new Promise<string>((resolve, reject) => {
    Taro.getFileSystemManager().readFile({
      filePath,
      encoding: 'base64',
      success: (result) => resolve(String(result.data)),
      fail: reject,
    })
  })
  return {
    filename: filePath.split('/').pop() || 'upload.jpg',
    content_type: contentTypeFor(filePath),
    data_base64: data,
  }
}
