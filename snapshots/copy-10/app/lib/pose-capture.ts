import type { NormalizedLandmark, PoseLandmarker } from "@mediapipe/tasks-vision";
import { POSE_CONNECTIONS } from "./pose-analysis";

/**
 * 相机采集的实时姿态校验：像人脸验证一样逐项检查站姿，
 * 全部通过才提示可以拍摄，从源头提高分析精准度。
 */

export type CaptureStrictness = "strict-front" | "strict-side" | "quick";

export type CaptureCheck = { key: string; label: string; pass: boolean };

export type FrameVerdict = {
  ok: boolean;
  checks: CaptureCheck[];
  tips: string[];
};

let videoLandmarker: PoseLandmarker | null = null;

/** VIDEO 模式需要单独的 landmarker 实例，与照片分析用的 IMAGE 模式互不影响。 */
export async function getVideoLandmarker(
  onProgress?: (message: string) => void,
): Promise<PoseLandmarker | null> {
  if (videoLandmarker) return videoLandmarker;
  try {
    onProgress?.("正在加载本地姿态模型");
    const { FilesetResolver, PoseLandmarker } = await import("@mediapipe/tasks-vision");
    const vision = await FilesetResolver.forVisionTasks("/mediapipe");
    const shared = {
      runningMode: "VIDEO" as const,
      numPoses: 1,
      minPoseDetectionConfidence: 0.5,
      minPosePresenceConfidence: 0.5,
      outputSegmentationMasks: false,
    };
    try {
      videoLandmarker = await PoseLandmarker.createFromOptions(vision, {
        ...shared,
        baseOptions: { modelAssetPath: "/models/pose_landmarker_lite.task", delegate: "GPU" },
      });
    } catch {
      videoLandmarker = await PoseLandmarker.createFromOptions(vision, {
        ...shared,
        baseOptions: { modelAssetPath: "/models/pose_landmarker_lite.task", delegate: "CPU" },
      });
    }
    return videoLandmarker;
  } catch {
    return null;
  }
}

const visibility = (landmark: NormalizedLandmark | undefined) => landmark?.visibility ?? 0;

const KEY_LANDMARKS = [0, 11, 12, 23, 24, 25, 26, 27, 28];

export function evaluateLandmarks(
  landmarks: NormalizedLandmark[] | null,
  strictness: CaptureStrictness,
): FrameVerdict {
  if (!landmarks || !landmarks.length) {
    return {
      ok: false,
      checks: [
        { key: "person", label: "画面里有人", pass: false },
        { key: "frame", label: "头脚完整入镜", pass: false },
      ],
      tips: ["站到镜头前，让整个人出现在画面里。"],
    };
  }

  const personOk = KEY_LANDMARKS.every((index) => visibility(landmarks[index]) >= 0.5);
  const xs = KEY_LANDMARKS.map((index) => landmarks[index].x);
  const ys = KEY_LANDMARKS.map((index) => landmarks[index].y);
  const inFrame =
    Math.min(...xs) > -0.03 &&
    Math.max(...xs) < 1.03 &&
    Math.min(...ys) > -0.03 &&
    Math.max(...ys) < 1.03;

  const leftShoulder = landmarks[11];
  const rightShoulder = landmarks[12];
  const leftHip = landmarks[23];
  const rightHip = landmarks[24];
  const leftWrist = landmarks[15];
  const rightWrist = landmarks[16];
  const hipY = (leftHip.y + rightHip.y) / 2;
  const armsDown =
    Math.min(visibility(leftWrist), visibility(rightWrist)) > 0.3 &&
    leftWrist.y > hipY + 0.02 &&
    rightWrist.y > hipY + 0.02;

  const checks: CaptureCheck[] = [
    { key: "person", label: "识别到人体", pass: personOk },
    { key: "frame", label: "头脚完整入镜", pass: personOk && inFrame },
  ];

  if (strictness !== "quick") {
    const shoulderWidth = Math.hypot(leftShoulder.x - rightShoulder.x, leftShoulder.y - rightShoulder.y);
    const hipWidth = Math.hypot(leftHip.x - rightHip.x, leftHip.y - rightHip.y);
    const levelShoulders = Math.abs(leftShoulder.y - rightShoulder.y) < 0.07;
    const facingFront = shoulderWidth / Math.max(hipWidth, 0.01) > 1.15;
    const sideEnough = shoulderWidth / Math.max(hipWidth, 0.01) < 1.0;

    checks.push(
      { key: "arms", label: "手臂自然下垂", pass: armsDown },
      strictness === "strict-front"
        ? { key: "orientation", label: "身体正对镜头", pass: levelShoulders && facingFront }
        : { key: "orientation", label: "身体转向侧面", pass: sideEnough },
    );
  }

  const tips: string[] = [];
  if (!personOk) tips.push("站到明亮背景前，让头、肩、髋、脚都露出来。");
  else if (!inFrame) tips.push("后退一点，让头顶和脚踝都留出一点空间。");
  if (strictness !== "quick") {
    if (!armsDown) tips.push("手臂自然下垂，稍微离开身体。");
    if (strictness === "strict-front" && !checks[3].pass) tips.push("转正身体，双脚平行，正对镜头。");
    if (strictness === "strict-side" && !checks[3].pass) tips.push("向左或向右转 90°，变成侧面站姿。");
  }

  return { ok: tips.length === 0, checks, tips };
}

export function drawPoseOverlay(
  context: CanvasRenderingContext2D,
  landmarks: NormalizedLandmark[],
  width: number,
  height: number,
) {
  context.clearRect(0, 0, width, height);
  context.strokeStyle = "rgba(201, 255, 56, .8)";
  context.lineWidth = 2;
  context.shadowColor = "rgba(201, 255, 56, .5)";
  context.shadowBlur = 8;
  for (const [start, end] of POSE_CONNECTIONS) {
    const a = landmarks[start];
    const b = landmarks[end];
    if (!a || !b || visibility(a) < 0.35 || visibility(b) < 0.35) continue;
    context.beginPath();
    context.moveTo(a.x * width, a.y * height);
    context.lineTo(b.x * width, b.y * height);
    context.stroke();
  }
  context.shadowBlur = 0;
  for (const landmark of landmarks) {
    if (visibility(landmark) < 0.35) continue;
    context.beginPath();
    context.arc(landmark.x * width, landmark.y * height, 3, 0, Math.PI * 2);
    context.fillStyle = "#c9ff38";
    context.fill();
  }
}

/**
 * 视频打卡的即时评估：录制期间抽样关键点，统计检出率与
 * 站姿稳定度。视频本身不保存，只保留评估结果。
 */
export type VideoProbe = {
  samples: number;
  detected: number;
  jitterSum: number;
  lastCenter: { x: number; y: number } | null;
};

export function createVideoProbe(): VideoProbe {
  return { samples: 0, detected: 0, jitterSum: 0, lastCenter: null };
}

export function probeFrame(probe: VideoProbe, landmarks: NormalizedLandmark[] | null) {
  probe.samples += 1;
  if (!landmarks || !landmarks.length) return;
  probe.detected += 1;
  const center = {
    x: (landmarks[11].x + landmarks[12].x + landmarks[23].x + landmarks[24].x) / 4,
    y: (landmarks[11].y + landmarks[12].y + landmarks[23].y + landmarks[24].y) / 4,
  };
  if (probe.lastCenter) {
    probe.jitterSum += Math.hypot(center.x - probe.lastCenter.x, center.y - probe.lastCenter.y);
  }
  probe.lastCenter = center;
}

export function probeResult(probe: VideoProbe) {
  if (probe.samples === 0) return { score: 0, detail: "没有采到画面" };
  const detectionRate = probe.detected / probe.samples;
  const jitterPerSample = probe.jitterSum / Math.max(probe.detected - 1, 1);
  const stability = Math.min(1, Math.max(0, 1 - jitterPerSample / 0.045));
  const score = Math.round(Math.min(100, detectionRate * 55 + stability * 45));
  return {
    score,
    detail: `检出率 ${Math.round(detectionRate * 100)}% · 站姿稳定度 ${Math.round(stability * 100)}%`,
  };
}
