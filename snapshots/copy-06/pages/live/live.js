const vk = require('../../utils/vk');
const landmarks = require('../../utils/landmarks');

const getImageInfo = vk.promisify(wx.getImageInfo);

// 抽帧间隔：需求 2 的「实时引导」只需要每秒 1~2 次判断，不需要 30fps 视频流
const INTERVAL = 700;
const FRAME_MAX_EDGE = 480;

const EMPTY_QUALITY = {
  ok: false,
  level: 'fail',
  headline: '未检测到人体',
  checks: [],
  stats: { validCount: 0, totalCount: 0, avgConfidence: 0, heightRatio: 0 },
};

Page({
  data: {
    running: false,
    status: '未开始',
    error: '',
    quality: null,
    pointCount: 0,
    totalCount: 0,
    costMs: 0,
    fps: 0,
  },

  onReady() {
    try {
      this.cameraCtx = wx.createCameraContext();
    } catch (err) {
      this.setData({ error: '相机初始化失败：' + err });
    }
  },

  onUnload() {
    this.stop();
  },

  onToggle() {
    if (this.data.running) this.stop();
    else this.start();
  },

  async start() {
    this.setData({ running: true, status: '正在启动会话…', error: '' });
    try {
      if (!this.cameraCtx) this.cameraCtx = wx.createCameraContext();
      this.stamps = [];
      this.session = await vk.createBodySession(2);
      this.session.on('updateAnchors', (anchors) => this.onAnchors(anchors));
      this.setData({ status: '检测中 · 请站远一点让全身入镜' });
      this.scheduleNext();
    } catch (err) {
      this.setData({
        running: false,
        status: '启动失败',
        error: String(err && err.message ? err.message : err),
      });
    }
  },

  stop() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.session) {
      try {
        this.session.stop();
        this.session.destroy();
      } catch (err) {
        // 忽略
      }
      this.session = null;
    }
    this.setData({ running: false, status: '已停止', fps: 0 });
  },

  scheduleNext() {
    if (!this.data.running) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.tick(), INTERVAL);
  },

  tick() {
    if (!this.data.running || !this.cameraCtx || !this.session) return;
    const startedAt = Date.now();
    this.cameraCtx.takePhoto({
      quality: 'low',
      success: (res) => this.process(res.tempImagePath, startedAt),
      fail: () => this.scheduleNext(),
    });
  },

  async process(filePath, startedAt) {
    try {
      const info = await getImageInfo({ src: filePath });
      const size = vk.fitSize(info.width, info.height, FRAME_MAX_EDGE);
      const frame = await vk.decodeImage(filePath, size.width, size.height);
      this.frameSize = size;
      this.detectStart = startedAt;
      // sourceType: 0 表示输入来自连续视频帧，官方说明此场景下效果更优
      this.session.detectBody({
        frameBuffer: frame.buffer,
        width: size.width,
        height: size.height,
        scoreThreshold: 0.5,
        sourceType: 0,
      });
    } catch (err) {
      // 单帧失败不打断循环
    } finally {
      setTimeout(() => this.scheduleNext(), 900);
    }
  },

  onAnchors(anchors) {
    if (!this.data.running) return;
    const cost = this.detectStart ? Date.now() - this.detectStart : 0;
    const list = anchors || [];
    const anchor = list[0];
    const points = (anchor && anchor.points) || [];
    const confidence = (anchor && anchor.confidence) || [];

    const quality = points.length
      ? landmarks.evaluateCaptureQuality(points, confidence)
      : EMPTY_QUALITY;

    this.setData({
      quality: quality,
      pointCount: quality.stats.validCount,
      totalCount: points.length,
      costMs: cost,
    });
    this.pushStamp();
  },

  /** 用最近几帧的时间戳估算实际可用帧率 */
  pushStamp() {
    if (!this.stamps) this.stamps = [];
    this.stamps.push(Date.now());
    if (this.stamps.length > 6) this.stamps.shift();
    if (this.stamps.length >= 2) {
      const span = this.stamps[this.stamps.length - 1] - this.stamps[0];
      const fps = span > 0 ? ((this.stamps.length - 1) / span) * 1000 : 0;
      this.setData({ fps: Number(fps.toFixed(2)) });
    }
  },

  onCameraError(e) {
    const detail = e && e.detail ? e.detail.errMsg : '未知错误';
    this.setData({ error: '相机错误：' + detail, running: false });
    this.stop();
  },
});
