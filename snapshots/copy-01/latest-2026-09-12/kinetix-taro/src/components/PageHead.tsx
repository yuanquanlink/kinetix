import { Text, View } from '@tarojs/components'

export default function PageHead({ eyebrow, title, note }: { eyebrow: string; title: string; note?: string }) {
  return (
    <View className='page-head'>
      <View className='page-head-kicker'><Text className='eyebrow'>{eyebrow}</Text><View className='page-head-rule' /></View>
      <Text className='page-title'>{title}</Text>
      {note ? <Text className='page-note'>{note}</Text> : null}
    </View>
  )
}
