"use client";

import { useEffect, useRef, useState } from "react";
import type { NormalizedLandmark, PoseLandmarker } from "@mediapipe/tasks-vision";
import {
  createVideoProbe,
  drawPoseOverlay,
  evaluateLandmarks,
  getVideoLandmarker,
  probeFrame,
  probeResult,
  type CaptureStrictness,
  type FrameVerdict,
  type VideoProbe,
} from "../lib/pose-capture";

export type CameraCaptureMode = "front" | "side" | "checkin-photo" | "checkin-video";

export type CameraCaptureResult = {
  file: File;
  /** 小尺寸缩略图（dataURL），仅保存在本机，用于打卡记录。 */
  thumbnail?: string;
  /** 视频打卡的即时评估分。 */
  score?: number;
  scoreDetail?: string;
  durationMs?: number;
};

const MODE_STRICTNESS: Record<CameraCaptureMode, CaptureStrictness> = {
  front: "strict-front",
  side: "strict-side",
  "checkin-photo": "quick",
  "checkin-video": "quick",
};

const MAX_VIDEO_MS = 8000;

/**
 * 相机采集弹窗：实时骨架叠加 + 逐项姿态检查（类似人脸验证的引导流程）。
 * 照片/视频只在本机处理：照片转成 File 交给调用方；视频仅在录制期间
 * 抽样评估，结束后只回传评估分与一张缩略图，视频本身立即丢弃。
 */
export default function CameraCapture({
  mode,
  onClose,
  onCapture,
}: {
  mode: CameraCaptureMode;
  onClose: () => void;
  onCapture: (result: CameraCaptureResult) => void;
}) {
  const strictness = MODE_STRICTNESS[mode];
  const videoMode = mode === "checkin-video";

  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef(0);
  const landmarkerRef = useRef<PoseLandmarker | null>(null);
  const lastVideoTimeRef = useRef(-1);
  const verdictRef = useRef<FrameVerdict | null>(null);
  const probeRef = useRef<VideoProbe>(createVideoProbe());
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAtRef = useRef(0);
  const sampleClockRef = useRef(0);

  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [statusMessage, setStatusMessage] = useState("正在打开相机…");
  const [verdict, setVerdict] = useState<FrameVerdict | null>(null);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const start = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 720 }, height: { ideal: 1280 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play().catch(() => undefined);

        const landmarker = await getVideoLandmarker();
        if (cancelled) return;
        if (!landmarker) {
          setStatus("error");
          setStatusMessage("本地姿态模型加载失败，请检查网络后重试，或改用相册上传。");
          return;
        }
        landmarkerRef.current = landmarker;
        setStatus("ready");
        setStatusMessage("");
      } catch (reason) {
        if (cancelled) return;
        setStatus("error");
        const name = reason instanceof DOMException ? reason.name : "";
        setStatusMessage(
          name === "NotAllowedError"
            ? "相机权限被拒绝。可以在浏览器地址栏重新允许，或改用相册上传。"
            : name === "NotFoundError"
              ? "没有找到可用相机。可以改用相册上传照片。"
              : "相机打开失败，可以改用相册上传照片。",
        );
      }
    };

    start();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafRef.current);
      if (recorderRef.current?.state === "recording") recorderRef.current.stop();
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (status !== "ready") return;

    const loop = () => {
      const video = videoRef.current;
      const overlay = overlayRef.current;
      const landmarker = landmarkerRef.current;
      if (!video || !overlay || !landmarker) return;

      if (video.readyState >= 2 && video.videoWidth > 0) {
        if (overlay.width !== video.videoWidth) {
          overlay.width = video.videoWidth;
          overlay.height = video.videoHeight;
        }
        if (video.currentTime !== lastVideoTimeRef.current) {
          lastVideoTimeRef.current = video.currentTime;
          let landmarks: NormalizedLandmark[] | null = null;
          try {
            const result = landmarker.detectForVideo(video, performance.now());
            landmarks = result.landmarks[0] ?? null;
          } catch {
            landmarks = null;
          }

          const context = overlay.getContext("2d");
          if (context && landmarks) drawPoseOverlay(context, landmarks, overlay.width, overlay.height);
          else if (context) context.clearRect(0, 0, overlay.width, overlay.height);

          verdictRef.current = evaluateLandmarks(landmarks, strictness);

          // 状态更新限频，避免每个视频帧都触发 React 渲染。
          const now = performance.now();
          if (now - sampleClockRef.current > 180) {
            sampleClockRef.current = now;
            setVerdict(verdictRef.current);
          }

          if (recording) probeFrame(probeRef.current, landmarks);
        }
      }
      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, [status, strictness, recording]);

  const stopRecording = () => {
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  };

  // 录制计时 + 到 8 秒自动停止。
  useEffect(() => {
    if (!recording) return;
    const timer = window.setInterval(() => {
      const elapsedMs = Date.now() - startedAtRef.current;
      setElapsed(elapsedMs);
      if (elapsedMs >= MAX_VIDEO_MS) stopRecording();
    }, 100);
    return () => window.clearInterval(timer);
  }, [recording]);

  const grabThumbnail = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return undefined;
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 320 / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.55);
  };

  const shootPhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || busy) return;
    setBusy(true);
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d")?.drawImage(video, 0, 0);
    canvas.toBlob(
      (blob) => {
        setBusy(false);
        if (!blob) return;
        const stamp = new Date().toISOString().replace(/[:.]/g, "-");
        onCapture({
          file: new File([blob], `kinetix-${mode}-${stamp}.jpg`, { type: "image/jpeg" }),
          thumbnail: grabThumbnail(),
        });
      },
      "image/jpeg",
      0.85,
    );
  };

  const startRecording = () => {
    const stream = streamRef.current;
    if (!stream || recording) return;
    probeRef.current = createVideoProbe();
    chunksRef.current = [];
    const mimeType = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].find((type) =>
      typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(type),
    );
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunksRef.current.push(event.data);
    };
    recorder.onstop = () => {
      setRecording(false);
      const durationMs = Date.now() - startedAtRef.current;
      const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "video/webm" });
      chunksRef.current = [];
      if (!blob.size) return;
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      const { score, detail } = probeResult(probeRef.current);
      onCapture({
        file: new File([blob], `kinetix-video-${stamp}.webm`, { type: blob.type }),
        thumbnail: grabThumbnail(),
        score,
        scoreDetail: detail,
        durationMs,
      });
    };
    recorderRef.current = recorder;
    startedAtRef.current = Date.now();
    setElapsed(0);
    recorder.start(250);
    setRecording(true);
  };

  const checks = verdict?.checks ?? [];
  const tip = verdict && !verdict.ok ? verdict.tips[0] : "";

  return (
    <div className="camera-backdrop" role="presentation" onMouseDown={onClose}>
      <div className="camera-modal" role="dialog" aria-modal="true" aria-label={videoMode ? "视频打卡录制" : "相机拍摄"} onMouseDown={(event) => event.stopPropagation()}>
        <div className="camera-head">
          <div>
            <p className="eyebrow">{videoMode ? "VIDEO CHECK-IN" : "CAMERA CAPTURE"}</p>
            <h3>{videoMode ? "录制打卡视频" : mode === "front" ? "拍摄正面全身照" : mode === "side" ? "拍摄侧面全身照" : "拍摄打卡照片"}</h3>
          </div>
          <button type="button" onClick={onClose} aria-label="关闭相机">×</button>
        </div>

        <div className="camera-stage">
          <video ref={videoRef} playsInline muted autoPlay />
          <canvas ref={overlayRef} className="camera-overlay" aria-hidden="true" />

          {status === "loading" && <div className="camera-cover"><p>{statusMessage}</p></div>}
          {status === "error" && <div className="camera-cover"><p>{statusMessage}</p></div>}
          {status === "ready" && recording && (
            <div className="camera-rec-badge" role="status">
              <i /> REC {String(Math.floor(elapsed / 60000)).padStart(2, "0")}:
              {String(Math.floor((elapsed % 60000) / 1000)).padStart(2, "0")} / 08:00
            </div>
          )}
          {status === "ready" && tip && <div className="camera-tip" role="status">{tip}</div>}
          {status === "ready" && verdict?.ok && <div className="camera-tip ok">状态良好，可以{videoMode ? "开始录制" : "拍摄"}。</div>}
        </div>

        <div className="camera-checks" aria-label="姿态检查清单">
          {checks.map((check) => (
            <span className={check.pass ? "pass" : ""} key={check.key}>
              <i>{check.pass ? "✓" : "○"}</i>
              {check.label}
            </span>
          ))}
          {!checks.length && status === "ready" && <span>等待画面…</span>}
        </div>

        <div className="camera-actions">
          {videoMode ? (
            recording ? (
              <button className="camera-shutter stop" type="button" onClick={stopRecording} aria-label="停止录制">
                <i />停止录制
              </button>
            ) : (
              <button className="camera-shutter" type="button" onClick={startRecording} disabled={status !== "ready"}>
                <i />开始录制（≤ 8 秒）
              </button>
            )
          ) : (
            <button className="camera-shutter" type="button" onClick={shootPhoto} disabled={status !== "ready" || busy} aria-label="拍摄">
              <i />
              {busy ? "正在保存…" : "拍摄"}
            </button>
          )}
          <p className="camera-privacy">
            {videoMode
              ? "视频只在本机即时分析，不会保存或上传；打卡仅记录评估结果与一张缩略图。"
              : "照片只在本机处理。用于评估的照片不会被保存或上传。"}
          </p>
        </div>
      </div>
    </div>
  );
}
