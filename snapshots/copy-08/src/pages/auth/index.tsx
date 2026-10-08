import { Button, Input, Text, View } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { useState } from 'react'
import PageHead from '../../components/PageHead'
import { loginAccount, registerAccount } from '../../lib/cloud-api'
import './index.scss'

export default function AuthPage() {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [username, setUsername] = useState('')
  const [nickname, setNickname] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [accepted, setAccepted] = useState(false)
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    if (!/^[A-Za-z0-9_]{3,24}$/.test(username)) return Taro.showToast({ title: '账号需为 3–24 位字母、数字或下划线', icon: 'none' })
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) return Taro.showToast({ title: '密码至少 8 位，且同时包含字母和数字', icon: 'none' })
    if (mode === 'register' && (!accepted || nickname.trim().length < 2 || password !== confirmation)) return Taro.showToast({ title: !accepted ? '请先同意协议与隐私说明' : '请检查昵称和两次密码', icon: 'none' })
    setBusy(true)
    try {
      await (mode === 'login' ? loginAccount(username, password) : registerAccount({ username, nickname: nickname.trim(), password, confirm_password: confirmation, accepted_terms: accepted }))
      Taro.showToast({ title: mode === 'login' ? '登录成功' : '注册成功', icon: 'success' })
      setTimeout(() => Taro.navigateBack(), 500)
    } catch (error) { Taro.showToast({ title: (error as Error).message, icon: 'none', duration: 2600 }) }
    finally { setBusy(false) }
  }

  return <View className='page-shell auth-page'>
    <PageHead eyebrow='SECURE ACCOUNT' title={mode === 'login' ? '回到你的训练空间。' : '建立你的训练档案。'} note='账号由后端数据库验证；不同用户的数据相互隔离。管理员不能在这里自行注册。' />
    <View className='auth-switch'><View className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>登录</View><View className={mode === 'register' ? 'active' : ''} onClick={() => setMode('register')}>注册</View></View>
    <View className='card'>
      <Text className='label'>账号</Text><Input className='input' maxlength={24} value={username} placeholder='字母、数字或下划线' onInput={(event) => setUsername(event.detail.value.trim())} />
      {mode === 'register' ? <><Text className='label'>昵称</Text><Input className='input' maxlength={20} value={nickname} placeholder='报告中显示的称呼' onInput={(event) => setNickname(event.detail.value)} /></> : null}
      <Text className='label'>密码</Text><Input className='input' password maxlength={72} value={password} placeholder='至少 8 位，包含字母和数字' onInput={(event) => setPassword(event.detail.value)} />
      {mode === 'register' ? <><Text className='label'>确认密码</Text><Input className='input' password maxlength={72} value={confirmation} placeholder='再次输入密码' onInput={(event) => setConfirmation(event.detail.value)} /><View className={`consent ${accepted ? 'active' : ''}`} onClick={() => setAccepted(!accepted)}><Text>{accepted ? '✓' : ''}</Text><Text>我已阅读并同意用户协议与隐私说明；评估原图仅用于本次分析，完成后删除。</Text></View></> : null}
      <Button className='action' loading={busy} disabled={busy} onClick={submit}>{mode === 'login' ? '安全登录' : '创建账号'}</Button>
    </View>
    <Text className='security-note'>密码采用加盐哈希保存，客户端只保存有期限的会话令牌，不保存明文密码。</Text>
  </View>
}
