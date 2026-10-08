import { Button, Text, View } from '@tarojs/components'
import Taro, { useLoad } from '@tarojs/taro'
import { useState } from 'react'
import BodyAvatar3D from '../../components/BodyAvatar3D'
import PageHead from '../../components/PageHead'
import PoseOverlay from '../../components/PoseOverlay'
import { BODY_REPORT_KEY, BODY_REPORT_MEDIA_KEY, trainingReferenceScore, type BodyReport, type ViewName } from '../../lib/body-report'
import './index.scss'

const severityLabel = { normal: '正常', mild: '轻度', moderate: '中度', severe: '重度', unavailable: '暂不可用' }
const viewLabel: Record<ViewName,string> = { front: '正面', side: '侧面', back: '背面' }

export default function BodyReportPage() {
  const [report, setReport] = useState<BodyReport | null>(null)
  const [media, setMedia] = useState<Partial<Record<ViewName,string>>>({})
  useLoad(() => { setReport(Taro.getStorageSync(BODY_REPORT_KEY) || null); setMedia(Taro.getStorageSync(BODY_REPORT_MEDIA_KEY) || {}) })
  if (!report) return <View className='page-shell'><PageHead eyebrow='BODY INTELLIGENCE' title='还没有体型报告。' note='请先完成正面、侧面和背面三张照片采集。' /><Button className='action' onClick={() => Taro.navigateBack()}>返回评估</Button></View>
  const trainingScore = trainingReferenceScore(report)
  return <View className='page-shell body-report'>
    <PageHead eyebrow='BODY INTELLIGENCE · 3 VIEW' title={`${report.body_type}结构倾向`} note={report.summary} />
    <View className={`quality-banner ${report.capture_quality}`}><Text>{report.capture_quality === 'green' ? '拍摄质量良好' : '结果带拍摄偏差标记'}</Text><Text>{report.quality_notice}</Text></View>
    <View className='report-hero'><View><Text className='hero-label'>训练参考分</Text><Text className='hero-value'>{trainingScore}<Text className='hero-unit'> / 100</Text></Text></View><View><Text className='hero-label'>识别置信度（不是评分）</Text><Text className='hero-value confidence'>{report.confidence}%</Text><Text className='hero-model'>2D POSE + SILHOUETTE</Text></View></View>
    <View className='score-note'><Text>训练参考分根据肩线、头肩位置、圆肩代理、膝踝排列与骨盆代理的实际测量值计算；不同照片和姿势会产生不同结果。</Text></View>
    <View className='section-head'><Text>可旋转比例模型</Text><Text>不是你的真实外貌复刻</Text></View>
    <BodyAvatar3D parameters={report.avatar} />
    <View className='section-head'><Text>身材比例</Text><Text>公式与置信度同时公开</Text></View>
    <View className='ratio-grid'>{report.ratios.map((item) => <View className='ratio-card' key={item.key}><Text className='ratio-label'>{item.label}</Text><Text className='ratio-value'>{item.display}</Text><Text className='ratio-reference'>参考 {item.reference} · 置信 {item.confidence}%</Text><Text className='ratio-formula'>{item.formula}</Text></View>)}</View>
    <View className='section-head'><Text>体态线索</Text><Text>按置信度解读，不作诊断</Text></View>
    {report.posture.map((item) => <View className='finding' key={item.key}><View className='finding-top'><Text>{item.label}</Text><Text className={`severity ${item.severity}`}>{severityLabel[item.severity]}</Text></View><Text className='finding-value'>{item.value ?? '—'} {item.unit} · 置信 {item.confidence}%</Text><Text className='finding-evidence'>{item.evidence}</Text><Text className='finding-tip'>{item.suggestion}</Text></View>)}
    {report.views.map((view) => media[view.view] ? <View key={view.view}><View className='section-head'><Text>{viewLabel[view.view]}骨架证据</Text><Text>仅显示置信度 ≥ 0.5 的点</Text></View><PoseOverlay id={`pose-${view.view}`} src={media[view.view]!} landmarks={view.landmarks} /></View> : null)}
    <View className='dual-card'><View><Text className='list-title'>你的优势</Text>{report.strengths.map((item) => <Text className='list-item' key={item}>＋ {item}</Text>)}</View><View><Text className='list-title'>训练优先</Text>{report.priorities.map((item) => <Text className='list-item' key={item}>→ {item}</Text>)}</View></View>
    <View className='notice'><Text className='notice-text'>{report.disclaimer}</Text></View>
    <Button className='action' onClick={() => Taro.switchTab({ url: '/pages/plan/index' })}>按优先级生成计划</Button>
    <Button className='action secondary' onClick={() => { Taro.removeStorageSync(BODY_REPORT_KEY); Taro.removeStorageSync(BODY_REPORT_MEDIA_KEY); setReport(null); setMedia({}); Taro.showToast({ title: '本机报告已删除', icon: 'success' }) }}>删除本机报告和照片引用</Button>
  </View>
}
