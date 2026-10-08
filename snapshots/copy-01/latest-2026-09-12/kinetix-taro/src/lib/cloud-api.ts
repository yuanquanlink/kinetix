import Taro from '@tarojs/taro'
import { KEYS, readValue, writeValue, type Session } from './local-data'
import { isWeapp, readLocalFileBase64, transportConfigured, transportRequest } from './api-transport'

type ApiOptions = {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  data?: unknown
  auth?: boolean
  timeout?: number
}

export type CloudUser = {
  id: string
  username: string
  nickname: string
  role: 'user' | 'admin'
  training_goal?: string | null
  created_at: string
}

type TokenResponse = {
  access_token: string
  expires_in: number
  user: CloudUser
}

export function apiConfigured() {
  return transportConfigured()
}

export function currentSession() {
  return readValue<Session | null>(KEYS.session, null)
}

export function authHeader(): Record<string, string> {
  const token = currentSession()?.accessToken
  return token ? { Authorization: `Bearer ${token}` } : {}
}

function detailOf(data: any) {
  const detail = data?.detail
  if (Array.isArray(detail)) return detail.map((item) => item.msg).join('；')
  return typeof detail === 'string' ? detail : '请求未完成，请稍后再试'
}

export async function apiRequest<T>(path: string, options: ApiOptions = {}): Promise<T> {
  if (!apiConfigured()) throw new Error('尚未配置账号服务地址')
  const response = await transportRequest<T>(path, {
    method: options.method || 'GET',
    data: options.data,
    header: {
      'content-type': 'application/json',
      ...(options.auth === false ? {} : authHeader()),
    },
    timeout: options.timeout ?? 30000,
  })
  if (response.statusCode === 401) {
    Taro.removeStorageSync(KEYS.session)
    throw new Error('登录已过期，请重新登录')
  }
  if (response.statusCode >= 400) throw new Error(detailOf(response.data))
  return response.data
}

function persistSession(payload: TokenResponse) {
  const now = Date.now()
  const session: Session = {
    id: payload.user.id,
    username: payload.user.username,
    displayName: payload.user.nickname,
    role: payload.user.role,
    signedInAt: new Date(now).toISOString(),
    accessToken: payload.access_token,
    expiresAt: new Date(now + payload.expires_in * 1000).toISOString(),
  }
  writeValue(KEYS.session, session)
  return session
}

export async function registerAccount(data: {
  username: string
  nickname: string
  password: string
  confirm_password: string
  accepted_terms: boolean
}) {
  const payload = await apiRequest<TokenResponse>('/api/v1/auth/register', {
    method: 'POST', auth: false, data: { ...data, consent_version: '2026-09-16' },
  })
  return persistSession(payload)
}

export async function loginAccount(username: string, password: string) {
  const payload = await apiRequest<TokenResponse>('/api/v1/auth/login', {
    method: 'POST', auth: false, data: { username, password },
  })
  return persistSession(payload)
}

export async function logoutAccount() {
  try { await apiRequest('/api/v1/auth/logout', { method: 'POST' }) } finally { Taro.removeStorageSync(KEYS.session) }
}

export async function analyzeCheckinMedia(filePath: string) {
  if (isWeapp()) {
    // Base64 会增加约 1/3 体积，7MB 可稳定控制在常见 10MB 请求体限制内。
    const payload = await readLocalFileBase64(filePath, 7 * 1024 * 1024)
    return apiRequest<{ mode:'video'|'photo'; confidence:number; summary:string; limitations:string; evidence:Record<string,unknown> }>(
      '/api/v1/checkins/analyze-media/base64',
      { method: 'POST', data: payload },
    )
  }
  const { API_BASE_URL } = await import('../config/runtime')
  const response = await Taro.uploadFile({ url:`${API_BASE_URL}/api/v1/checkins/analyze-media`, filePath, name:'file', header:authHeader(), timeout:120000 })
  let data:any = {}
  try { data = JSON.parse(response.data || '{}') } catch { throw new Error('分析服务返回格式不正确') }
  if (response.statusCode >= 400) throw new Error(detailOf(data))
  return data as { mode:'video'|'photo'; confidence:number; summary:string; limitations:string; evidence:Record<string,unknown> }
}

export async function syncLegacyData() {
  const checkins = readValue<any[]>(KEYS.checkins, [])
  const feedback = readValue<any[]>(KEYS.feedback, [])
  let synced = 0
  for (const item of checkins) {
    if (item.syncStatus === 'synced') continue
    await apiRequest('/api/v1/checkins', { method: 'POST', data: {
      checkin_date: item.date, text: item.note || '', completion: item.completion,
      stability: item.stability, perceived_exertion: item.effort, discomfort: item.discomfort,
      media_type: item.type, media_url: null, analysis: { score: item.score, evaluation: item.evaluation, source: 'local-migration' },
      client_record_id: item.id,
    } })
    item.syncStatus = 'synced'; synced += 1
  }
  for (const item of feedback) {
    if (item.syncStatus === 'synced') continue
    const result = await apiRequest<any>('/api/v1/feedback', { method: 'POST', data: {
      type: item.type, category: item.category, content: item.message, contact: item.contact || '', client_record_id: item.id,
    } })
    item.syncStatus = 'synced'; item.emailStatus = result.email_status; synced += 1
  }
  writeValue(KEYS.checkins, checkins); writeValue(KEYS.feedback, feedback)
  return synced
}
