import { View, Text, Button } from '@tarojs/components'
import Taro from '@tarojs/taro'
import './index.scss'

export default function Index() {
  const handleAssess = () => {
    Taro.navigateTo({ url: '/pages/assess/index' })
  }

  const handleTraining = () => {
    Taro.showToast({ title: '训练台开发中', icon: 'none' })
  }

  return (
    <View className='index'>
      <View className='hero'>
        <View className='brand-mark'>
          <Text className='brand-mark-text'>K</Text>
        </View>
        <View className='brand-text'>
          <Text className='brand-en'>KINETIX</Text>
          <Text className='brand-cn'>体序</Text>
        </View>
      </View>

      <View className='slogan-wrap'>
        <Text className='slogan'>不是给身材打分，是帮训练排优先级。</Text>
      </View>

      <Text className='desc'>
        两张全身照，在手机本地识别身体关键点，看懂比例与轴线，把训练时间用在最值得改变的地方。
      </Text>

      <View className='privacy'>
        <Text className='privacy-mark'>·</Text>
        <Text className='privacy-text'>照片只在本机分析，不上传、不保存</Text>
      </View>

      <Button className='btn primary' onClick={handleAssess}>
        开始体态评估
      </Button>
      <Button className='btn ghost' onClick={handleTraining}>
        进入训练台
      </Button>

      <View className='status'>
        <Text className='status-title'>工程状态</Text>
        <Text className='status-item'>Taro 4.2.1 骨架已就位</Text>
        <Text className='status-item'>识别方案：微信 VKSession（端侧）</Text>
        <Text className='status-item'>待接入：评估 / 计划 / 打卡 / 训练台</Text>
      </View>
    </View>
  )
}
