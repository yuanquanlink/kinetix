import { type PropsWithChildren } from 'react'
import { useLaunch } from '@tarojs/taro'
import './app.scss'

function App({ children }: PropsWithChildren<any>) {
  useLaunch(() => {
    // 小程序启动时执行：后续在这里做静默登录、加载用户数据
  })

  return children
}

export default App
