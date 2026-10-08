import Taro from '@tarojs/taro'
import type { BodyReport, ViewName } from './body-report'
import { apiRequest, authHeader, currentSession } from './cloud-api'
import { isWeapp, readLocalFileBase64, transportConfigured, transportRequest } from './api-transport'

type Images = Record<ViewName, string>

const CREATE_TIMEOUT_MS = 10000
const UPLOAD_TIMEOUT_MS = 15000
const ANALYZE_TIMEOUT_MS = 30000
const TOTAL_TIMEOUT_MS = 45000
const HEALTH_TIMEOUT_MS = 5000

function withDeadline<T>(task: Promise<T>, milliseconds: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('云端分析等待超时，已自动切换到引导式评估')), milliseconds)
    task.then(
      (value) => { clearTimeout(timer); resolve(value) },
      (error) => { clearTimeout(timer); reject(error) },
    )
  })
}

function messageFrom(error: unknown) {
  const value = error as { message?: string; errMsg?: string; data?: { detail?: string | { message?: string } } }
  const detail = value?.data?.detail
  if (typeof detail === 'string') return detail
  if (typeof detail === 'object' && detail?.message) return detail.message
  if (value?.message) return value.message
  if (value?.errMsg?.includes('timeout')) return '云端分析等待超时，已自动切换到引导式评估'
  if (value?.errMsg?.includes('503')) return '云端分析服务正在恢复，已自动切换到引导式评估'
  return value?.errMsg || '分析服务暂时不可用'
}

export function isAssessmentApiConfigured() {
  return transportConfigured()
}

export async function uploadBodyAssessment(images: Images, heightCm?: number): Promise<BodyReport> {
  if (!isAssessmentApiConfigured()) throw new Error('尚未配置分析服务地址')
  if (!currentSession()) throw new Error('请先登录账号再开始评估')
  return withDeadline(runBodyAssessment(images, heightCm), TOTAL_TIMEOUT_MS)
}

async function runBodyAssessment(images: Images, heightCm?: number): Promise<BodyReport> {
  try {
    const health = await transportRequest<{ status?: string }>('/health', { timeout: HEALTH_TIMEOUT_MS })
    if (health.statusCode >= 400 || health.data?.status !== 'ok') {
      throw new Error('云端分析服务暂不可用，已自动切换到引导式评估')
    }
    const created = await transportRequest<{ assessment_id: string }>('/api/v1/assessments', {
      method: 'POST',
      data: { consent_version: '2026-09-16', consent_granted: true },
      header: { 'content-type': 'application/json', ...authHeader() },
      timeout: CREATE_TIMEOUT_MS,
    })
    if (created.statusCode >= 500) throw new Error('云端分析服务正在恢复，已自动切换到引导式评估')
    if (created.statusCode >= 400 || !created.data?.assessment_id) throw { data: created.data, errMsg: '无法创建评估任务' }
    const assessmentId = created.data.assessment_id
    await Promise.all((Object.keys(images) as ViewName[]).map(async (view) => {
      if (isWeapp()) {
        const payload = await readLocalFileBase64(images[view], 7 * 1024 * 1024)
        await apiRequest(`/api/v1/assessments/${assessmentId}/views/${view}/base64`, {
          method: 'POST', data: payload, timeout: UPLOAD_TIMEOUT_MS,
        })
        return
      }
      const { API_BASE_URL } = await import('../config/runtime')
      const result = await Taro.uploadFile({ url: `${API_BASE_URL}/api/v1/assessments/${assessmentId}/views/${view}`, filePath: images[view], name: 'file', header: authHeader(), timeout: UPLOAD_TIMEOUT_MS })
      if (result.statusCode >= 400) throw { errMsg: `${view} 照片上传失败`, data: JSON.parse(result.data || '{}') }
      return result
    }))
    const response = await transportRequest<BodyReport>(`/api/v1/assessments/${assessmentId}/analyze`, {
      method: 'POST',
      data: { height_cm: heightCm, consent_version: '2026-09-14', persist_derived_report: true },
      header: { 'content-type': 'application/json', ...authHeader() },
      timeout: ANALYZE_TIMEOUT_MS,
    })
    if (response.statusCode >= 400) throw { data: response.data, errMsg: '分析没有完成' }
    return response.data
  } catch (error) {
    throw new Error(messageFrom(error))
  }
}
