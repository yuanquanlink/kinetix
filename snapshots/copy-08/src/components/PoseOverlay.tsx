import { Canvas, Image, View } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { useEffect } from 'react'
import type { Landmark } from '../lib/body-report'

const CONNECTIONS = [[0,11],[0,12],[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28]]

export default function PoseOverlay({ id, src, landmarks }: { id: string; src: string; landmarks: Landmark[] }) {
  useEffect(() => {
    Taro.nextTick(() => {
      const context = Taro.createCanvasContext(id)
      const visible = new Map(landmarks.filter((item) => item.visibility >= .5).map((item) => [item.index, item]))
      context.setLineWidth(2)
      context.setStrokeStyle('#c9ff38')
      context.setFillStyle('#c9ff38')
      for (const [from, to] of CONNECTIONS) {
        const a = visible.get(from)
        const b = visible.get(to)
        if (!a || !b) continue
        context.beginPath(); context.moveTo(a.x * 300, a.y * 150); context.lineTo(b.x * 300, b.y * 150); context.stroke()
      }
      visible.forEach((item) => { context.beginPath(); context.arc(item.x * 300, item.y * 150, 3, 0, Math.PI * 2); context.fill() })
      context.draw()
    })
  }, [id, landmarks])
  return <View className='pose-overlay'><Image className='pose-image' src={src} mode='aspectFill' /><Canvas className='pose-canvas' canvasId={id} /></View>
}
