import Taro from '@tarojs/taro'
import { buildRecommendations, type Goal, type Recommendation } from './pose-core'
import { trainingReferenceScore, type BodyReport } from './body-report'

export type Role = 'user' | 'admin'

export type Session = {
  id: string
  username: string
  displayName: string
  role: Role
  signedInAt: string
  accessToken: string
  expiresAt: string
}

export type AssessmentRecord = {
  id: string
  createdAt: string
  mode: 'geometry' | 'guided'
  score: number
  confidence: number
  summary: string
  focusAreas: string[]
  recommendations: Recommendation[]
}

export type CheckinRecord = {
  id: string
  date: string
  type: 'text' | 'photo' | 'video'
  mediaPath: string
  note: string
  completion: number
  stability: number
  effort: number
  discomfort: boolean
  score: number
  evaluation: string
  confidence?: number
  evidenceLabel?: string
  syncStatus?: 'local' | 'synced' | 'failed'
  createdAt: string
}

export type FeedbackRecord = {
  id: string
  type: '建议' | '问题' | '投诉'
  category: string
  message: string
  contact: string
  createdAt: string
  syncStatus?: 'local' | 'synced' | 'failed'
  emailStatus?: 'sent' | 'failed' | 'not_configured'
}

export type SurveyRecord = {
  id: string
  answers: Record<string, string>
  comment: string
  createdAt: string
}

export const KEYS = {
  session: 'kinetix_mp_session_v2',
  assessment: 'kinetix_mp_assessment_v2',
  checkins: 'kinetix_mp_checkins_v2',
  feedback: 'kinetix_mp_feedback_v2',
  surveys: 'kinetix_mp_surveys_v2',
  introSeen: 'kinetix_mp_intro_seen_v2',
  migrationPromptSeen: 'kinetix_mp_migration_prompt_v3',
} as const

export function readValue<T>(key: string, fallback: T): T {
  try {
    const value = Taro.getStorageSync(key)
    return value === undefined || value === null || value === '' ? fallback : (value as T)
  } catch {
    return fallback
  }
}

export function writeValue<T>(key: string, value: T) {
  Taro.setStorageSync(key, value)
}

export function makeId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export function todayKey() {
  const value = new Date()
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`
}

export function createGuidedAssessment(
  goal: Goal,
  observations: Record<'shoulder' | 'head' | 'knee' | 'control', number>,
): AssessmentRecord {
  const shoulderTilt = [0.8, 2.6, 4.8][observations.shoulder] ?? 2.6
  const headOffset = [4, 9, 15][observations.head] ?? 9
  const kneeDeviation = [0.8, 1.8, 3.3][observations.knee] ?? 1.8
  const torsoLean = [2, 4.5, 7][observations.control] ?? 4.5
  const penalty = observations.shoulder * 5 + observations.head * 6 + observations.knee * 6 + observations.control * 5
  const score = Math.max(58, Math.min(94, 94 - penalty))
  const recommendations = buildRecommendations(
    { goal, heightCm: 170, experience: 'beginner', equipment: ['徒手'] },
    { shoulderTilt, hipTilt: shoulderTilt * 0.6, headOffset, torsoLean, kneeDeviation, shoulderHipRatio: 1.2 },
  )

  return {
    id: makeId('assessment'),
    createdAt: new Date().toISOString(),
    mode: 'guided',
    score,
    confidence: 62,
    summary: score >= 82
      ? '观察项整体稳定，先用低负荷动作建立一致性，再逐步增加训练量。'
      : '有几项动作控制值得优先练习，建议先放慢速度、缩小幅度并记录变化。',
    focusAreas: recommendations.slice(0, 3).map((item) => item.area),
    recommendations,
  }
}

export function createAssessmentFromBodyReport(goal: Goal, report: BodyReport): AssessmentRecord {
  const finding = (key: string) => report.posture.find((item) => item.key === key)?.value ?? 0
  const ratio = (key: string) => report.ratios.find((item) => item.key === key)?.value
  const legRatio = finding('leg_alignment') || 1
  const shoulderWaist = ratio('shoulder_waist') ?? 1.2
  const waistHip = ratio('waist_hip') ?? 1
  const recommendations = buildRecommendations(
    { goal, heightCm: 170, experience: 'beginner', equipment: ['徒手'] },
    {
      shoulderTilt: finding('shoulder_level'),
      hipTilt: finding('pelvic_tilt') / 3,
      headOffset: finding('forward_head'),
      torsoLean: finding('rounded_shoulders') / 2,
      kneeDeviation: Math.abs(legRatio - 1) * 10,
      shoulderHipRatio: shoulderWaist * waistHip,
    },
  )
  const score = trainingReferenceScore(report)
  return {
    id: report.id,
    createdAt: report.created_at,
    mode: 'geometry',
    score,
    confidence: report.confidence,
    summary: `${report.summary} 当前训练参考分 ${score}，请结合各项置信度理解。`,
    focusAreas: report.priorities.slice(0, 3).map((item) => item.split('：')[0]),
    recommendations,
  }
}

export function evaluateCheckin(values: Pick<CheckinRecord, 'completion' | 'stability' | 'effort' | 'discomfort'>) {
  if (values.discomfort) {
    return { score: Math.max(45, values.completion * 8 + values.stability * 4), evaluation: '本次出现不适信号：停止追加强度，优先恢复；若疼痛、麻木或受限持续，请咨询专业人员。' }
  }
  const score = Math.round(values.completion * 10 + values.stability * 7 + values.effort * 3)
  if (score >= 82) return { score, evaluation: '完成度与动作稳定性都很好，下次只增加一个变量：次数或重量。' }
  if (score >= 66) return { score, evaluation: '训练有效完成。下次保持负荷，把速度放慢，优先提升动作一致性。' }
  return { score, evaluation: '今天以建立节奏为主。下次缩短计划或降低难度，先获得可重复的完成体验。' }
}
