import { Button, Text, View } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useState } from 'react'
import PageHead from '../../components/PageHead'
import { apiRequest, currentSession } from '../../lib/cloud-api'
import './index.scss'

type Dashboard = { users_total:number; users_new_7d:number; checkins_total:number; assessments_total:number; feedback_pending:number; sessions_active:number; database:string; questionnaire_cloud:string }
type UserRow = { id:string; username:string; nickname:string; role:string; created_at:string; disabled_at?:string|null; checkins:number; assessments:number }
type FeedbackRow = { id:string; type:string; category:string; content:string; status:string; email_status:string; username:string; created_at:string }

export default function AdminPage() {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null)
  const [users, setUsers] = useState<UserRow[]>([])
  const [feedback, setFeedback] = useState<FeedbackRow[]>([])
  const [error, setError] = useState('')
  const load = async () => {
    const session = currentSession()
    if (session?.role !== 'admin') { setError('当前账号没有管理员权限'); return }
    try {
      const [nextDashboard, nextUsers, nextFeedback] = await Promise.all([
        apiRequest<Dashboard>('/api/v1/admin/dashboard'), apiRequest<UserRow[]>('/api/v1/admin/users'), apiRequest<FeedbackRow[]>('/api/v1/admin/feedback'),
      ])
      setDashboard(nextDashboard); setUsers(nextUsers); setFeedback(nextFeedback); setError('')
    } catch (value) { setError((value as Error).message) }
  }
  useDidShow(() => { load() })
  const toggleUser = async (item: UserRow) => {
    const disabled = !item.disabled_at
    const answer = await Taro.showModal({ title: disabled ? '禁用这个账号？' : '恢复这个账号？', content: `${item.nickname}（${item.username}）`, confirmColor: disabled ? '#ff7b72' : '#c9ff38' })
    if (!answer.confirm) return
    try { await apiRequest(`/api/v1/admin/users/${item.id}/status`, { method:'PATCH', data:{ disabled } }); await load() } catch (value) { Taro.showToast({ title:(value as Error).message, icon:'none' }) }
  }
  if (error) return <View className='page-shell'><PageHead eyebrow='ADMIN ONLY' title='无法进入管理端。' note={error} /><Button className='action secondary' onClick={() => Taro.navigateBack()}>返回</Button></View>
  return <View className='page-shell admin-page'><PageHead eyebrow='OPERATIONS CONSOLE' title='真实数据，一处查看。' note='数据来自后端数据库；用户隔离、禁用操作和管理访问均由服务端校验并记录审计日志。' />
    {dashboard ? <View className='admin-grid'>{[['用户',dashboard.users_total],['近 7 天新增',dashboard.users_new_7d],['打卡',dashboard.checkins_total],['评估',dashboard.assessments_total],['待处理反馈',dashboard.feedback_pending],['活跃会话',dashboard.sessions_active]].map(([label,value]) => <View className='admin-stat' key={String(label)}><Text>{value}</Text><Text>{label}</Text></View>)}</View> : <Text className='empty'>正在读取数据库…</Text>}
    <View className='admin-meta'><Text>数据库：{dashboard?.database || '—'}</Text><Text>问卷云统计：{dashboard?.questionnaire_cloud === 'deferred' ? '按要求暂缓' : dashboard?.questionnaire_cloud}</Text></View>
    <View className='section-head'><Text className='card-title'>用户管理</Text><Text>{users.length} 个账号</Text></View>
    <View className='card'>{users.map((item) => <View className='admin-row' key={item.id}><View><Text>{item.nickname} · @{item.username}</Text><Text>{item.role} · {item.checkins} 打卡 · {item.assessments} 评估</Text></View><Button className='mini-action' disabled={item.role === 'admin'} onClick={() => toggleUser(item)}>{item.disabled_at ? '恢复' : '禁用'}</Button></View>)}</View>
    <View className='section-head'><Text className='card-title'>用户反馈</Text><Text>{feedback.length} 条</Text></View>
    <View className='card'>{feedback.length ? feedback.map((item) => <View className='feedback-row' key={item.id}><Text>{item.type} · {item.category} · @{item.username}</Text><Text>{item.content}</Text><Text>{item.status} · 邮件 {item.email_status}</Text></View>) : <Text className='empty'>暂无反馈</Text>}</View>
  </View>
}
