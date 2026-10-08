/**
 * KINETIX 小程序端关键点工具
 *
 * 背景（已验证的事实）：
 * - VKSession 的 body 检测通过 `anchor.points[]` 返回关键点，坐标为相对视窗的归一化值
 *   （x/y 取值 [0,1]，0 为左/上边缘），另有 `anchor.confidence[]` 给出逐点置信度，
 *   `anchor.score` 是整体置信值。
 * - VKSession 的人体关键点数量与 MediaPipe 的 33 点**不一致**（3D 扩展能力下为 24 点），
 *   且官方没有公开索引到身体部位的映射表 —— 因此本文件的 INDEX 映射必须由真机打点确认。
 * - 小程序基础库需 >= 2.28.0，且必须真机调试（模拟器不支持）。
 *
 * 因此本文件分两层：
 *   第一层「整体几何」（与索引无关，现在就能用）：包围盒、占比、对称性、置信度统计。
 *   第二层「精确指标」（需要索引映射，映射确认后补全）：肩髋比、肩线倾斜、骨盆倾斜。
 */

// ---------- 第一层：整体几何（不依赖索引，立即可用） ----------

/** 关键点数量，运行时以实际返回值优先，此处仅作提示 */
const VK_BODY_POINT_COUNT_HINT = 24;

/** MediaPipe Pose 的 33 点名称，用于与 VKSession 打点结果逐一对号 */
const MEDIAPIPE_33 = [
  'nose', 'left_eye_inner', 'left_eye', 'left_eye_outer',
  'right_eye_inner', 'right_eye', 'right_eye_outer',
  'left_ear', 'right_ear', 'mouth_left', 'mouth_right',
  'left_shoulder', 'right_shoulder', 'left_elbow', 'right_elbow',
  'left_wrist', 'right_wrist', 'left_pinky', 'right_pinky',
  'left_index', 'right_index', 'left_thumb', 'right_thumb',
  'left_hip', 'right_hip', 'left_knee', 'right_knee',
  'left_ankle', 'right_ankle', 'left_heel', 'right_heel',
  'left_foot_index', 'right_foot_index',
];

/**
 * 索引映射表 —— 必须真机校准后填写。
 * 用法：在「静态图检测」页拍照打点，对照画面中标注的索引数字，
 * 记录每个索引对应的身体部位，然后填在这里。
 *
 * 例如（仅为格式示例，数值未经确认，不可直接使用）：
 *   shoulderLeft: 11, shoulderRight: 12, hipLeft: 23, hipRight: 24
 */
const VK_INDEX = {
  // TODO(真机校准): 头顶 / 鼻 / 颈
  head: null,
  neck: null,
  // TODO(真机校准): 左右肩
  shoulderLeft: null,
  shoulderRight: null,
  // TODO(真机校准): 左右髋
  hipLeft: null,
  hipRight: null,
  // TODO(真机校准): 左右踝/脚
  ankleLeft: null,
  ankleRight: null,
};

/** 映射是否已校准完成 */
function isIndexMapped() {
  return VK_INDEX.shoulderLeft !== null && VK_INDEX.hipLeft !== null;
}

/** 取有效点（置信度达标的点） */
function validPoints(points, confidence, minConf) {
  const threshold = typeof minConf === 'number' ? minConf : 0.5;
  const out = [];
  for (let i = 0; i < points.length; i += 1) {
    const point = points[i];
    const conf = confidence && confidence[i] !== undefined ? confidence[i] : 1;
    if (!point) continue;
    if (conf < threshold) continue;
    out.push({ index: i, x: point.x, y: point.y, confidence: conf });
  }
  return out;
}

/** 包围盒（归一化坐标），用于判断完整入镜与取景距离 */
function boundingBox(valid) {
  if (!valid.length) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  valid.forEach((point) => {
    if (point.x < minX) minX = point.x;
    if (point.y < minY) minY = point.y;
    if (point.x > maxX) maxX = point.x;
    if (point.y > maxY) maxY = point.y;
  });
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
    centerX: (minX + maxX) / 2,
    centerY: (minY + maxY) / 2,
  };
}

/**
 * 拍照/取景质量评估 —— 不依赖索引映射，PoC 阶段即可跑。
 * 返回一组可读的检查项，供 UI 直接展示「哪里没站好」。
 */
function evaluateCaptureQuality(points, confidence) {
  const valid = validPoints(points, confidence, 0.5);
  if (valid.length < 5) {
    return {
      ok: false,
      level: 'fail',
      headline: '没有检测到完整人体',
      checks: [{ key: 'detect', ok: false, text: '请后退让全身入镜，避免遮挡' }],
      stats: { validCount: valid.length, totalCount: points.length },
    };
  }

  const box = boundingBox(valid);
  const checks = [];

  // 1) 完整入镜：包围盒不能贴边（贴边通常意味着被裁切）
  const margin = 0.02;
  const touchesEdge =
    box.minX < margin || box.maxX > 1 - margin || box.minY < margin || box.maxY > 1 - margin;
  checks.push({
    key: 'inFrame',
    ok: !touchesEdge,
    text: touchesEdge ? '身体贴到了画面边缘，请后退一步或调整取景' : '身体完整入镜',
  });

  // 2) 取景距离：人体高度占画面的比例
  const heightRatio = box.height;
  let distanceText = '距离合适';
  let distanceOk = true;
  if (heightRatio < 0.55) {
    distanceOk = false;
    distanceText = '人离得太远，请靠近一些（建议占画面 60%~90%）';
  } else if (heightRatio > 0.95) {
    distanceOk = false;
    distanceText = '人离得太近，请后退一些（建议占画面 60%~90%）';
  }
  checks.push({ key: 'distance', ok: distanceOk, text: distanceText });

  // 3) 水平居中：人体中心与画面中心的偏差
  const centerOffset = Math.abs(box.centerX - 0.5);
  const centeredOk = centerOffset < 0.18;
  checks.push({
    key: 'centered',
    ok: centeredOk,
    text: centeredOk ? '站位居中' : '请站到画面中间（当前偏' + (box.centerX < 0.5 ? '左' : '右') + '）',
  });

  // 4) 大致站正：左右两侧点的平均置信与分布是否均衡（粗略判据）
  const leftPoints = valid.filter((point) => point.x < box.centerX);
  const rightPoints = valid.filter((point) => point.x >= box.centerX);
  const balance = Math.min(leftPoints.length, rightPoints.length) /
    Math.max(1, Math.max(leftPoints.length, rightPoints.length));
  const balanceOk = balance > 0.4;
  checks.push({
    key: 'balance',
    ok: balanceOk,
    text: balanceOk ? '左右分布正常' : '身体可能侧转或偏斜，请正对镜头',
  });

  // 5) 整体置信度
  const avgConf = valid.reduce((sum, point) => sum + point.confidence, 0) / valid.length;
  const confOk = avgConf >= 0.6;
  checks.push({
    key: 'confidence',
    ok: confOk,
    text: confOk
      ? '识别置信度 ' + Math.round(avgConf * 100) + '%'
      : '识别置信度偏低（' + Math.round(avgConf * 100) + '%），请改善光线后重拍',
  });

  const failed = checks.filter((check) => !check.ok);
  return {
    ok: failed.length === 0,
    level: failed.length === 0 ? 'pass' : failed.length <= 2 ? 'warn' : 'fail',
    headline: failed.length === 0 ? '取景合格，可以拍照' : failed[0].text,
    checks,
    stats: {
      validCount: valid.length,
      totalCount: points.length,
      avgConfidence: Math.round(avgConf * 100),
      heightRatio: Math.round(heightRatio * 100),
    },
  };
}

// ---------- 第二层：精确体态指标（需要索引映射） ----------

/** 两点距离（归一化坐标） */
function distance(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

/** 由 a→b 的向量与水平线的夹角（度），用于轴线倾斜 */
function tiltDegrees(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return Math.abs((Math.atan2(dy, dx) * 180) / Math.PI);
}

/**
 * 计算体态指标。映射未校准时返回 null，避免给出错误数字。
 * 映射确认后，这里的公式与 Web 版 app/lib/pose-analysis.ts 保持一致口径。
 */
function computeMetrics(points, confidence) {
  if (!isIndexMapped()) return null;

  const pick = (index) => {
    if (index === null || !points[index]) return null;
    const conf = confidence && confidence[index] !== undefined ? confidence[index] : 1;
    if (conf < 0.5) return null;
    return { x: points[index].x, y: points[index].y };
  };

  const shoulderL = pick(VK_INDEX.shoulderLeft);
  const shoulderR = pick(VK_INDEX.shoulderRight);
  const hipL = pick(VK_INDEX.hipLeft);
  const hipR = pick(VK_INDEX.hipRight);
  if (!shoulderL || !shoulderR || !hipL || !hipR) return null;

  const shoulderWidth = distance(shoulderL, shoulderR);
  const hipWidth = distance(hipL, hipR);
  const shoulderMid = { x: (shoulderL.x + shoulderR.x) / 2, y: (shoulderL.y + shoulderR.y) / 2 };
  const hipMid = { x: (hipL.x + hipR.x) / 2, y: (hipL.y + hipR.y) / 2 };

  return {
    shoulderHipRatio: hipWidth > 0 ? Number((shoulderWidth / hipWidth).toFixed(3)) : null,
    upperLowerRatio: null,
    shoulderTilt: Number(tiltDegrees(shoulderL, shoulderR).toFixed(2)),
    hipTilt: Number(tiltDegrees(hipL, hipR).toFixed(2)),
    torsoOffset: Number(Math.abs(shoulderMid.x - hipMid.x).toFixed(4)),
  };
}

module.exports = {
  VK_BODY_POINT_COUNT_HINT,
  MEDIAPIPE_33,
  VK_INDEX,
  isIndexMapped,
  validPoints,
  boundingBox,
  evaluateCaptureQuality,
  distance,
  tiltDegrees,
  computeMetrics,
};
