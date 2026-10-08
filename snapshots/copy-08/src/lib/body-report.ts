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
