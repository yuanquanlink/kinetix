export type Landmark = {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
};

export type Goal = "shape" | "strength" | "mobility" | "fat-loss";
export type Experience = "beginner" | "regular" | "advanced";

export type AnalysisProfile = {
  goal: Goal;
  heightCm: number;
  experience: Experience;
  equipment: string[];
};

export type BodyMetric = {
  key: string;
  label: string;
  value: number;
  display: string;
  note: string;
};

export type Recommendation = {
  id: string;
  priority: number;
  area: string;
  title: string;
  reason: string;
  exercises: string[];
  dose: string;
  videoUrl: string;
};

export type AssessmentResult = {
  score: number;
  summary: string;
  metrics: BodyMetric[];
  recommendations: Recommendation[];
  focusAreas: string[];
  confidence: number;
  /** Raw geometry, kept so the plan can be re-ranked without new photos. */
  values: AnalysisValues;
  landmarks: {
    front: Landmark[];
    side: Landmark[];
  };
  dimensions: {
    front: { width: number; height: number };
    side: { width: number; height: number };
  };
  generatedAt: string;
};

export type AnalysisValues = {
  shoulderTilt: number;
  hipTilt: number;
  headOffset: number;
  torsoLean: number;
  kneeDeviation: number;
  shoulderHipRatio: number;
};

type Point = { x: number; y: number };

const requiredFront = [0, 11, 12, 23, 24, 25, 26, 27, 28];
const requiredSideLeft = [7, 11, 23, 25, 27];
const requiredSideRight = [8, 12, 24, 26, 28];

const average = (values: number[]) =>
  values.reduce((total, value) => total + value, 0) / values.length;
const visibility = (landmark: Landmark | undefined) =>
  landmark?.visibility ?? 0;
const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);
const round = (value: number, digits = 1) => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

function point(
  landmarks: Landmark[],
  index: number,
  width: number,
  height: number,
): Point {
  return { x: landmarks[index].x * width, y: landmarks[index].y * height };
}

const midpoint = (a: Point, b: Point): Point => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
});
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const lineAngle = (a: Point, b: Point) =>
  Math.abs((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI);
const verticalAngle = (a: Point, b: Point) =>
  Math.abs((Math.atan2(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) * 180) / Math.PI);

function distanceToLine(value: Point, start: Point, end: Point) {
  const numerator = Math.abs(
    (end.y - start.y) * value.x -
      (end.x - start.x) * value.y +
      end.x * start.y -
      end.y * start.x,
  );
  return numerator / Math.max(distance(start, end), 1);
}

const douyinSearch = (query: string) =>
  `https://www.douyin.com/search/${encodeURIComponent(query)}`;

/**
 * 校验关键点质量：是否完整、遮挡程度、是否超出画面。
 * 识别层（VKSession）会把检测结果重排成 MediaPipe 33 点格式后传入这里，
 * 因此本函数与 buildRecommendations / calculateAssessment 都不依赖具体识别引擎。
 */
function validatePose(landmarks: Landmark[], side: "front" | "side") {
  if (!landmarks) {
    throw new Error(
      side === "front"
        ? "正面照没有识别到完整人体，请确认头、手和脚都在画面内。"
        : "侧面照没有识别到完整人体，请自然站立并露出脚踝。",
    );
  }

  const leftConfidence = average(
    requiredSideLeft.map((index) => visibility(landmarks[index])),
  );
  const rightConfidence = average(
    requiredSideRight.map((index) => visibility(landmarks[index])),
  );
  const required =
    side === "front"
      ? requiredFront
      : leftConfidence >= rightConfidence
        ? requiredSideLeft
        : requiredSideRight;
  const confidence = average(required.map((index) => visibility(landmarks[index])));

  if (confidence < 0.58) {
    throw new Error(
      `${side === "front" ? "正面" : "侧面"}照关键部位遮挡较多。请穿贴身运动服，在明亮背景前重新拍摄。`,
    );
  }

  const visibleY = required.map((index) => landmarks[index].y);
  if (Math.min(...visibleY) < -0.02 || Math.max(...visibleY) > 1.02) {
    throw new Error("人物超出照片边缘，请后退半步，让头顶和双脚都留出少量空间。");
  }

  return { landmarks, confidence };
}

export function buildRecommendations(
  profile: AnalysisProfile,
  values: AnalysisValues,
) {
  const candidates: Array<Recommendation & { weight: number }> = [
    {
      id: "scapula",
      priority: 1,
      weight: values.headOffset * 1.2 + values.shoulderTilt,
      area: "上背 · 肩胛",
      title: "先把肩胛控制找回来",
      reason:
        values.headOffset > 10
          ? "侧面视觉显示耳—肩水平偏移较明显，先建立上背耐力，会让推拉动作更稳定。"
          : "肩线存在轻微倾斜趋势，单侧控制训练有助于减少代偿。",
      exercises: ["墙面滑手", "弹力带面拉", "单臂划船停顿"],
      dose: "每周 3 次 · 12 分钟",
      videoUrl: douyinSearch("肩胛稳定 圆肩改善 面拉 科学训练"),
    },
    {
      id: "core",
      priority: 2,
      weight: values.torsoLean * 1.8 + values.hipTilt * 0.8,
      area: "核心 · 骨盆",
      title: "用抗伸展替代无效卷腹",
      reason:
        values.torsoLean > 5
          ? "侧面躯干垂直控制仍有提升空间，核心抗伸展能改善深蹲和推举时的稳定。"
          : "骨盆线略有偏移，建议从对称呼吸和低负荷核心控制开始。",
      exercises: ["90/90 呼吸", "死虫式", "前臂平板支撑"],
      dose: "每周 3 次 · 3 组",
      videoUrl: douyinSearch("核心抗伸展 死虫式 平板支撑 正确动作"),
    },
    {
      id: "lower",
      priority: 3,
      weight: values.kneeDeviation * 2.2 + values.hipTilt,
      area: "臀腿 · 膝稳定",
      title: "补上单腿稳定这块短板",
      reason:
        values.kneeDeviation > 2
          ? "正面视觉中膝部相对髋—踝轴线有偏移趋势，臀中肌与足弓控制值得优先训练。"
          : "下肢轴线整体稳定，可通过单腿训练继续提高力量传递效率。",
      exercises: ["侧向弹力带走", "分腿蹲", "单腿臀桥"],
      dose: "每周 2–3 次 · 每侧 3 组",
      videoUrl: douyinSearch("臀中肌 膝盖稳定 分腿蹲 单腿训练"),
    },
    {
      id: "strength",
      priority: 4,
      weight:
        profile.goal === "strength"
          ? 18
          : profile.goal === "shape"
            ? 12 + Math.max(0, 1.2 - values.shoulderHipRatio) * 20
            : 6,
      area: "全身力量",
      title:
        profile.goal === "strength"
          ? "建立可持续的基础力量"
          : "用复合动作提高训练回报",
      reason:
        profile.goal === "shape"
          ? "你的目标是塑形。稳定推进深蹲、髋铰链、推与拉，比追求局部疲劳更有效。"
          : "以可重复的动作质量积累训练量，再逐步增加负重。",
      exercises: ["高脚杯深蹲", "罗马尼亚硬拉", "俯卧撑或卧推"],
      dose: "每周 2–3 次 · 6–12 次/组",
      videoUrl: douyinSearch("全身力量训练 高脚杯深蹲 罗马尼亚硬拉 新手"),
    },
    {
      id: "conditioning",
      priority: 5,
      weight: profile.goal === "fat-loss" ? 20 : 4,
      area: "心肺 · 体能",
      title: "把心肺放在力量训练之后",
      reason: "用低冲击间歇提高总消耗，同时保留恢复能力和力量训练质量。",
      exercises: ["坡度快走", "单车间歇", "低冲击循环"],
      dose: "每周 2 次 · 20–30 分钟",
      videoUrl: douyinSearch("低冲击有氧 间歇训练 坡度走 减脂"),
    },
    {
      id: "mobility",
      priority: 6,
      weight: profile.goal === "mobility" ? 20 : values.headOffset * 0.5,
      area: "活动度 · 恢复",
      title: "在训练前做动态活动度",
      reason: "短时、动态的胸椎和髋部准备，比长时间静态拉伸更适合作为训练热身。",
      exercises: ["开书式", "世界最佳拉伸", "踝背屈动态练习"],
      dose: "训练前 6–8 分钟",
      videoUrl: douyinSearch("训练前动态热身 胸椎 髋关节 踝关节"),
    },
  ];

  return candidates
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 4)
    .map(({ weight, ...item }, index) => {
      void weight;
      return { ...item, priority: index + 1 };
    });
}

function calculateAssessment(
  profile: AnalysisProfile,
  front: Landmark[],
  side: Landmark[],
  frontDimensions: { width: number; height: number },
  sideDimensions: { width: number; height: number },
  confidence: number,
): AssessmentResult {
  const { width: fw, height: fh } = frontDimensions;
  const { width: sw, height: sh } = sideDimensions;
  const leftShoulder = point(front, 11, fw, fh);
  const rightShoulder = point(front, 12, fw, fh);
  const leftHip = point(front, 23, fw, fh);
  const rightHip = point(front, 24, fw, fh);
  const leftKnee = point(front, 25, fw, fh);
  const rightKnee = point(front, 26, fw, fh);
  const leftAnkle = point(front, 27, fw, fh);
  const rightAnkle = point(front, 28, fw, fh);
  const shoulders = midpoint(leftShoulder, rightShoulder);
  const hips = midpoint(leftHip, rightHip);
  const ankles = midpoint(leftAnkle, rightAnkle);

  const shoulderWidth = distance(leftShoulder, rightShoulder);
  const hipWidth = distance(leftHip, rightHip);
  const torsoLength = distance(shoulders, hips);
  const legLength = average([
    distance(leftHip, leftAnkle),
    distance(rightHip, rightAnkle),
  ]);
  const bodyHeight = Math.max(
    distance(point(front, 0, fw, fh), ankles),
    torsoLength + legLength,
  );
  const shoulderHipRatio = shoulderWidth / Math.max(hipWidth, 1);
  const upperLowerRatio = torsoLength / Math.max(legLength, 1);
  const shoulderAngle = lineAngle(leftShoulder, rightShoulder);
  const hipAngle = lineAngle(leftHip, rightHip);
  const shoulderTilt = Math.min(shoulderAngle, 180 - shoulderAngle);
  const hipTilt = Math.min(hipAngle, 180 - hipAngle);
  const kneeDeviation =
    (average([
      distanceToLine(leftKnee, leftHip, leftAnkle),
      distanceToLine(rightKnee, rightHip, rightAnkle),
    ]) /
      Math.max(bodyHeight, 1)) *
    100;

  const useLeft =
    average(requiredSideLeft.map((index) => visibility(side[index]))) >=
    average(requiredSideRight.map((index) => visibility(side[index])));
  const ear = point(side, useLeft ? 7 : 8, sw, sh);
  const shoulder = point(side, useLeft ? 11 : 12, sw, sh);
  const hip = point(side, useLeft ? 23 : 24, sw, sh);
  const sideTorsoLength = distance(shoulder, hip);
  const headOffset =
    (Math.abs(ear.x - shoulder.x) / Math.max(sideTorsoLength, 1)) * 100;
  const torsoLean = verticalAngle(shoulder, hip);

  const penalty =
    Math.max(0, shoulderTilt - 1.5) * 1.8 +
    Math.max(0, hipTilt - 1.5) * 1.5 +
    Math.max(0, headOffset - 5) * 0.75 +
    Math.max(0, torsoLean - 3) * 1.1 +
    Math.max(0, kneeDeviation - 1.2) * 2.1;
  const score = Math.round(clamp(96 - penalty, 58, 96));
  const values: AnalysisValues = {
    shoulderTilt,
    hipTilt,
    headOffset,
    torsoLean,
    kneeDeviation,
    shoulderHipRatio,
  };
  const recommendations = buildRecommendations(profile, values);

  const summary =
    score >= 88
      ? "整体轴线稳定，下一阶段更适合把重点放在力量进阶与动作一致性。"
      : score >= 76
        ? "整体基础不错，优先处理一到两个控制短板，会明显提升训练动作质量。"
        : "照片显示有几项值得优先训练的稳定性趋势，建议从低负荷控制开始，再逐步增加强度。";

  const metrics: BodyMetric[] = [
    {
      key: "shoulderHipRatio",
      label: "肩髋宽度比",
      value: round(shoulderHipRatio, 2),
      display: `${round(shoulderHipRatio, 2)}×`,
      note: "用于安排上、下肢训练侧重，不代表审美标准。",
    },
    {
      key: "upperLowerRatio",
      label: "躯干 / 腿长",
      value: round(upperLowerRatio, 2),
      display: `${round(upperLowerRatio, 2)}×`,
      note: "帮助选择深蹲、硬拉等动作的起始站距。",
    },
    {
      key: "shoulderTilt",
      label: "肩线倾斜",
      value: round(shoulderTilt),
      display: `${round(shoulderTilt)}°`,
      note:
        shoulderTilt > 3
          ? "存在视觉偏移趋势，建议增加单侧控制。"
          : "视觉上接近水平。",
    },
    {
      key: "hipTilt",
      label: "骨盆线倾斜",
      value: round(hipTilt),
      display: `${round(hipTilt)}°`,
      note:
        hipTilt > 3
          ? "存在视觉偏移趋势，先从低负荷稳定练习开始。"
          : "视觉上接近水平。",
    },
    {
      key: "headOffset",
      label: "耳肩偏移",
      value: round(headOffset),
      display: `${round(headOffset)}%`,
      note:
        headOffset > 10
          ? "上背耐力和肩胛控制可作为优先项。"
          : "侧面头肩位置处于轻微或较低偏移范围。",
    },
    {
      key: "kneeDeviation",
      label: "膝轴线偏移",
      value: round(kneeDeviation),
      display: `${round(kneeDeviation)}%`,
      note:
        kneeDeviation > 2
          ? "建议加入臀中肌和足踝稳定练习。"
          : "静态照片中的下肢轴线较稳定。",
    },
  ];

  return {
    score,
    summary,
    metrics,
    recommendations,
    focusAreas: recommendations.slice(0, 3).map((item) => item.area),
    confidence: Math.round(clamp(confidence * 100, 0, 99)),
    values,
    landmarks: { front, side },
    dimensions: { front: frontDimensions, side: sideDimensions },
    generatedAt: new Date().toISOString(),
  };
}

export { validatePose, calculateAssessment };

export const POSE_CONNECTIONS: Array<[number, number]> = [
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [11, 23],
  [12, 24],
  [23, 24],
  [23, 25],
  [25, 27],
  [27, 29],
  [29, 31],
  [24, 26],
  [26, 28],
  [28, 30],
  [30, 32],
];
