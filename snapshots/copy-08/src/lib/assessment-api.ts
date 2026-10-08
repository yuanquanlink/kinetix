import Taro from '@tarojs/taro'
import type { BodyReport, ViewName } from './body-report'
import { apiRequest, authHeader, currentSession } from './cloud-api'
import { isWeapp, readLocalFileBase64, transportConfigured, transportRequest } from './api-transport'

type Images = Record<ViewName, string>

function messageFrom(error: unknown) {
  const value = error as { errMsg?: string; data?: { detail?: string | { message?: string } } }
  const detail = value?.data?.detail
  if (typeof detail === 'string') return detail
  if (typeof detail === 'object' && detail?.message) return detail.message
  return value?.errMsg || '分析服务暂时不可用'
}

export function isAssessmentApiConfigured() {
  return transportConfigured()
}

export async function uploadBodyAssessment(images: Images, heightCm?: number): Promise<BodyReport> {
  if (!isAssessmentApiConfigured()) throw new Error('尚未配置分析服务地址')
  if (!currentSession()) throw new Error('请先登录账号再开始评估')
  try {
    const created = await transportRequest<{ assessment_id: string }>('/api/v1/assessments', { method: 'POST', data: { consent_version: '2026-09-16', consent_granted: true }, header: { 'content-type': 'application/json', ...authHeader() } })
    if (created.statusCode >= 400 || !created.data?.assessment_id) throw { data: created.data, errMsg: '无法创建评估任务' }
    const assessmentId = created.data.assessment_id
    await Promise.all((Object.keys(images) as ViewName[]).map(async (view) => {
      if (isWeapp()) {
        const payload = await readLocalFileBase64(images[view], 7 * 1024 * 1024)
        await apiRequest(`/api/v1/assessments/${assessmentId}/views/${view}/base64`, { method: 'POST', data: payload })
        return
      }
      const { API_BASE_URL } = await import('../config/runtime')
      const result = await Taro.uploadFile({ url: `${API_BASE_URL}/api/v1/assessments/${assessmentId}/views/${view}`, filePath: images[view], name: 'file', header: authHeader() })
      if (result.statusCode >= 400) throw { errMsg: `${view} 照片上传失败`, data: JSON.parse(result.data || '{}') }
      return result
    }))
    const response = await transportRequest<BodyReport>(`/api/v1/assessments/${assessmentId}/analyze`, {
      method: 'POST',
      data: { height_cm: heightCm, consent_version: '2026-09-14', persist_derived_report: true },
      header: { 'content-type': 'application/json', ...authHeader() },
      timeout: 120000,
    })
    if (response.statusCode >= 400) throw { data: response.data, errMsg: '分析没有完成' }
    return response.data
  } catch (error) {
    throw new Error(messageFrom(error))
  }
}
