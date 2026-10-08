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
    backgroundTextStyle: 'light',
    navigationBarBackgroundColor: '#080c0f',
    navigationBarTitleText: 'KINETIX 体序',
    navigationBarTextStyle: 'white',
    backgroundColor: '#080c0f',
  },
  permission: {
    'scope.camera': {
      desc: '用于拍摄正面、侧面和背面全身照，以及记录训练打卡素材',
    },
  },
  tabBar: {
    color: '#737c74',
    selectedColor: '#c9ff38',
    backgroundColor: '#0d1316',
    borderStyle: 'black',
    list: [
      { pagePath: 'pages/index/index', text: '首页', iconPath: 'assets/tabbar/home.png', selectedIconPath: 'assets/tabbar/home-active.png' },
      { pagePath: 'pages/assess/index', text: '评估', iconPath: 'assets/tabbar/assess.png', selectedIconPath: 'assets/tabbar/assess-active.png' },
      { pagePath: 'pages/plan/index', text: '计划', iconPath: 'assets/tabbar/plan.png', selectedIconPath: 'assets/tabbar/plan-active.png' },
      { pagePath: 'pages/checkin/index', text: '打卡', iconPath: 'assets/tabbar/checkin.png', selectedIconPath: 'assets/tabbar/checkin-active.png' },
      { pagePath: 'pages/profile/index', text: '我的', iconPath: 'assets/tabbar/profile.png', selectedIconPath: 'assets/tabbar/profile-active.png' },
    ],
  },
})
