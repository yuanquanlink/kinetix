import { type PropsWithChildren } from 'react'
import { useLaunch } from '@tarojs/taro'
import { initCloudContainer } from './lib/api-transport'
import './app.scss'

function App({ children }: PropsWithChildren<any>) {
  useLaunch(() => {
    void initCloudContainer()
  })

  return children
}

export default App
