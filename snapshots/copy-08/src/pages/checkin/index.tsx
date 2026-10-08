import { Button, Image, Picker, Text, Textarea, Video, View } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { useMemo, useState } from 'react'
import PageHead from '../../components/PageHead'
import { evaluateCheckin, KEYS, makeId, readValue, todayKey, writeValue, type CheckinRecord } from '../../lib/local-data'
import { analyzeCheckinMedia, apiRequest, currentSession } from '../../lib/cloud-api'
import './index.scss'

const scaleLabels = ['很低', '偏低', '适中', '良好', '很高']

function Scale({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return <View className='scale'><View className='scale-head'><Text>{label}</Text><Text>{value}/5 · {scaleLabels[value - 1]}</Text></View><View className='scale-row'>{[1,2,3,4,5].map((item) => <View className={item <= value ? 'active' : ''} key={item} onClick={() => onChange(item)}>{item}</View>)}</View></View>
}

export default function Checkin() {
  const [records, setRecords] = useState<CheckinRecord[]>([])
  const [type, setType] = useState<CheckinRecord['type']>('text')
  const [date, setDate] = useState(todayKey())
  const [mediaPath, setMediaPath] = useState('')
  const [note, setNote] = useState('')
  const [completion, setCompletion] = useState(4)
  const [stability, setStability] = useState(3)
  const [effort, setEffort] = useState(3)
  const [discomfort, setDiscomfort] = useState(false)
  const [result, setResult] = useState<{ score: number; evaluation: string } | null>(null)
  const [busy, setBusy] = useState(false)
  useDidShow(() => setRecords(readValue<CheckinRecord[]>(KEYS.checkins, [])))

  const streak = useMemo(() => {
    const dates = new Set(records.map((item) => item.date)); let total = 0; const cursor = new Date()
    if (!dates.has(todayKey())) cursor.setDate(cursor.getDate() - 1)
    while (dates.has(`${cursor.getFullYear()}-${String(cursor.getMonth()+1).padStart(2,'0')}-${String(cursor.getDate()).padStart(2,'0')}`)) { total += 1; cursor.setDate(cursor.getDate() - 1) }
    return total
  }, [records])

  const pickMedia = async () => {
    try {
      const res = await Taro.chooseMedia({ count: 1, mediaType: [type === 'video' ? 'video' : 'image'], sourceType: ['camera', 'album'], maxDuration: 60, sizeType: ['compressed'] })
      const tempPath = res.tempFiles?.[0]?.tempFilePath
      if (!tempPath) return
      try {
        const saved = await Taro.saveFile({ tempFilePath: tempPath })
        setMediaPath('savedFilePath' in saved ? saved.savedFilePath : tempPath)
      } catch {
        setMediaPath(tempPath)
      }
    } catch {
      // 用户取消不提示。
    }
  }

  const save = async () => {
    if (type !== 'text' && !mediaPath) return Taro.showToast({ title: `请先选择${type === 'photo' ? '照片' : '视频'}`, icon: 'none' })
    if (!note.trim() && type === 'text') return Taro.showToast({ title: '请写下今天练了什么', icon: 'none' })
    if (type === 'text' && note.trim().length < 12) return Taro.showToast({ title: '文字打卡请至少写清动作、组数或时长', icon: 'none' })
    setBusy(true)
    const evaluation = evaluateCheckin({ completion, stability, effort, discomfort })
    let analysis:any = null
    try { if (type !== 'text' && currentSession()) analysis = await analyzeCheckinMedia(mediaPath) } catch (error) { Taro.showToast({ title:`媒体分析未完成：${(error as Error).message}`,icon:'none' }) }
    const confidence = type === 'video' ? (analysis?.confidence ?? 45) : type === 'photo' ? (analysis?.confidence ?? 38) : 25
    const evidenceLabel = type === 'video' ? '多帧视频证据' : type === 'photo' ? '单帧照片证据' : '用户文字自述'
    const record: CheckinRecord = { id: makeId('checkin'), date, type, mediaPath, note: note.trim(), completion, stability, effort, discomfort, ...evaluation, confidence, evidenceLabel, syncStatus:'local', createdAt: new Date().toISOString() }
    const next = [record, ...records].sort((a,b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 120)
    writeValue(KEYS.checkins, next); setRecords(next); setResult({ score:evaluation.score,evaluation:analysis?.summary || evaluation.evaluation })
    if (currentSession()) {
      try { await apiRequest('/api/v1/checkins',{method:'POST',data:{checkin_date:date,text:record.note,completion,stability,perceived_exertion:effort,discomfort,media_type:type,media_url:null,analysis:{...analysis,score:evaluation.score,evidence_level:evidenceLabel},client_record_id:record.id}});record.syncStatus='synced';writeValue(KEYS.checkins,next);setRecords([...next]);Taro.showToast({title:'已保存到账号',icon:'success'}) }
      catch(error){record.syncStatus='failed';writeValue(KEYS.checkins,next);setRecords([...next]);Taro.showToast({title:'已保存本机，稍后可同步',icon:'none'})}
    } else Taro.showToast({ title: '已保存本机；登录后可同步', icon: 'success' })
    setBusy(false)
  }

  const remove = async (id: string) => {
    const answer = await Taro.showModal({ title: '删除这条打卡？', content: '删除后无法恢复，其他记录不受影响。', confirmColor: '#ff7b72' })
    if (!answer.confirm) return
    const next = records.filter((item) => item.id !== id); writeValue(KEYS.checkins, next); setRecords(next)
  }

  return <View className='page-shell checkin'>
    <PageHead eyebrow='TRAINING CHECK-IN' title='练完，留下一次反馈。' note='证据准确度：视频多帧分析 > 照片单帧参考 > 文字自述。所有结果均为训练参考，不是医疗判断。' />
    <View className='stat-grid'><View className='stat'><Text className='stat-value'>{records.length}</Text><Text className='stat-label'>累计记录</Text></View><View className='stat'><Text className='stat-value'>{streak}</Text><Text className='stat-label'>连续天数</Text></View><View className='stat'><Text className='stat-value'>{records[0]?.score ?? '—'}</Text><Text className='stat-label'>最近反馈</Text></View></View>
    <View className='card form-card'>
      <Text className='label'>打卡方式</Text><View className='type-row'>{([{value:'text',label:'文字'},{value:'photo',label:'拍照'},{value:'video',label:'视频'}] as const).map((item) => <View className={`type-card ${type === item.value ? 'active' : ''}`} key={item.value} onClick={() => { setType(item.value); setMediaPath('') }}><Text className='type-mark'>{item.value === 'text' ? 'T' : item.value === 'photo' ? 'P' : 'V'}</Text><Text>{item.label}打卡</Text></View>)}</View>
      <Text className='label'>日期</Text><Picker mode='date' end={todayKey()} value={date} onChange={(event) => setDate(String(event.detail.value))}><View className='date-picker'>{date}<Text>选择日期</Text></View></Picker>
      {type !== 'text' ? <><Text className='label'>{type === 'photo' ? '训练照片' : '动作视频（建议 10–30 秒）'}</Text><View className='media-box' onClick={pickMedia}>{mediaPath ? (type === 'photo' ? <Image className='media-preview' src={mediaPath} mode='aspectFill' /> : <Video className='media-preview' src={mediaPath} controls />) : <><Text className='media-plus'>＋</Text><Text>拍摄或从相册选择</Text></>}</View></> : null}
      {type==='text'?<View className='text-standard'><Text>文字打卡标准</Text><Text>至少写清：动作名称 + 组数/次数或时长 + 主观感受。示例：深蹲 4×8，组间休息 60 秒，最后一组膝盖轻微晃动。</Text></View>:null}
      <Text className='label'>训练备注</Text><Textarea className='textarea' maxlength={400} value={note} placeholder='动作 + 组数/时长 + 感受或不适情况' onInput={(event) => setNote(event.detail.value)} />
    </View>
    <View className='card'><Text className='card-title'>本次动作评估</Text><Text className='card-copy'>视频会抽取最多 24 帧分析关键点可见度、动作幅度和中心稳定性；照片只分析静态关键点；文字按填写标准和自评分生成低置信度反馈。</Text><Scale label='完成度' value={completion} onChange={setCompletion} /><Scale label='动作稳定' value={stability} onChange={setStability} /><Scale label='主观用力' value={effort} onChange={setEffort} /><Text className='label'>是否出现疼痛、麻木或明显受限？</Text><View className='chip-row'><View className={`chip ${!discomfort ? 'active' : ''}`} onClick={() => setDiscomfort(false)}>没有</View><View className={`chip danger-chip ${discomfort ? 'active' : ''}`} onClick={() => setDiscomfort(true)}>有不适</View></View><Button className='action' loading={busy} disabled={busy} onClick={save}>保存并生成反馈</Button></View>
    {result ? <View className='result-card'><Text className='result-score'>{result.score}</Text><View><Text className='result-title'>本次动作反馈</Text><Text className='result-copy'>{result.evaluation}</Text></View></View> : null}
    <View className='records'><Text className='card-title'>最近打卡</Text>{records.length ? records.slice(0,8).map((item) => <View className='record' key={item.id}><View className='record-top'><Text>{item.date} · {item.type === 'text' ? '文字' : item.type === 'photo' ? '照片' : '视频'}</Text><Text className='record-score'>{item.score}</Text></View>{item.mediaPath&&item.type==='video'?<Video className='record-media' src={item.mediaPath} controls />:null}{item.mediaPath&&item.type==='photo'?<Image className='record-media' src={item.mediaPath} mode='aspectFill' />:null}<Text className='record-copy'>{item.note || item.evaluation}</Text><Text className='record-evidence'>{item.evidenceLabel||'历史记录'} · 置信度 {item.confidence??'—'}% · {item.syncStatus==='synced'?'账号已同步':'本机记录'}</Text><View className='record-delete' onClick={() => remove(item.id)}>删除这条</View></View>) : <Text className='empty'>还没有记录，完成第一条打卡后会在这里形成训练节奏。</Text>}</View>
  </View>
}
