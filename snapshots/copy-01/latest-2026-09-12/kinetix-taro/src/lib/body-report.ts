export type ViewName = 'front' | 'side' | 'back'
export type QualityLevel = 'green' | 'yellow' | 'red'
export type Severity = 'normal' | 'mild' | 'moderate' | 'severe' | 'unavailable'

export type Landmark = { index: number; x: number; y: number; z: number; visibility: number }
export type QualityMetric = { key: string; value: number | boolean; level: QualityLevel; message: string }
export type ViewAnalysis = { view: ViewName; width: number; height: number; quality: QualityLevel; quality_score: number; quality_metrics: QualityMetric[]; landmarks: Landmark[] }
export type RatioMetric = { key: string; label: string; value: number; display: string; reference: string; formula: string; status: 'within_reference' | 'below_reference' | 'above_reference' | 'estimate'; confidence: number }
export type PostureFinding = { key: string; label: string; severity: Severity; value: number | null; unit: string; evidence: string; confidence: number; suggestion: string }
export type AvatarParameters = { preset: 'rectangle' | 'pear' | 'apple' | 'inverted_triangle' | 'balanced'; shoulder_scale: number; waist_scale: number; hip_scale: number; leg_scale: number; torso_scale: number }

export type BodyReport = {
  id: string
  created_at: string
  model_version: string
  body_type: string
  body_type_code: string
  confidence: number
  capture_quality: QualityLevel
  quality_notice: string
  ratios: RatioMetric[]
  posture: PostureFinding[]
  strengths: string[]
  priorities: string[]
  summary: string
  avatar: AvatarParameters
  views: ViewAnalysis[]
  disclaimer: string
}

export const BODY_REPORT_KEY = 'kinetix_body_report_v1'
export const BODY_REPORT_MEDIA_KEY = 'kinetix_body_report_media_v1'
export const BODY_REPORT_HISTORY_KEY = 'kinetix_body_report_history_v1'
export const BODY_PRIVACY_CONSENT_KEY = 'kinetix_body_privacy_consent_v1'

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

/**
 * 从真实体态测量值计算训练参考分。
 * 这不是审美分：只反映当前照片中可观察到的静态轴线偏移，置信度不足会降低结果可信程度。
 */
export function trainingReferenceScore(report: BodyReport) {
  const models: Record<string, { normal: number; severe: number; weight: number; value: (raw: number) => number }> = {
    shoulder_level: { normal: 3, severe: 10, weight: 12, value: (raw) => raw },
    forward_head: { normal: 4, severe: 13, weight: 15, value: (raw) => raw },
    rounded_shoulders: { normal: 5, severe: 16, weight: 13, value: (raw) => raw },
    leg_alignment: { normal: 10, severe: 32, weight: 15, value: (raw) => Math.abs(raw - 1) * 100 },
    pelvic_tilt: { normal: 8, severe: 22, weight: 10, value: (raw) => raw },
  }

  const posturePenalty = report.posture.reduce((total, finding) => {
    const model = models[finding.key]
    if (!model || finding.value === null || finding.severity === 'unavailable') return total
    const measured = model.value(finding.value)
    const normalized = clamp((measured - model.normal) / (model.severe - model.normal), 0, 1.2)
    const evidenceWeight = 0.75 + clamp(finding.confidence, 0, 100) / 400
    return total + normalized * model.weight * evidenceWeight
  }, 0)
  const uncertaintyPenalty = clamp((85 - report.confidence) * 0.12, 0, 6)
  return Math.round(clamp(98 - posturePenalty - uncertaintyPenalty, 45, 98))
}
