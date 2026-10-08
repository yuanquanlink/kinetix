import { View, Text, Button, Image } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { useRef, useState } from 'react'
import {
  createBodySession,
  detectOnce,
  isIndexMapped,
  type PoseFrame,
} from '../../lib/vk-session'
import { calculateAssessment, type AnalysisProfile, type AssessmentResult } from '../../lib/pose-core'
import './index.scss'

type Slot = 'front' | 'side'

export default function Assess() {
  const [front, setFront] = useState('')
  const [side, setSide] = useState('')
  const [status, setStatus] = useState('添加正面与侧面各一张全身照')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [frames, setFrames] = useState<{ front?: PoseFrame; side?: PoseFrame }>({})
  const [report, setReport] = useState<AssessmentResult | null>(null)
  const sessionRef = useRef<any>(null)

  const pick = async (slot: Slot) => {
    try {
      const res: any = await Taro.chooseMedia({
        count: 1,
        mediaType: ['image'],
        sourceType: ['camera', 'album'],
        sizeType: ['compressed'],
      })
      const path = res?.tempFiles?.[0]?.tempFilePath
      if (!path) return
      if (slot === 'front') setFront(path)
      else setSide(path)
      setError('')
      setStatus('已添加，继续添加另一张')
    } catch (err) {
      // 用户取消选择，忽略
    }
  }

  const ensureSession = async () => {
    if (sessionRef.current) return sessionRef.current
    setStatus('正在启动识别引擎…')
    const session = await createBodySession(2)
    sessionRef.current = session
    return session
  }

  const resetSession = () => {
    if (sessionRef.current) {
      try {
        sessionRef.current.destroy()
      } catch (err) {
        // 忽略
      }
      sessionRef.current = null
    }
  }

  const analyze = async () => {
    if (!front || !side) {
      setError('正面和侧面各需要一张全身照')
      return
    }
    setBusy(true)
    setError('')
    setReport(null)
    setFrames({})
    try {
      const session = await ensureSession()

      setStatus('正在分析正面照…')
      const frontFrame = await detectOnce(session, front)

      setStatus('正在分析侧面照…')
      const sideFrame = await detectOnce(session, side)

      setFrames({ front: frontFrame, side: sideFrame })

      if (!isIndexMapped()) {
        setStatus('关键点识别成功，但索引映射尚未校准')
        setError(
          'VK_INDEX 还没填，暂时算不出肩髋比与轴线指标。请先在 PoC 的「静态图检测」页看标注图，把索引填进 src/lib/vk-session.ts。',
        )
        return
      }

      const profile: AnalysisProfile = {
        goal: 'shape',
        heightCm: 170,
        experience: 'regular',
        equipment: ['徒手'],
      }

      const result = calculateAssessment(
        profile,
        frontFrame.pose,
        sideFrame.pose,
        { width: 640, height: 853 },
        { width: 640, height: 853 },
        (frontFrame.score + sideFrame.score) / 2,
      )

      setReport(result)
      setStatus('分析完成')
    } catch (err: any) {
      setError(err?.message || String(err))
      setStatus('分析失败')
      resetSession()
    } finally {
      setBusy(false)
    }
  }

  return (
    <View className='assess'>
      <View className='panel'>
        <Text className='eyebrow'>STEP 01 · 添加照片</Text>
        <Text className='title'>两张全身照</Text>
        <Text className='desc'>正面一张、侧面一张。照片只在本机分析，不会上传。</Text>

        <View className='slots'>
          <View className={`slot ${front ? 'has-file' : ''}`} onClick={() => pick('front')}>
            {front ? (
              <Image className='slot-img' src={front} mode='aspectFill' />
            ) : (
              <View className='slot-empty'>
                <Text className='slot-index'>01</Text>
                <Text className='slot-label'>正面全身照</Text>
                <Text className='slot-guide'>双脚平行 · 手臂自然下垂</Text>
              </View>
            )}
          </View>

          <View className={`slot ${side ? 'has-file' : ''}`} onClick={() => pick('side')}>
            {side ? (
              <Image className='slot-img' src={side} mode='aspectFill' />
            ) : (
              <View className='slot-empty'>
                <Text className='slot-index'>02</Text>
                <Text className='slot-label'>侧面全身照</Text>
                <Text className='slot-guide'>自然站立 · 镜头与腰同高</Text>
              </View>
            )}
          </View>
        </View>

        <Button className='btn primary' loading={busy} disabled={busy} onClick={analyze}>
          {busy ? '分析中…' : '开始分析'}
        </Button>

        <Text className='hint'>{status}</Text>
        {error ? <Text className='hint warn'>{error}</Text> : null}
      </View>

      {frames.front || frames.side ? (
        <View className='panel'>
          <Text className='eyebrow'>识别结果</Text>
          <View className='stat-row'>
            <Text className='k'>正面关键点</Text>
            <Text className='v'>{frames.front ? frames.front.rawCount : '—'}</Text>
          </View>
          <View className='stat-row'>
            <Text className='k'>侧面关键点</Text>
            <Text className='v'>{frames.side ? frames.side.rawCount : '—'}</Text>
          </View>
          <View className='stat-row'>
            <Text className='k'>索引映射状态</Text>
            <Text className='v'>{isIndexMapped() ? '已校准' : '待校准'}</Text>
          </View>
        </View>
      ) : null}

      {report ? (
        <View className='panel'>
          <Text className='eyebrow'>体态报告</Text>
          <Text className='score'>{report.score}</Text>
          <Text className='desc'>{report.summary}</Text>
          {report.metrics.map((metric) => (
            <View className='stat-row' key={metric.key}>
              <Text className='k'>{metric.label}</Text>
              <Text className='v'>{metric.display}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  )
}
