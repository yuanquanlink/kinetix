import { Button, Image, Input, Text, View } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { useRef, useState } from 'react'
import PageHead from '../../components/PageHead'
import { calculateAssessment, type Goal } from '../../lib/pose-core'
import { createBodySession, detectOnce, isIndexMapped } from '../../lib/vk-session'
import { createAssessmentFromBodyReport, createGuidedAssessment, KEYS, writeValue, type AssessmentRecord } from '../../lib/local-data'
import { isAssessmentApiConfigured, uploadBodyAssessment } from '../../lib/assessment-api'
import { BODY_PRIVACY_CONSENT_KEY, BODY_REPORT_HISTORY_KEY, BODY_REPORT_KEY, BODY_REPORT_MEDIA_KEY, type BodyReport } from '../../lib/body-report'
import './index.scss'

type Slot = 'front' | 'side' | 'back'
type ObservationKey = 'shoulder' | 'head' | 'knee' | 'control'

const qualityItems = ['头顶和双脚完整入镜', '镜头与腰部大致同高', '光线均匀且背景简洁', '贴身衣物、自然站立']
const observationItems: Array<{ key: ObservationKey; title: string; options: string[] }> = [
  { key: 'shoulder', title: '自然站立时，两侧肩线看起来', options: ['基本水平', '偶尔不齐', '明显一高一低'] },
  { key: 'head', title: '侧面看，耳朵与肩部的位置', options: ['大致对齐', '略向前', '明显向前'] },
  { key: 'knee', title: '做慢速深蹲时，膝盖轨迹', options: ['跟随脚尖', '偶尔晃动', '经常向内偏'] },
  { key: 'control', title: '做动作时，躯干控制感受', options: ['稳定可控', '后半程变形', '很难保持'] },
]
const goals: Array<{ value: Goal; label: string }> = [
  { value: 'shape', label: '增肌塑形' }, { value: 'strength', label: '提升力量' },
  { value: 'mobility', label: '改善活动' }, { value: 'fat-loss', label: '减脂体能' },
]

export default function Assess() {
  const [step, setStep] = useState(1)
  const [front, setFront] = useState('')
  const [side, setSide] = useState('')
  const [back, setBack] = useState('')
  const [heightCm, setHeightCm] = useState('')
  const [quality, setQuality] = useState<number[]>([])
  const [goal, setGoal] = useState<Goal>('shape')
  const [observations, setObservations] = useState<Record<ObservationKey, number>>({ shoulder: -1, head: -1, knee: -1, control: -1 })
  const [report, setReport] = useState<AssessmentRecord | null>(null)
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [privacyAccepted, setPrivacyAccepted] = useState(() => Boolean(Taro.getStorageSync(BODY_PRIVACY_CONSENT_KEY)))
  const sessionRef = useRef<any>(null)

  const setPhoto = (slot: Slot, path: string) => {
    if (slot === 'front') setFront(path)
    else if (slot === 'side') setSide(path)
    else setBack(path)
  }

  const pick = async (slot: Slot) => {
    try {
      if (!privacyAccepted) {
        const consent = await Taro.showModal({
          title: '照片分析授权',
          content: '三张照片会发送到当前配置的分析服务，仅用于生成本次报告；服务完成分析后删除原图。本机会保留临时照片引用用于骨架展示，你可以在报告页删除。',
          confirmText: '同意并继续',
          cancelText: '暂不使用',
        })
        if (!consent.confirm) return
        Taro.setStorageSync(BODY_PRIVACY_CONSENT_KEY, { acceptedAt: new Date().toISOString(), version: 1 })
        setPrivacyAccepted(true)
      }
      const choice = await Taro.showActionSheet({ itemList: ['智能拍摄', '从相册选择'] })
      if (choice.tapIndex === 0) {
        await Taro.navigateTo({ url: `/pages/capture/index?view=${slot}`, events: { acceptPhoto: (path: string) => setPhoto(slot, path) } })
        return
      }
      const res = await Taro.chooseMedia({ count: 1, mediaType: ['image'], sourceType: ['album'], sizeType: ['compressed'] })
      const path = res.tempFiles?.[0]?.tempFilePath
      if (path) setPhoto(slot, path)
    } catch {
      // 取消选择不提示错误。
    }
  }

  const toObserve = () => {
    if (!front || !side || !back) return Taro.showToast({ title: '请添加正、侧、背三张照片', icon: 'none' })
    if (quality.length < qualityItems.length) return Taro.showToast({ title: '请确认四项拍摄条件', icon: 'none' })
    setStep(2)
  }

  const analyze = async () => {
    if (Object.values(observations).some((value) => value < 0)) {
      Taro.showToast({ title: '请完成四项动作观察', icon: 'none' })
      return
    }
    setBusy(true)
    setStatus('正在生成训练优先级…')
    try {
      let record: AssessmentRecord
      if (isAssessmentApiConfigured()) {
        setStatus('正在安全上传三张照片并提取 33 个关键点…')
        const bodyReport = await uploadBodyAssessment({ front, side, back }, heightCm ? Number(heightCm) : undefined)
        Taro.setStorageSync(BODY_REPORT_KEY, bodyReport)
        Taro.setStorageSync(BODY_REPORT_MEDIA_KEY, { front, side, back })
        const history = (Taro.getStorageSync(BODY_REPORT_HISTORY_KEY) || []) as BodyReport[]
        Taro.setStorageSync(BODY_REPORT_HISTORY_KEY, [bodyReport, ...history.filter((item) => item.id !== bodyReport.id)].slice(0, 8))
        record = createAssessmentFromBodyReport(goal, bodyReport)
        writeValue(KEYS.assessment, record)
        await Taro.navigateTo({ url: '/pages/body-report/index' })
        return
      } else if (isIndexMapped() && typeof wx !== 'undefined') {
        const session = sessionRef.current ?? await createBodySession(2)
        sessionRef.current = session
        const [frontFrame, sideFrame] = await Promise.all([detectOnce(session, front), detectOnce(session, side)])
        const exact = calculateAssessment(
          { goal, heightCm: 170, experience: 'beginner', equipment: ['徒手'] },
          frontFrame.pose, sideFrame.pose, { width: 640, height: 853 }, { width: 640, height: 853 },
          (frontFrame.score + sideFrame.score) / 2,
        )
        record = { id: `assessment-${Date.now()}`, createdAt: exact.generatedAt, mode: 'geometry', score: exact.score, confidence: exact.confidence, summary: exact.summary, focusAreas: exact.focusAreas, recommendations: exact.recommendations }
      } else {
        record = createGuidedAssessment(goal, observations)
      }
      writeValue(KEYS.assessment, record)
      setReport(record)
      setStep(3)
      setStatus('')
    } catch (error: any) {
      const fallback = createGuidedAssessment(goal, observations)
      writeValue(KEYS.assessment, fallback)
      setReport(fallback)
      setStep(3)
      setStatus(error?.message ? `照片云端识别未完成，已自动生成引导式结果：${error.message}` : '照片云端识别未完成，已自动生成引导式结果。')
    } finally {
      setBusy(false)
    }
  }

  return (
    <View className='page-shell assess'>
      <PageHead eyebrow={`ASSESSMENT · STEP ${step}/3`} title={step === 1 ? '先把照片拍对。' : step === 2 ? '补充动作观察。' : '你的训练优先级。'} note='像身份核验一样逐项确认拍摄条件，减少角度、遮挡和光线造成的误差。' />
      <View className='stepper'>{[1, 2, 3].map((item) => <View className={`step ${item <= step ? 'active' : ''}`} key={item}><Text>{item}</Text><View /></View>)}</View>

      {step === 1 ? (
        <>
          <View className='photo-grid'>
            {(['front', 'side', 'back'] as Slot[]).map((slot, index) => {
              const path = slot === 'front' ? front : slot === 'side' ? side : back
              const label = slot === 'front' ? '正面全身照' : slot === 'side' ? '侧面全身照' : '背面全身照'
              return <View className={`photo-slot ${path ? 'ready' : ''}`} key={slot} onClick={() => pick(slot)}>{path ? <Image className='photo' src={path} mode='aspectFill' /> : <><Text className='slot-no'>{String(index + 1).padStart(2, '0')}</Text><Text className='slot-title'>{label}</Text><Text className='slot-copy'>拍摄 / 相册</Text></>}</View>
            })}
          </View>
          <View className={`privacy-card ${privacyAccepted ? 'accepted' : ''}`}><View><Text className='privacy-title'>{privacyAccepted ? '照片分析授权已开启' : '上传前需要你的明确同意'}</Text><Text className='privacy-copy'>分析服务完成后删除原图；本机仅保留报告和临时照片引用。授权可随时撤回，不影响其他功能。</Text></View><Button className='privacy-action' onClick={() => { if (privacyAccepted) { Taro.removeStorageSync(BODY_PRIVACY_CONSENT_KEY); setPrivacyAccepted(false); Taro.showToast({ title: '授权已撤回', icon: 'success' }) } else { Taro.setStorageSync(BODY_PRIVACY_CONSENT_KEY, { acceptedAt: new Date().toISOString(), version: 1 }); setPrivacyAccepted(true); Taro.showToast({ title: '授权已记录', icon: 'success' }) } }}>{privacyAccepted ? '撤回授权' : '阅读并同意'}</Button></View>
          <View className='card'><Text className='card-title'>身高（可选）</Text><Text className='card-copy'>只用于报告展示和后续厘米换算；不填写也能完成比例分析。</Text><Input className='input height-input' type='digit' maxlength={5} value={heightCm} placeholder='例如 170' onInput={(event) => setHeightCm(event.detail.value)} /></View>
          <View className='card'><Text className='card-title'>拍摄质量确认</Text><Text className='card-copy'>请让同行者帮助确认，四项都满足再进入下一步。</Text>{qualityItems.map((item, index) => <View className={`quality-row ${quality.includes(index) ? 'checked' : ''}`} key={item} onClick={() => setQuality((current) => current.includes(index) ? current.filter((value) => value !== index) : [...current, index])}><Text className='check'>{quality.includes(index) ? '✓' : ''}</Text><Text>{item}</Text></View>)}</View>
          <Button className='action' onClick={toObserve}>照片确认完成，下一步</Button>
        </>
      ) : null}

      {step === 2 ? (
        <>
          <View className='card'><Text className='card-title'>你的主要目标</Text><View className='chip-row goal-row'>{goals.map((item) => <View className={`chip ${goal === item.value ? 'active' : ''}`} key={item.value} onClick={() => setGoal(item.value)}>{item.label}</View>)}</View></View>
          {observationItems.map((item, index) => <View className='card observation' key={item.key}><Text className='question-no'>{String(index + 1).padStart(2, '0')}</Text><Text className='card-title'>{item.title}</Text><View className='option-stack'>{item.options.map((option, value) => <View className={`option ${observations[item.key] === value ? 'active' : ''}`} key={option} onClick={() => setObservations((current) => ({ ...current, [item.key]: value }))}><Text>{option}</Text><Text>{observations[item.key] === value ? '●' : '○'}</Text></View>)}</View></View>)}
          <Button className='action' loading={busy} disabled={busy} onClick={analyze}>{busy ? '正在生成…' : '生成训练优先级'}</Button>
          {!isAssessmentApiConfigured() ? <View className='notice'><Text className='notice-text'>当前未配置 FastAPI 地址，将继续使用原有引导式评估。连接本地或云端分析服务后，会自动生成三视图体型报告和可旋转 3D 模型。</Text></View> : null}
          <Button className='action secondary' onClick={() => setStep(1)}>返回检查照片</Button>
        </>
      ) : null}

      {step === 3 && report ? (
        <>
          <View className='result-hero'><Text className='result-mode'>{report.mode === 'geometry' ? '端侧几何分析' : '引导式辅助评估'}</Text><Text className='result-score'>{report.score}</Text><Text className='result-unit'>/ 100 · 置信参考 {report.confidence}%</Text><Text className='result-summary'>{report.summary}</Text></View>
          {status ? <View className='notice'><Text className='notice-text'>{status}</Text></View> : null}
          <View className='card'><Text className='card-title'>优先处理这三项</Text><View className='focus-row'>{report.focusAreas.map((area, index) => <View className='focus' key={area}><Text>{String(index + 1).padStart(2, '0')}</Text><Text>{area}</Text></View>)}</View></View>
          {report.recommendations.map((item) => <View className='card recommendation' key={item.id}><Text className='priority'>PRIORITY {String(item.priority).padStart(2, '0')}</Text><Text className='card-title'>{item.title}</Text><Text className='card-copy'>{item.reason}</Text><Text className='dose'>{item.exercises.slice(0, 2).join(' · ')} · {item.dose}</Text></View>)}
          <View className='notice'><Text className='notice-text'>本结果用于安排训练顺序，不是医疗诊断，也不评价身材。若疼痛、麻木或运动受限，请先咨询专业人员。</Text></View>
          <Button className='action' onClick={() => Taro.switchTab({ url: '/pages/plan/index' })}>查看训练时间轴</Button>
          <Button className='action secondary' onClick={() => setStep(1)}>重新评估</Button>
        </>
      ) : null}
    </View>
  )
}
