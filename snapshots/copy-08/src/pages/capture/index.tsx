import { Button, Camera, Text, View } from '@tarojs/components'
import Taro, { useLoad, useUnload } from '@tarojs/taro'
import { useRef, useState } from 'react'
import './index.scss'

type ViewName = 'front' | 'side' | 'back'
const labels = { front: '正面', side: '侧面', back: '背面' }

export default function CapturePage() {
  const [view, setView] = useState<ViewName>('front')
  const [seconds, setSeconds] = useState(0)
  const [brightness, setBrightness] = useState(80)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)
  const frameListener = useRef<any>(null)
  const frameCount = useRef(0)

  useLoad((options) => {
    setView((options.view as ViewName) || 'front')
    timer.current = setInterval(() => setSeconds((value) => value + 1), 1000)
    const camera = Taro.createCameraContext() as any
    try {
      frameListener.current = camera.onCameraFrame?.((frame: { data: ArrayBuffer }) => {
        frameCount.current += 1
        if (frameCount.current % 5 !== 0) return
        const pixels = new Uint8Array(frame.data)
        let sum = 0, count = 0
        for (let index = 0; index < pixels.length; index += 256) { sum += pixels[index]; count += 1 }
        if (count) setBrightness(Math.round(sum / count))
      })
      frameListener.current?.start?.()
    } catch { /* 部分基础库不支持帧监听，拍摄后仍会由后端核验。 */ }
  })
  useUnload(() => { if (timer.current) clearInterval(timer.current); frameListener.current?.stop?.() })

  const tooDark = brightness < 35
  const level = tooDark ? 'red' : seconds < 3 ? 'yellow' : 'green'
  const viewPrompt = view === 'front' ? '正对镜头，双脚与肩同宽，手臂自然分开' : view === 'side' ? '身体转至完全侧面，目视前方，双脚并拢' : '背对镜头，肩背自然展开，双脚与肩同宽'
  const prompt = tooDark ? '光线有点暗，请到亮处' : seconds < 3 ? viewPrompt : `保持${labels[view]}站姿，全身留在轮廓内`
  const takePhoto = async () => {
    if (tooDark) return Taro.showToast({ title: '请先改善光线', icon: 'none' })
    try {
      const result = await new Promise<{ tempImagePath: string }>((resolve, reject) => {
        Taro.createCameraContext().takePhoto({ quality: 'high', success: resolve, fail: reject })
      })
      const channel = (Taro.getCurrentInstance().page as any)?.getOpenerEventChannel?.()
      channel?.emit?.('acceptPhoto', result.tempImagePath)
      await Taro.navigateBack()
    } catch { Taro.showToast({ title: '没有完成拍摄，请重试', icon: 'none' }) }
  }

  return <View className={`capture-page ${level}`}>
    <Camera className='camera' devicePosition='back' flash='off' frameSize='medium' onError={() => Taro.showToast({ title: '请允许使用摄像头', icon: 'none' })} />
    <View className='camera-shade' />
    <View className='capture-prompt'><Text>{prompt}</Text><Text>拍摄后会检查完整入镜、居中、占比、倾斜和光线</Text></View>
    <View className={`silhouette silhouette-${view}`}><View className='guide-head' /><View className='guide-body' /><View className='guide-arms' /><View className='guide-legs' /><Text className='orientation-mark'>{view === 'side' ? '← 面向左侧' : view === 'back' ? '背面' : '正面'}</Text></View>
    <View className='capture-actions'><Text className='capture-note'>{seconds >= 15 ? '已进入宽容模式：可以先拍，系统会在拍后核验' : level === 'yellow' ? '稍微调整后再拍，按钮仍可使用' : '很好，保持住'}</Text><Button className='shutter' disabled={tooDark} onClick={takePhoto}><View /></Button><Text className='capture-meta'>{labels[view]} · 亮度 {brightness}</Text></View>
  </View>
}
