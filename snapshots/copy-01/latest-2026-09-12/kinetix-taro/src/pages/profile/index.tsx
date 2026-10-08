import { Button, Input, Text, Textarea, View } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useMemo, useState } from 'react'
import PageHead from '../../components/PageHead'
import { apiRequest, currentSession, logoutAccount, syncLegacyData } from '../../lib/cloud-api'
import { KEYS, makeId, readValue, writeValue, type AssessmentRecord, type CheckinRecord, type FeedbackRecord, type Session, type SurveyRecord } from '../../lib/local-data'
import { BODY_REPORT_HISTORY_KEY, BODY_REPORT_KEY, BODY_REPORT_MEDIA_KEY, type BodyReport } from '../../lib/body-report'
import './index.scss'

const surveyQuestions = [
  { id:'purpose', title:'你主要想用 KINETIX 做什么？', options:['找训练重点','制定计划','记录训练','改善动作'] },
  { id:'frequency', title:'你通常每周训练几次？', options:['还没开始','1–2 次','3 次','4 次以上'] },
  { id:'capture', title:'你更愿意用哪种方式打卡？', options:['文字','拍照','视频'] },
]

export default function Profile() {
  const [session, setSession] = useState<Session | null>(null)
  const [tab, setTab] = useState<'account'|'feedback'|'survey'>('account')
  const [feedbackType, setFeedbackType] = useState<FeedbackRecord['type']>('建议')
  const [category, setCategory] = useState('功能')
  const [message, setMessage] = useState('')
  const [contact, setContact] = useState('')
  const [feedback, setFeedback] = useState<FeedbackRecord[]>([])
  const [surveys, setSurveys] = useState<SurveyRecord[]>([])
  const [answers, setAnswers] = useState<Record<string,string>>({})
  const [comment, setComment] = useState('')
  const [checkins, setCheckins] = useState<CheckinRecord[]>([])
  const [assessment, setAssessment] = useState<AssessmentRecord|null>(null)
  const [reportHistory, setReportHistory] = useState<BodyReport[]>([])
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const refresh = () => { setSession(currentSession()); setFeedback(readValue(KEYS.feedback, [])); setSurveys(readValue(KEYS.surveys, [])); setCheckins(readValue(KEYS.checkins, [])); setAssessment(readValue(KEYS.assessment, null)); setReportHistory(Taro.getStorageSync(BODY_REPORT_HISTORY_KEY) || []) }
  useDidShow(refresh)
  const averageScore = useMemo(() => checkins.length ? Math.round(checkins.reduce((sum,item) => sum + item.score,0) / checkins.length) : 0,[checkins])

  const submitFeedback = async () => {
    if (message.trim().length < 4) return Taro.showToast({ title:'请至少填写 4 个字',icon:'none' })
    const record: FeedbackRecord = { id:makeId('feedback'),type:feedbackType,category,message:message.trim(),contact:contact.trim(),createdAt:new Date().toISOString(),syncStatus:'local' }
    const next = [record,...feedback].slice(0,50); writeValue(KEYS.feedback,next); setFeedback(next)
    try {
      const result = await apiRequest<any>('/api/v1/feedback',{ method:'POST',data:{ type:record.type,category:record.category,content:record.message,contact:record.contact,client_record_id:record.id } })
      record.syncStatus='synced'; record.emailStatus=result.email_status; writeValue(KEYS.feedback,next); setFeedback([...next]); setMessage('')
      Taro.showToast({ title:result.email_status === 'sent' ? '已提交并发送邮件' : '已提交到数据库',icon:'success' })
    } catch (error) { record.syncStatus='failed'; writeValue(KEYS.feedback,next); setFeedback([...next]); Taro.showToast({ title:`已保存本机：${(error as Error).message}`,icon:'none' }) }
  }
  const submitSurvey = () => {
    if (!Object.keys(answers).length) return Taro.showToast({ title:'请至少回答一题',icon:'none' })
    const next=[{ id:makeId('survey'),answers,comment:comment.trim(),createdAt:new Date().toISOString() },...surveys].slice(0,30); writeValue(KEYS.surveys,next);setSurveys(next);setAnswers({});setComment('');Taro.showToast({title:'已保存在本机',icon:'success'})
  }
  const migrate = async () => { try { const count=await syncLegacyData(); Taro.showToast({title:`已同步 ${count} 条`,icon:'success'});refresh() } catch(error){ Taro.showToast({title:(error as Error).message,icon:'none'}) } }
  const changePassword = async () => {
    if (currentPassword.length < 8) return Taro.showToast({ title:'请输入当前密码',icon:'none' })
    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) return Taro.showToast({ title:'新密码至少 8 位，且包含字母和数字',icon:'none' })
    if (newPassword !== confirmPassword) return Taro.showToast({ title:'两次新密码不一致',icon:'none' })
    try {
      await apiRequest('/api/v1/auth/password',{ method:'PATCH',data:{ current_password:currentPassword,new_password:newPassword } })
      setCurrentPassword('');setNewPassword('');setConfirmPassword('')
      Taro.showToast({ title:'密码已更新',icon:'success' })
    } catch (error) { Taro.showToast({ title:(error as Error).message,icon:'none' }) }
  }
  const logout = async () => { await logoutAccount(); setSession(null); Taro.showToast({title:'已安全退出',icon:'success'}) }

  if (!session) return <View className='page-shell profile'><PageHead eyebrow='ACCOUNT DATABASE' title='登录后保存到账号。' note='注册登录、用户隔离和管理员权限均由后端数据库验证；未登录时现有本机记录不会丢失。' /><View className='card'><Text className='card-title'>已有数据仍在这台设备</Text><Text className='card-copy'>登录后可主动把旧打卡与反馈迁移到自己的账号。问卷云统计按当前安排暂缓，仍只保存在本机。</Text><Button className='action' onClick={() => Taro.navigateTo({url:'/pages/auth/index'})}>登录 / 注册</Button></View></View>

  const tabs=[{id:'account',label:'账户'},{id:'feedback',label:'建议'},{id:'survey',label:'问卷'}] as const
  return <View className='page-shell profile'><PageHead eyebrow={session.role==='admin'?'ADMIN ACCOUNT':'USER ACCOUNT'} title={`${session.displayName}，你好。`} note={`@${session.username} · 数据库账号 · 会话到期 ${new Date(session.expiresAt).toLocaleDateString('zh-CN')}`} /><View className='profile-tabs'>{tabs.map(item=><View className={tab===item.id?'active':''} key={item.id} onClick={()=>setTab(item.id)}>{item.label}</View>)}</View>
    {tab==='account'?<><View className='stat-grid'><View className='stat'><Text className='stat-value'>{assessment?.score??'—'}</Text><Text className='stat-label'>体态参考</Text></View><View className='stat'><Text className='stat-value'>{checkins.length}</Text><Text className='stat-label'>本机打卡</Text></View><View className='stat'><Text className='stat-value'>{averageScore||'—'}</Text><Text className='stat-label'>平均反馈</Text></View></View><View className='card account-card'><Text className='card-title'>账号与同步</Text><Text className='card-copy'>密码不会保存在设备中。旧本机数据只有在你点击同步后，才会写入当前账号。</Text><Button className='action' onClick={migrate}>同步本机打卡与反馈</Button>{session.role==='admin'?<Button className='action secondary' onClick={()=>Taro.navigateTo({url:'/pages/admin/index'})}>进入管理员端</Button>:null}<Text className='label'>修改密码</Text><Input className='input' password value={currentPassword} placeholder='当前密码' onInput={e=>setCurrentPassword(e.detail.value)} /><Input className='input' password value={newPassword} placeholder='新密码（至少 8 位，含字母和数字）' onInput={e=>setNewPassword(e.detail.value)} /><Input className='input' password value={confirmPassword} placeholder='再次输入新密码' onInput={e=>setConfirmPassword(e.detail.value)} /><Button className='action secondary' onClick={changePassword}>更新密码</Button><Button className='action secondary' onClick={logout}>安全退出</Button></View></>:null}
    {tab==='account'&&reportHistory.length?<View className='card report-history-card'><Text className='card-title'>最近体型报告</Text>{reportHistory.map((item,index)=><View className='history-row' key={item.id} onClick={()=>{Taro.setStorageSync(BODY_REPORT_KEY,item);Taro.removeStorageSync(BODY_REPORT_MEDIA_KEY);Taro.navigateTo({url:'/pages/body-report/index'})}}><View><Text className='history-index'>{String(index+1).padStart(2,'0')}</Text><Text className='history-type'>{item.body_type}结构倾向</Text></View><Text className='history-confidence'>{item.confidence}%</Text></View>)}</View>:null}
    {tab==='feedback'?<View className='card'><Text className='card-title'>建议与问题渠道</Text><Text className='card-copy'>登录状态下写入数据库；服务器配置 QQ 邮箱授权码后会同时发送到 feedback@example.com，并显示真实发送状态。</Text><Text className='label'>类型</Text><View className='chip-row'>{(['建议','问题','投诉'] as const).map(item=><View className={`chip ${feedbackType===item?'active':''}`} key={item} onClick={()=>setFeedbackType(item)}>{item}</View>)}</View><Text className='label'>分类</Text><View className='chip-row'>{['功能','内容','体验','隐私','其他'].map(item=><View className={`chip ${category===item?'active':''}`} key={item} onClick={()=>setCategory(item)}>{item}</View>)}</View><Text className='label'>内容</Text><Textarea className='textarea' maxlength={600} value={message} placeholder='请描述发生了什么，或你希望怎样改进。' onInput={e=>setMessage(e.detail.value)} /><Text className='label'>联系方式（可选）</Text><Input className='input' maxlength={80} value={contact} placeholder='邮箱或微信号' onInput={e=>setContact(e.detail.value)} /><Button className='action' onClick={submitFeedback}>提交反馈</Button>{feedback.slice(0,3).map(item=><Text className='fine-print' key={item.id}>{item.createdAt.slice(0,10)} · {item.syncStatus==='synced'?'数据库已收录':'仅本机'} · 邮件 {item.emailStatus||'未尝试'}</Text>)}</View>:null}
    {tab==='survey'?<View className='card'><Text className='card-title'>使用情况问卷</Text><Text className='card-copy'>按你的安排，问卷云端统计暂缓；当前答卷仅保存在本机。</Text>{surveyQuestions.map((q,index)=><View className='survey-q' key={q.id}><Text className='question-title'>{index+1} · {q.title}</Text><View className='chip-row'>{q.options.map(option=><View className={`chip ${answers[q.id]===option?'active':''}`} key={option} onClick={()=>setAnswers(current=>({...current,[q.id]:option}))}>{option}</View>)}</View></View>)}<Textarea className='textarea' maxlength={400} value={comment} placeholder='补充说明（可选）' onInput={e=>setComment(e.detail.value)} /><Button className='action' onClick={submitSurvey}>保存问卷</Button></View>:null}
  </View>
}
