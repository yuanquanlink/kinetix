App({
  globalData: {
    // 最近一次检测结果，供两个页面之间共享
    lastPoints: null,
    // 真机日志：把每次检测的关键点数量记录下来，用于建立映射表
    probeLog: []
  },
});
