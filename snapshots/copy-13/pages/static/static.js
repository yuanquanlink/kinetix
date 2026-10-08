const vk = require('../../utils/vk');
const landmarks = require('../../utils/landmarks');

const getImageInfo = vk.promisify(wx.getImageInfo);

Page({
  data: {
    imagePath: '',
    pointCount: 0,
    totalCount: 0,
    detectMs: 0,
    status: '等待选择图片',
    error: '',
    quality: null,
    showLabels: true,
    mapped: false,
  },

  onReady() {
    this.prepareViewCanvas();
  },

  onUnload() {
    if (this.session) {
      try {
        this.session.destroy();
      } catch (err) {
        // 忽略销毁异常
      }
      this.session = null;
    }
  },

  prepareViewCanvas() {
    wx.createSelectorQuery()
      .select('#view')
      .fields({ node: true, size: true })
      .exec((res) => {
        const item = res && res[0];
        if (!item || !item.node) return;
        this.viewCanvas = item.node;
      });
  },

  onToggleLabels() {
    this.setData({ showLabels: !this.data.showLabels });
    if (this.last) this.render(this.last);
  },

  onChoose() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      sizeType: ['compressed'],
      success: (res) => {
        const file = res.tempFiles && res.tempFiles[0];
        if (file) this.run(file.tempFilePath);
      },
      fail: () => {},
    });
  },

  async ensureSession() {
    if (this.session) return this.session;
    this.setData({ status: '正在启动 VKSession…' });
    this.session = await vk.createBodySession(2);
    this.session.on('updateAnchors', (anchors) => this.onAnchors(anchors));
    return this.session;
  },

  async run(filePath) {
    this.setData({
      error: '',
      quality: null,
      pointCount: 0,
      totalCount: 0,
      status: '正在解码图片…',
      imagePath: filePath,
    });
    try {
      const info = await getImageInfo({ src: filePath });
      const size = vk.fitSize(info.width, info.height, vk.MAX_EDGE);
      const frame = await vk.decodeImage(filePath, size.width, size.height);
      this.frameSize = size;

      const session = await this.ensureSession();
      this.setData({ status: '正在检测关键点…' });
      this.detectStart = Date.now();
      session.detectBody({
        frameBuffer: frame.buffer,
        width: size.width,
        height: size.height,
        scoreThreshold: 0.5,
        sourceType: 1,
      });
    } catch (err) {
      this.setData({
        status: '失败',
        error: String(err && err.message ? err.message : err),
      });
    }
  },

  onAnchors(anchors) {
    const cost = this.detectStart ? Date.now() - this.detectStart : 0;
    const list = anchors || [];
    if (!list.length) {
      this.setData({
        status: '未检测到人体',
        error: '没有识别到完整人体，请换一张全身、正面、光线充足的照片。',
        pointCount: 0,
        totalCount: 0,
        detectMs: cost,
      });
      return;
    }

    const anchor = list[0];
    const points = anchor.points || [];
    const confidence = anchor.confidence || [];

    this.last = { points: points, confidence: confidence };
    this.render(this.last);

    this.setData({
      status: '检测完成',
      pointCount: landmarks.validPoints(points, confidence, 0.5).length,
      totalCount: points.length,
      detectMs: cost,
      quality: landmarks.evaluateCaptureQuality(points, confidence),
      mapped: landmarks.isIndexMapped(),
    });
  },

  render(payload) {
    const canvas = this.viewCanvas;
    const size = this.frameSize;
    if (!canvas || !size) return;

    canvas.width = size.width;
    canvas.height = size.height;
    const ctx = canvas.getContext('2d');

    const draw = () => {
      ctx.fillStyle = '#1b201c';
      ctx.fillRect(0, 0, size.width, size.height);
      if (this.viewImage) {
        ctx.drawImage(this.viewImage, 0, 0, size.width, size.height);
      }
      vk.drawLandmarks(
        ctx,
        payload.points,
        payload.confidence,
        size.width,
        size.height,
        this.data.showLabels
      );
    };

    if (this.viewImage) {
      draw();
      return;
    }

    const image = canvas.createImage();
    image.onload = () => {
      this.viewImage = image;
      draw();
    };
    image.onerror = () => draw();
    image.src = this.data.imagePath;
  },
});
