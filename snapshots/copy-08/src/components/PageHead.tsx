import { Text, View } from '@tarojs/components'

export default function PageHead({ eyebrow, title, note }: { eyebrow: string; title: string; note?: string }) {
  return (
    <View className='page-head'>
      <Text className='eyebrow'>{eyebrow}</Text>
      <Text className='page-title'>{title}</Text>
      {note ? <Text className='page-note'>{note}</Text> : null}
    </View>
  )
}
