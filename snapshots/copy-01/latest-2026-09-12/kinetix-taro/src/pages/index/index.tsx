import { Button, Text, View } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useEffect, useState } from 'react'
import { KEYS, readValue, type AssessmentRecord, type CheckinRecord } from '../../lib/local-data'
import './index.scss'

export default function Index() {
  const [splash, setSplash] = useState(true)
  const [assessment, setAssessment] = useState<AssessmentRecord | null>(null)
  const [checkins, setCheckins] = useState<CheckinRecord[]>([])

  useEffect(() => {
    const timer = setTimeout(() => setSplash(false), 1100)
    return () => clearTimeout(timer)
  }, [])

  useDidShow(() => {
    setAssessment(readValue<AssessmentRecord | null>(KEYS.assessment, null))
    setCheckins(readValue<CheckinRecord[]>(KEYS.checkins, []))
  })

  if (splash) {
    return (
      <View className='splash' onClick={() => setSplash(false)}>
        <View className='splash-grid' />
        <Text className='splash-k'>K</Text>
        <Text className='splash-brand'>KINETIX · 体序</Text>
        <Text className='splash-line'>不是给身材打分。</Text>
        <Text className='splash-line signal'>是帮训练排优先级。</Text>
        <Text className='splash-skip'>点击跳过 · 约 1 秒</Text>
      </View>
    )
  }

  const latest = checkins[0]
  return (
    <View className='index'>
      <View className='topbar'>
        <View className='brand-mark'><Text>K</Text></View>
        <View><Text className='brand-en'>KINETIX</Text><Text className='brand-cn'>体序智练</Text></View>
        <Text className='device-chip'>端侧优先</Text>
      </View>

      <View className='hero-card'>
        <Text className='eyebrow'>BODY INTELLIGENCE · MOBILE</Text>
        <Text className='hero-title'>先看懂动作，{`\n`}再决定练什么。</Text>
        <Text className='hero-desc'>两张全身照 + 四项动作观察，形成训练优先级。结论用于训练参考，不评价身材。</Text>
        <View className='body-map'>
          <View className='scan-line' />
          <View className='body-head' />
          <View className='body-core' />
          <View className='body-legs' />
          <Text className='map-tag tag-a'>肩胛控制</Text>
          <Text className='map-tag tag-b'>膝轴稳定</Text>
        </View>
        <Button className='action' onClick={() => Taro.switchTab({ url: '/pages/assess/index' })}>
          {assessment ? '重新评估训练优先级' : '开始 90 秒引导评估'}
        </Button>
        <Text className='privacy-line'>照片默认只在本机处理 · 不自动上传</Text>
      </View>

      <View className='stat-grid'>
        <View className='stat'><Text className='stat-value'>{assessment?.score ?? '—'}</Text><Text className='stat-label'>最近评估</Text></View>
        <View className='stat'><Text className='stat-value'>{checkins.length}</Text><Text className='stat-label'>累计打卡</Text></View>
        <View className='stat'><Text className='stat-value'>{latest?.score ?? '—'}</Text><Text className='stat-label'>动作反馈</Text></View>
      </View>

      <View className='flow-card'>
        <Text className='eyebrow'>YOUR TRAINING LOOP</Text>
        <Text className='section-title'>一条可持续的训练闭环</Text>
        {[
          ['01', '采集', '正面 / 侧面 / 背面照片与动作观察', '≈90秒'],
          ['02', '判断', '输出重点，不做审美评分', '即时'],
          ['03', '计划', '4 / 8 / 12 周时间轴', '周期'],
          ['04', '打卡', '文字 / 照片 / 视频 + 反馈', '每次'],
        ].map((item) => (
          <View className='flow-row' key={item[0]}>
            <Text className='flow-index'>{item[0]}</Text>
            <View><Text className='flow-title'>{item[1]}</Text><Text className='flow-copy'>{item[2]}</Text></View>
            <Text className='flow-time'>{item[3]}</Text>
          </View>
        ))}
      </View>

      <View className='quick-grid'>
        <View className='quick-card' onClick={() => Taro.switchTab({ url: '/pages/plan/index' })}>
          <Text className='quick-no'>01</Text><Text className='quick-title'>查看训练时间轴</Text><Text className='quick-copy'>按目标、周数、频率动态调整</Text>
        </View>
        <View className='quick-card' onClick={() => Taro.switchTab({ url: '/pages/checkin/index' })}>
          <Text className='quick-no'>02</Text><Text className='quick-title'>记录今天训练</Text><Text className='quick-copy'>支持拍照、视频或文字</Text>
        </View>
      </View>
    </View>
  )
}
