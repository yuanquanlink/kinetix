export default defineAppConfig({
  pages: [
    'pages/index/index',
    'pages/assess/index',
    'pages/plan/index',
    'pages/checkin/index',
    'pages/profile/index',
    'pages/capture/index',
    'pages/body-report/index',
    'pages/auth/index',
    'pages/admin/index',
  ],
  window: {
    backgroundTextStyle: 'dark',
    navigationBarBackgroundColor: '#080a09',
    navigationBarTitleText: 'KINETIX 体序',
    navigationBarTextStyle: 'white',
    backgroundColor: '#080a09',
  },
  permission: {
    'scope.camera': {
      desc: '用于拍摄正面、侧面和背面全身照，以及记录训练打卡素材',
    },
  },
  tabBar: {
    color: '#737c74',
    selectedColor: '#c9ff38',
    backgroundColor: '#0f1210',
    borderStyle: 'black',
    list: [
      { pagePath: 'pages/index/index', text: '首页' },
      { pagePath: 'pages/assess/index', text: '评估' },
      { pagePath: 'pages/plan/index', text: '计划' },
      { pagePath: 'pages/checkin/index', text: '打卡' },
      { pagePath: 'pages/profile/index', text: '我的' },
    ],
  },
})
