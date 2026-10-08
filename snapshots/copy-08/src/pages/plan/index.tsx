import { Button, ScrollView, Text, View } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useMemo, useState } from 'react'
import PageHead from '../../components/PageHead'
import { buildPlanSchedule, planDurations, planFrequencies, planHeadline, weekPattern, type PlanDuration, type PlanFrequency } from '../../lib/plan-schedule'
import { createGuidedAssessment, KEYS, readValue, type AssessmentRecord } from '../../lib/local-data'
import { type Goal, type Recommendation } from '../../lib/pose-core'
import { BODY_REPORT_KEY, type BodyReport } from '../../lib/body-report'
import { apiRequest, currentSession } from '../../lib/cloud-api'
import './index.scss'

const goals: Array<{ value: Goal; label: string }> = [{ value: 'shape', label: '塑形' }, { value: 'strength', label: '力量' }, { value: 'mobility', label: '活动' }, { value: 'fat-loss', label: '体能' }]
const postureExercises: Record<string, string[]> = {
  shoulder_level: ['肩胛控制训练', '单臂农夫行走'],
  forward_head: ['下巴回收训练', '胸椎伸展'],
  rounded_shoulder: ['墙天使', '弹力带面拉'],
  knee_alignment: ['蚌式开合', '臀中肌训练'],
  pelvic_tilt: ['死虫式', '髋屈肌拉伸'],
}

function recommendationsFromBodyReport(report: BodyReport | null): Recommendation[] {
  if (!report) return []
  const severityWeight = { normal: 0, unavailable: 0, mild: 1, moderate: 2, severe: 3 }
  return report.posture
    .filter((item) => severityWeight[item.severity] > 0)
    .sort((a, b) => severityWeight[b.severity] - severityWeight[a.severity])
    .slice(0, 3)
    .map((item, index) => ({
      id: `body-${item.key}`,
      priority: index + 1,
      area: item.label,
      title: item.suggestion,
      reason: `${item.evidence}；本项置信度 ${item.confidence}%。`,
      exercises: postureExercises[item.key] || ['动作控制训练', '核心稳定训练'],
      dose: '每周 2–3 次，每次 2–3 组，以动作稳定为先',
      videoUrl: '',
    }))
}

export default function Plan() {
  const [assessment, setAssessment] = useState<AssessmentRecord | null>(null)
  const [bodyReport, setBodyReport] = useState<BodyReport | null>(null)
  const [goal, setGoal] = useState<Goal>('shape')
  const [duration, setDuration] = useState<PlanDuration>(8)
  const [frequency, setFrequency] = useState<PlanFrequency>(3)
  useDidShow(() => { setAssessment(readValue<AssessmentRecord | null>(KEYS.assessment, null)); setBodyReport(Taro.getStorageSync(BODY_REPORT_KEY) || null) })

  const bodyRecommendations = useMemo(() => recommendationsFromBodyReport(bodyReport), [bodyReport])
  const recommendations = bodyRecommendations.length ? bodyRecommendations : assessment?.recommendations ?? createGuidedAssessment(goal, { shoulder: 1, head: 1, knee: 1, control: 1 }).recommendations
  const phases = useMemo(() => buildPlanSchedule(recommendations, { goal, duration, frequency }), [recommendations, goal, duration, frequency])
  const pattern = weekPattern(frequency)

  const openDouyinSearch = (exercise: string) => {
    const words = `${exercise} 正确动作 新手 教学`
    if (process.env.TARO_ENV === 'h5' && typeof window !== 'undefined') {
      window.open(`https://www.douyin.com/search/${encodeURIComponent(words)}`, '_blank', 'noopener,noreferrer')
      return
    }
    Taro.setClipboardData({ data: words, success: () => Taro.showToast({ title: '搜索词已复制，请到抖音粘贴', icon: 'success' }) })
  }
  const savePlan = async () => {
    if (!currentSession()) { const result=await Taro.showModal({title:'登录后保存计划',content:'当前计划仍可查看；登录后才能写入账号数据库。',confirmText:'去登录'});if(result.confirm) await Taro.navigateTo({url:'/pages/auth/index'});return }
    try { await apiRequest('/api/v1/plans',{method:'POST',data:{goal,cycle_weeks:duration,weekly_frequency:frequency,schedule:phases,source_report_id:bodyReport?.id||null,client_record_id:`plan-${goal}-${duration}-${frequency}-${bodyReport?.id||'general'}`}});Taro.showToast({title:'计划已保存到账号',icon:'success'}) } catch(error){Taro.showToast({title:(error as Error).message,icon:'none'})}
  }

  return (
    <View className='page-shell plan'>
      <PageHead eyebrow='TRAINING ROADMAP' title='把重点排进时间里。' note='改变目标会重新排序训练重点；改变周数和频率会重新分配阶段与总训练量。' />
      {!assessment ? <View className='notice'><Text className='notice-text'>当前展示通用起步计划。完成体态评估后，这里会自动换成你的训练优先级。</Text></View> : null}
      {bodyRecommendations.length ? <View className='report-link'><View><Text className='report-link-kicker'>REPORT LINKED</Text><Text className='report-link-title'>已按最新身材报告重新排序</Text><Text className='report-link-copy'>{bodyReport?.body_type} · {bodyRecommendations.map((item) => item.area).join(' / ')}</Text></View><Text className='report-link-score'>{bodyReport?.confidence}%</Text></View> : null}
      <View className='card controls'>
        <Text className='label'>训练目的</Text><View className='chip-row'>{goals.map((item) => <View className={`chip ${goal === item.value ? 'active' : ''}`} key={item.value} onClick={() => setGoal(item.value)}>{item.label}</View>)}</View>
        <Text className='label'>计划周期</Text><View className='chip-row'>{planDurations.map((value) => <View className={`chip ${duration === value ? 'active' : ''}`} key={value} onClick={() => setDuration(value)}>{value} 周</View>)}</View>
        <Text className='label'>每周训练</Text><View className='chip-row'>{planFrequencies.map((value) => <View className={`chip ${frequency === value ? 'active' : ''}`} key={value} onClick={() => setFrequency(value)}>{value} 次</View>)}</View>
      </View>
      <View className='plan-summary'><Text>{planHeadline({ goal, duration, frequency })}</Text><Text>{pattern.split}</Text><View className='week-row'>{['一','二','三','四','五','六','日'].map((day,index) => <Text className={pattern.weekdays.includes(index) ? 'on' : ''} key={day}>{day}</Text>)}</View><Text className='week-copy'>{pattern.detail}</Text></View>
      <Button className='action' onClick={savePlan}>保存这份计划到账号</Button>

      <Text className='timeline-hint'>左右滑动查看完整周期</Text>
      <ScrollView className='timeline' scrollX enhanced showScrollbar={false}>
        <View className='timeline-track'>
          {phases.map((phase) => <View className='phase' key={phase.id}>
            <View className='phase-top'><Text className='phase-index'>{String(phase.index + 1).padStart(2,'0')}</Text><Text className='phase-weeks'>{phase.weeks}</Text></View>
            <Text className='phase-title'>{phase.title}</Text><Text className='phase-copy'>{phase.intent}</Text>
            <View className='load'><View style={{ width: `${phase.load}%` }} /></View><Text className='phase-load'>目标训练量 {phase.load}% · {phase.sessions} 次</Text>
            {phase.lead.map((item) => <View className='focus-card' key={item.id}><Text className='focus-area'>{item.area}</Text><Text className='focus-title'>{item.title}</Text><Text className='focus-exercise'>{item.exercises.slice(0,2).join(' · ')}</Text><View className='douyin-button' onClick={() => openDouyinSearch(item.exercises[0])}><Text>{process.env.TARO_ENV === 'h5' ? '打开抖音搜索' : '复制抖音搜索词'}</Text><Text>↗</Text></View></View>)}
            {phase.lead.length === 0 ? <Text className='phase-empty'>延续上阶段重点，逐步增加动作质量。</Text> : null}
            <Text className='phase-adjust'>{phase.adjustment}</Text>
          </View>)}
        </View>
      </ScrollView>
      <Text className='fine-print'>H5 仅在用户点击后打开抖音网页搜索；微信小程序中复制精准搜索词。接入抖音账号、视频发布或更多开放能力仍需申请抖音开放平台资质，不能用普通网页按钮冒充授权。</Text>
    </View>
  )
}
