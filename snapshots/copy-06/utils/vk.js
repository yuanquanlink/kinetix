/**
 * VKSession 通用封装：解码、会话创建、绘制。
 * 两个页面（静态图 / 实时）共用，避免重复。
 */

const MAX_EDGE = 640;

/** 把回调式小程序 API 包成 Promise */
function promisify(fn) {
  return function wrapped(options) {
    return new Promise((resolve, reject) => {
      fn(
        Object.assign({}, options, {
          success: resolve,
          fail: reject,
        })
      );
    });
  };
}

/** 按最长边等比缩放，控制解码开销 */
function fitSize(width, height, maxEdge) {
  const limit = maxEdge || MAX_EDGE;
  const scale = Math.min(1, limit / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/**
 * 把图片解码成 RGBA 像素数据。
 * 关键点：detectBody 要的 frameBuffer 是「每四项表示一个像素」的 RGBA 数据，
 * 不是图片文件本身 —— 所以必须先用 canvas 解码再取 getImageData。
 */
function decodeImage(filePath, width, height) {
  return new Promise((resolve, reject) => {
    let canvas;
    try {
      canvas = wx.createOffscreenCanvas({ type: '2d', width: width, height: height });
    } catch (err) {
      reject(new Error('createOffscreenCanvas 不可用：' + err));
      return;
    }
    const ctx = canvas.getContext('2d');
    const image = canvas.createImage();
    image.onload = () => {
      try {
        ctx.drawImage(image, 0, 0, width, height);
        const imageData = ctx.getImageData(0, 0, width, height);
        resolve({ buffer: imageData.data.buffer, width: width, height: height, image: image });
      } catch (err) {
        reject(new Error('getImageData 失败：' + err));
      }
    };
    image.onerror = () => reject(new Error('图片解码失败'));
    image.src = filePath;
  });
}

/**
 * 创建并启动 body 检测会话。
 * @param {number} mode 1 = 摄像头实时，2 = 手动传入静态图像
 */
function createBodySession(mode) {
  return new Promise((resolve, reject) => {
    let session;
    try {
      session = wx.createVKSession({
        track: { body: { mode: mode } },
        version: 'v1',
      });
    } catch (err) {
      reject(new Error('createVKSession 不可用（需基础库 2.28.0+，且必须真机调试）：' + err));
      return;
    }
    session.start((errno) => {
      if (errno) {
        reject(new Error('VKSession 启动失败，errno = ' + errno));
        return;
      }
      resolve(session);
    });
  });
}

/** 在 canvas 上画出所有关键点，并标注索引号（用于建立映射表） */
function drawLandmarks(ctx, points, confidence, width, height, showLabels) {
  const confList = confidence || [];
  for (let i = 0; i < points.length; i += 1) {
    const point = points[i];
    if (!point) continue;
    const x = point.x * width;
    const y = point.y * height;
    const conf = confList[i] === undefined ? 1 : confList[i];
    const good = conf >= 0.5;

    ctx.beginPath();
    ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.fillStyle = good ? '#c9ff38' : '#ff7b72';
    ctx.fill();

    if (showLabels) {
      const label = String(i);
      ctx.font = 'bold 22px monospace';
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(8,10,9,0.92)';
      ctx.strokeText(label, x + 12, y - 12);
      ctx.fillStyle = good ? '#ffffff' : '#ff7b72';
      ctx.fillText(label, x + 12, y - 12);
    }
  }
}

module.exports = {
  MAX_EDGE: MAX_EDGE,
  promisify: promisify,
  fitSize: fitSize,
  decodeImage: decodeImage,
  createBodySession: createBodySession,
  drawLandmarks: drawLandmarks,
};
