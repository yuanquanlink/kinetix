"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { NormalizedLandmark } from "@mediapipe/tasks-vision";
import TrainingLab from "./TrainingLab";
import FeedbackCenter from "./FeedbackCenter";
import FlowTimeline from "./FlowTimeline";
import AccountPanel from "./AccountPanel";
import CameraCapture, { type CameraCaptureMode, type CameraCaptureResult } from "./CameraCapture";
import {
  analyzePhotos,
  buildRecommendations,
  POSE_CONNECTIONS,
  type AnalysisProfile,
  type AssessmentResult,
  type Experience,
  type Goal,
} from "../lib/pose-analysis";
import {
  buildPlanSchedule,
  goalDoseNote,
  planDurations,
  planFrequencies,
  planHeadline,
  weekPattern,
  type PlanDuration,
  type PlanFrequency,
} from "../lib/plan-schedule";

const goals: Array<{ value: Goal; label: string; detail: string }> = [
  { value: "shape", label: "增肌塑形", detail: "轮廓与均衡" },
  { value: "strength", label: "提升力量", detail: "动作与负重" },
  { value: "mobility", label: "改善活动", detail: "灵活与舒适" },
  { value: "fat-loss", label: "减脂体能", detail: "力量与心肺" },
];

const experiences: Array<{ value: Experience; label: string }> = [
  { value: "beginner", label: "刚开始" },
  { value: "regular", label: "规律训练" },
  { value: "advanced", label: "进阶训练" },
];

const equipmentOptions = ["徒手", "弹力带", "哑铃", "健身房"];

type HistoryItem = {
  id: string;
  createdAt: string;
  goal: Goal;
  score: number;
  summary: string;
  metricsJson: string;
};

const LOCAL_HISTORY_KEY = "kinetix_assessments_v1";
const SPLASH_KEY = "kinetix_splash_v1";
const SPLASH_SHOW_MS = 1300;
const SPLASH_LEAVE_MS = 420;

/**
 * 入场缓冲页：宣传词 + 背景，约 1 秒后自动淡出，点击可跳过。
 * 每个浏览器会话只显示一次；首次渲染不输出任何内容，避免水合闪烁。
 */
function SplashScreen({ leaving, onSkip }: { leaving: boolean; onSkip: () => void }) {
  return (
    <div className={`splash ${leaving ? "leaving" : ""}`} role="status" aria-label="KINETIX 正在加载" onClick={onSkip}>
      <div className="splash-grid" aria-hidden="true" />
      <div className="splash-scan" aria-hidden="true" />
      <div className="splash-inner">
        <p className="splash-brand">
          KINETIX <em>体序</em>
        </p>
        <div className="splash-slogan">
          <strong>不是给身材打分。</strong>
          <strong>是帮训练排优先级。</strong>
        </div>
        <div className="splash-progress" aria-hidden="true"><i /></div>
        <p className="splash-note">AI BODY INTELLIGENCE · 本地姿态分析 · 照片不上传</p>
      </div>
    </div>
  );
}

function readLocalHistory(): HistoryItem[] {
  if (typeof window === "undefined") return [];
  try {
    const value = JSON.parse(window.localStorage.getItem(LOCAL_HISTORY_KEY) ?? "[]");
    return Array.isArray(value) ? value.slice(0, 20) : [];
  } catch {
    return [];
  }
}

function saveLocalHistory(item: HistoryItem) {
  const next = [item, ...readLocalHistory().filter((entry) => entry.id !== item.id)].slice(0, 20);
  window.localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify(next));
}

function BrandMark() {
  return (
    <a className="brand" href="#top" aria-label="KINETIX 体序首页">
      <span className="brand-mark" aria-hidden="true">
        K
      </span>
      <span>KINETIX</span>
      <span className="brand-cn">体序</span>
    </a>
  );
}

function HeroScan() {
  return (
    <div className="hero-scan" aria-hidden="true">
      <div className="scan-toolbar">
        <span>LIVE BODY MAP</span>
        <span className="signal-dot">READY</span>
      </div>
      <div className="scan-stage">
        <div className="scan-grid" />
        <div className="body-figure">
          <i className="figure-head" />
          <i className="figure-torso" />
          <i className="figure-arm figure-arm-left" />
          <i className="figure-arm figure-arm-right" />
          <i className="figure-leg figure-leg-left" />
          <i className="figure-leg figure-leg-right" />
          <b className="joint joint-shoulder-left" />
          <b className="joint joint-shoulder-right" />
          <b className="joint joint-hip-left" />
          <b className="joint joint-hip-right" />
          <b className="joint joint-knee-left" />
          <b className="joint joint-knee-right" />
        </div>
        <div className="scan-line" />
        <div className="scan-callout callout-one">
          <small>肩髋比例</small>
          <strong>1.24×</strong>
        </div>
        <div className="scan-callout callout-two">
          <small>轴线置信</small>
          <strong>94%</strong>
        </div>
        <div className="scan-callout callout-three">
          <small>优先训练</small>
          <strong>肩胛控制</strong>
        </div>
      </div>
      <div className="scan-footer">
        <span>33 KEYPOINTS</span>
        <span>ON-DEVICE</span>
        <span>≈ 90 SEC</span>
      </div>
    </div>
  );
}

function FileUpload({
  side,
  file,
  onSelect,
  onCamera,
}: {
  side: "front" | "side";
  file: File | null;
  onSelect: (file: File | null) => void;
  onCamera: () => void;
}) {
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const label = side === "front" ? "正面全身照" : "侧面全身照";
  const guide = side === "front" ? "双脚平行 · 手臂自然下垂" : "自然站立 · 镜头与腰同高";
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div
      className={`upload-card ${file ? "has-file" : ""}`}
      onClick={() => inputRef.current?.click()}
      role="presentation"
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(event) => onSelect(event.target.files?.[0] ?? null)}
        aria-label={`选择${label}文件`}
      />
      {preview ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="upload-preview" src={preview} alt={`${label}预览`} />
      ) : (
        <div className="upload-figure" aria-hidden="true">
          <span />
          <i />
          <b />
        </div>
      )}
      <div className="upload-shade" />
      <div className="upload-copy">
        <span className="upload-index">{side === "front" ? "01" : "02"}</span>
        <div>
          <strong>{file ? "已就绪" : label}</strong>
          <small>{file ? file.name : guide}</small>
        </div>
        <span className="upload-action">{file ? "更换" : "+ 添加"}</span>
      </div>
      <button
        className="upload-camera"
        type="button"
        onClick={(event) => {
          // 点击拍摄不应触发外层卡片的文件选择。
          event.preventDefault();
          event.stopPropagation();
          onCamera();
        }}
      >
        <i aria-hidden="true" />相机拍摄
      </button>
    </div>
  );
}

function ScanCanvas({
  file,
  landmarks,
  label,
}: {
  file: File;
  landmarks: NormalizedLandmark[];
  label: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const scale = Math.min(canvas.width / image.naturalWidth, canvas.height / image.naturalHeight);
      const width = image.naturalWidth * scale;
      const height = image.naturalHeight * scale;
      const offsetX = (canvas.width - width) / 2;
      const offsetY = (canvas.height - height) / 2;
      context.fillStyle = "#090b0a";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.save();
      context.globalAlpha = 0.66;
      context.drawImage(image, offsetX, offsetY, width, height);
      context.restore();
      context.strokeStyle = "rgba(201, 255, 56, .78)";
      context.lineWidth = 2;
      context.shadowColor = "rgba(201, 255, 56, .45)";
      context.shadowBlur = 8;
      for (const [start, end] of POSE_CONNECTIONS) {
        const a = landmarks[start];
        const b = landmarks[end];
        if (!a || !b || (a.visibility ?? 1) < 0.35 || (b.visibility ?? 1) < 0.35) continue;
        context.beginPath();
        context.moveTo(offsetX + a.x * width, offsetY + a.y * height);
        context.lineTo(offsetX + b.x * width, offsetY + b.y * height);
        context.stroke();
      }
      context.shadowBlur = 0;
      landmarks.forEach((landmark, index) => {
        if ((landmark.visibility ?? 1) < 0.35 || !POSE_CONNECTIONS.flat().includes(index)) return;
        context.beginPath();
        context.arc(offsetX + landmark.x * width, offsetY + landmark.y * height, 4, 0, Math.PI * 2);
        context.fillStyle = "#c9ff38";
        context.fill();
      });
      URL.revokeObjectURL(url);
    };
    image.onerror = () => URL.revokeObjectURL(url);
    image.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file, landmarks]);

  return (
    <figure className="result-scan">
      <canvas ref={canvasRef} width={520} height={680} aria-label={`${label}关键点分析图`} />
      <figcaption>
        <span>{label}</span>
        <span>33 点识别</span>
      </figcaption>
    </figure>
  );
}

function ProgressPanel({ progress, label }: { progress: number; label: string }) {
  return (
    <div className="analysis-progress" role="status" aria-live="polite">
      <div className="progress-orbit">
        <span>{progress}</span>
        <small>%</small>
      </div>
      <p className="eyebrow">COMPUTER VISION · LOCAL</p>
      <h3>{label}</h3>
      <div className="progress-track">
        <i style={{ width: `${progress}%` }} />
      </div>
      <p>照片只在你的浏览器中参与计算，不会上传到服务器。</p>
    </div>
  );
}

function ResultView({
  result,
  frontFile,
  sideFile,
  profile,
  onReset,
}: {
  result: AssessmentResult;
  frontFile: File;
  sideFile: File;
  profile: AnalysisProfile;
  onReset: () => void;
}) {
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "saved-local" | "error">("idle");
  const [planGoal, setPlanGoal] = useState<Goal>(profile.goal);
  const [planDuration, setPlanDuration] = useState<PlanDuration>(8);
  const [planFrequency, setPlanFrequency] = useState<PlanFrequency>(3);

  // The plan is re-derived from the stored geometry, so changing the goal
  // re-ranks the four priorities without another photo pass.
  const recommendations = useMemo(
    () => buildRecommendations({ ...profile, goal: planGoal }, result.values),
    [profile, planGoal, result.values],
  );

  const phases = useMemo(
    () =>
      buildPlanSchedule(recommendations, {
        duration: planDuration,
        frequency: planFrequency,
        goal: planGoal,
      }),
    [recommendations, planDuration, planFrequency, planGoal],
  );

  const pattern = weekPattern(planFrequency);
  const goalDetail = goals.find((item) => item.value === planGoal)?.detail ?? "";

  const saveResult = async () => {
    setSaveState("saving");
    const metric = (key: string) => result.metrics.find((item) => item.key === key)?.value ?? 0;
    try {
      const response = await fetch("/api/assessments", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          goal: planGoal,
          heightCm: profile.heightCm,
          score: result.score,
          shoulderHipRatio: metric("shoulderHipRatio"),
          upperLowerRatio: metric("upperLowerRatio"),
          shoulderTilt: metric("shoulderTilt"),
          hipTilt: metric("hipTilt"),
          headOffset: metric("headOffset"),
          summary: result.summary,
          metrics: result.metrics,
          recommendations,
        }),
      });
      if (!response.ok) throw new Error("save failed");
      setSaveState("saved");
    } catch {
      try {
        saveLocalHistory({
          id: crypto.randomUUID(),
          createdAt: new Date().toISOString(),
          goal: planGoal,
          score: result.score,
          summary: result.summary,
          metricsJson: JSON.stringify(result.metrics),
        });
        setSaveState("saved-local");
      } catch {
        setSaveState("error");
      }
    }
  };

  const days = [
    { day: "DAY 01", name: "控制", items: recommendations.slice(0, 2) },
    { day: "DAY 02", name: "力量", items: recommendations.slice(1, 3) },
    { day: "DAY 03", name: "整合", items: [recommendations[0], recommendations[3]] },
  ];

  return (
    <section className="results" id="results">
      <div className="section-heading result-heading">
        <div>
          <p className="eyebrow">YOUR BODY MAP · {new Date(result.generatedAt).toLocaleDateString("zh-CN")}</p>
          <h2>看见结构，开始行动。</h2>
        </div>
        <div className="result-actions">
          <button className="button button-secondary" type="button" onClick={saveResult} disabled={saveState === "saving" || saveState === "saved" || saveState === "saved-local"}>
            {saveState === "saving" ? "保存中…" : saveState === "saved" ? "已保存数字报告" : saveState === "saved-local" ? "已安全保存到本机" : "保存报告"}
          </button>
          <button className="text-button" type="button" onClick={onReset}>重新评估 ↗</button>
        </div>
      </div>
      {saveState === "error" && (
        <p className="inline-message error">在线记录暂时不可用，当前分析仍可正常查看。</p>
      )}

      <div className="recommendation-section">
        <div className="minor-heading">
          <span className="section-number">01 / 训练处方</span>
          <h3>把四件事排进时间里。</h3>
        </div>

        <div className="plan-controls">
          <div className="plan-control">
            <span className="plan-control-label">目的</span>
            <div className="plan-chips">
              {goals.map((item) => (
                <button className={planGoal === item.value ? "active" : ""} type="button" key={item.value} aria-pressed={planGoal === item.value} onClick={() => setPlanGoal(item.value)}>
                  {item.label}
                </button>
              ))}
            </div>
          </div>
          <div className="plan-control">
            <span className="plan-control-label">预期时长</span>
            <div className="plan-chips">
              {planDurations.map((value) => (
                <button className={planDuration === value ? "active" : ""} type="button" key={value} aria-pressed={planDuration === value} onClick={() => setPlanDuration(value)}>
                  {value} 周
                </button>
              ))}
            </div>
          </div>
          <div className="plan-control">
            <span className="plan-control-label">每周训练</span>
            <div className="plan-chips">
              {planFrequencies.map((value) => (
                <button className={planFrequency === value ? "active" : ""} type="button" key={value} aria-pressed={planFrequency === value} onClick={() => setPlanFrequency(value)}>
                  {value} 次
                </button>
              ))}
            </div>
          </div>
          <p className="plan-headline">{planHeadline({ duration: planDuration, frequency: planFrequency, goal: planGoal })}</p>
        </div>

        {/* Frequency needs a visible consequence, not just one changed number. */}
        <div className="plan-frequency" key={planFrequency}>
          <div className="plan-week" aria-hidden="true">
            {["一", "二", "三", "四", "五", "六", "日"].map((label, index) => (
              <span className={pattern.weekdays.includes(index) ? "on" : ""} key={label}>{label}</span>
            ))}
          </div>
          <div className="plan-frequency-copy">
            <strong>每周 {planFrequency} 次 · {pattern.split}</strong>
            <span>{pattern.detail}</span>
          </div>
          <p className="plan-frequency-total">
            {planDuration} 周共 <strong>{planDuration * planFrequency}</strong> 次训练
          </p>
        </div>

        <p className="plan-note">{goalDetail} · {goalDoseNote(planGoal)}改变目的会重新排序训练重点，照片分析结果不变。</p>

        <div className="plan-timeline">
          {phases.map((phase) => (
            <article className="plan-phase" key={phase.id}>
              <div className="plan-phase-rail" aria-hidden="true">
                <span className="plan-phase-node">{String(phase.index + 1).padStart(2, "0")}</span>
              </div>
              <div className="plan-phase-card">
                <div className="plan-phase-top">
                  <span className="plan-phase-weeks">{phase.weeks}</span>
                  <span className="plan-phase-load">{phase.sessions} 次 · 量 {phase.load}%</span>
                </div>
                <div className="plan-load-track" aria-hidden="true"><i style={{ width: `${phase.load}%` }} /></div>
                <h4>{phase.title}</h4>
                <p className="plan-phase-intent">{phase.intent}</p>

                <div className="plan-phase-block">
                  <p className="plan-phase-label">本阶段重点</p>
                  {phase.lead.length ? (
                    phase.lead.map((item) => (
                      <div className="plan-focus" key={item.id}>
                        <span className="plan-focus-step">重点 {String(item.priority).padStart(2, "0")}</span>
                        <p className="plan-focus-area">{item.area}</p>
                        <h5>{item.title}</h5>
                        <p className="plan-focus-reason">{item.reason}</p>
                        <div className="exercise-list">
                          {item.exercises.map((exercise) => <span key={exercise}>{exercise}</span>)}
                          <small>{item.dose}</small>
                        </div>
                        <a className="video-link" href={item.videoUrl} target="_blank" rel="noreferrer">
                          去抖音找动作视频 <span>↗</span>
                        </a>
                      </div>
                    ))
                  ) : (
                    <p className="plan-phase-empty">这一阶段继续推进上一阶段的重点，不新增项目。</p>
                  )}
                </div>

                {phase.maintain.length > 0 && (
                  <div className="plan-phase-block">
                    <p className="plan-phase-label">继续保持</p>
                    <div className="plan-maintain-chips">
                      {phase.maintain.map((item) => <span key={item.id}>{item.area}</span>)}
                    </div>
                  </div>
                )}

                <div className="plan-phase-foot">
                  <p className="plan-phase-dose">{phase.dose}</p>
                  <p className="plan-phase-adjust">{phase.adjustment}</p>
                </div>
              </div>
            </article>
          ))}
        </div>
        <p className="plan-swipe-hint">← 左右滑动查看完整周期 →</p>
      </div>

      <div className="result-overview">
        <div className="score-card">
          <p>动作准备度</p>
          <strong>{result.score}</strong>
          <span>/ 100</span>
          <div className="score-line"><i style={{ width: `${result.score}%` }} /></div>
          <small>识别置信度 {result.confidence}%</small>
        </div>
        <div className="result-summary">
          <span className="section-number">02 / 概览</span>
          <h3>{result.summary}</h3>
          <div className="focus-list">
            {result.focusAreas.map((area) => <span key={area}>{area}</span>)}
          </div>
          <p>该结果是静态照片的训练参考，不是医疗诊断。疼痛、麻木或运动受限时，请先咨询医生或物理治疗师。</p>
        </div>
      </div>

      <div className="scan-comparison">
        <ScanCanvas file={frontFile} landmarks={result.landmarks.front} label="FRONT / 正面" />
        <ScanCanvas file={sideFile} landmarks={result.landmarks.side} label="SIDE / 侧面" />
      </div>

      <div className="metric-section">
        <div className="minor-heading">
          <span className="section-number">03 / 比例与轴线</span>
          <p>数值用于选择更适合的动作版本，而不是评判身材。</p>
        </div>
        <div className="metric-grid">
          {result.metrics.map((metric, index) => (
            <article className="metric-card" key={metric.key}>
              <span>0{index + 1}</span>
              <p>{metric.label}</p>
              <strong>{metric.display}</strong>
              <small>{metric.note}</small>
            </article>
          ))}
        </div>
      </div>

      <div className="week-section" id="plan">
        <div className="minor-heading">
          <span className="section-number">04 / 一周起步</span>
          <h3>三次训练，建立你的第一轮反馈。</h3>
        </div>
        <div className="week-grid">
          {days.map((day, index) => (
            <article className="day-card" key={day.day}>
              <div><span>{day.day}</span><strong>{day.name}</strong></div>
              <p>{index === 0 ? "低负荷校准" : index === 1 ? "复合动作推进" : "稳定与心肺收尾"}</p>
              <ol>
                {day.items.filter(Boolean).map((item) => <li key={item.id}>{item.exercises[0]} · {item.exercises[1]}</li>)}
              </ol>
              <small>{index === 1 ? "45–55 MIN" : "30–40 MIN"}</small>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function HistoryDrawer({ onClose }: { onClose: () => void }) {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [localMode, setLocalMode] = useState(false);

  useEffect(() => {
    fetch("/api/assessments")
      .then(async (response) => {
        if (!response.ok) throw new Error("history unavailable");
        return response.json();
      })
      .then((data) => setItems(data.assessments ?? []))
      .catch(() => {
        setItems(readLocalHistory());
        setLocalMode(true);
        setError(false);
      })
      .finally(() => setLoading(false));
  }, []);

  const removeAll = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    if (localMode) {
      window.localStorage.removeItem(LOCAL_HISTORY_KEY);
      setItems([]);
      setConfirmDelete(false);
      return;
    }
    try {
      const response = await fetch("/api/assessments", { method: "DELETE" });
      if (!response.ok) throw new Error("delete failed");
      setItems([]);
      setConfirmDelete(false);
    } catch {
      setError(true);
    }
  };

  return (
    <div className="drawer-backdrop" role="presentation" onMouseDown={onClose}>
      <aside className="history-drawer" aria-label="历史评估" onMouseDown={(event) => event.stopPropagation()}>
        <div className="drawer-head">
          <div><p className="eyebrow">PRIVATE RECORDS</p><h2>评估记录</h2></div>
          <button type="button" onClick={onClose} aria-label="关闭记录">×</button>
        </div>
        <p className="drawer-note">这里只保存数字结果与建议，不保存你上传的照片。{localMode ? " 当前记录保存在这台设备。" : ""}</p>
        {loading && <p className="history-empty">正在读取记录…</p>}
        {!loading && error && <p className="history-empty">记录服务暂时不可用，请稍后再试。</p>}
        {!loading && !error && items.length === 0 && (
          <div className="history-empty"><strong>还没有保存的报告</strong><span>完成评估后可自主选择保存。</span></div>
        )}
        <div className="history-list">
          {items.map((item) => (
            <article key={item.id}>
              <div><span>{new Date(item.createdAt).toLocaleDateString("zh-CN")}</span><strong>{item.score}</strong></div>
              <p>{item.summary}</p>
            </article>
          ))}
        </div>
        {items.length > 0 && (
          <button className={`delete-button ${confirmDelete ? "confirm" : ""}`} type="button" onClick={removeAll}>
            {confirmDelete ? "确认删除全部记录" : "删除全部数字记录"}
          </button>
        )}
      </aside>
    </div>
  );
}

export default function KinetixApp() {
  const [profile, setProfile] = useState<AnalysisProfile>({
    goal: "shape",
    heightCm: 170,
    experience: "beginner",
    equipment: ["徒手"],
  });
  const [frontFile, setFrontFile] = useState<File | null>(null);
  const [sideFile, setSideFile] = useState<File | null>(null);
  const [phase, setPhase] = useState<"idle" | "analyzing" | "result">("idle");
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState("准备分析");
  const [result, setResult] = useState<AssessmentResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [camera, setCamera] = useState<CameraCaptureMode | null>(null);
  const [splashStage, setSplashStage] = useState<"pending" | "show" | "leave" | "done">("pending");

  // 入场缓冲页：本会话第一次进入时展示约 1 秒，之后直接跳过。
  useEffect(() => {
    // sessionStorage 只能在浏览器里读，状态只能在挂载后决定。
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSplashStage(window.sessionStorage.getItem(SPLASH_KEY) === "1" ? "done" : "show");
    if (window.sessionStorage.getItem(SPLASH_KEY) === "1") return;
    const leaveTimer = window.setTimeout(() => setSplashStage("leave"), SPLASH_SHOW_MS);
    const doneTimer = window.setTimeout(() => {
      window.sessionStorage.setItem(SPLASH_KEY, "1");
      setSplashStage("done");
    }, SPLASH_SHOW_MS + SPLASH_LEAVE_MS);
    return () => {
      window.clearTimeout(leaveTimer);
      window.clearTimeout(doneTimer);
    };
  }, []);

  useEffect(() => {
    document.body.classList.toggle("splash-locked", splashStage === "show" || splashStage === "leave");
    return () => document.body.classList.remove("splash-locked");
  }, [splashStage]);

  const skipSplash = () => {
    if (splashStage === "done") return;
    window.sessionStorage.setItem(SPLASH_KEY, "1");
    setSplashStage("done");
  };

  const chooseFile = (kind: "front" | "side", file: File | null) => {
    setError(null);
    if (file && file.size > 15 * 1024 * 1024) {
      setError("单张照片请控制在 15MB 以内。");
      return;
    }
    if (kind === "front") setFrontFile(file);
    else setSideFile(file);
  };

  const handleCameraCapture = (side: "front" | "side", capture: CameraCaptureResult) => {
    if (side === "front") setFrontFile(capture.file);
    else setSideFile(capture.file);
    setError(null);
  };

  const toggleEquipment = (value: string) => {
    setProfile((current) => ({
      ...current,
      equipment: current.equipment.includes(value)
        ? current.equipment.filter((item) => item !== value)
        : [...current.equipment, value],
    }));
  };

  const startAnalysis = async () => {
    if (!frontFile || !sideFile) {
      setError("请先添加一张正面全身照和一张侧面全身照。");
      return;
    }
    setError(null);
    setPhase("analyzing");
    setProgress(2);
    setProgressLabel("正在准备本地分析");
    try {
      const nextResult = await analyzePhotos(frontFile, sideFile, profile, (value, label) => {
        setProgress(value);
        setProgressLabel(label);
      });
      setResult(nextResult);
      setPhase("result");
      window.setTimeout(() => document.querySelector("#results")?.scrollIntoView({ behavior: "smooth" }), 100);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "分析没有完成，请更换照片再试一次。");
      setPhase("idle");
    }
  };

  const reset = () => {
    setResult(null);
    setPhase("idle");
    setError(null);
    document.querySelector("#assessment")?.scrollIntoView({ behavior: "smooth" });
  };

  const openCheckinTab = () => {
    document.querySelector("#training")?.scrollIntoView({ behavior: "smooth" });
    window.dispatchEvent(new Event("kinetix:open-checkin"));
  };

  return (
    <main id="top">
      {splashStage !== "pending" && splashStage !== "done" && (
        <SplashScreen leaving={splashStage === "leave"} onSkip={skipSplash} />
      )}

      <header className="site-header">
        <BrandMark />
        <nav aria-label="主导航">
          <a href="#how">原理</a>
          <a href="#assessment">开始评估</a>
          <a href="#training">训练台</a>
          <a href="#feedback">反馈</a>
          <button type="button" onClick={() => setHistoryOpen(true)}>记录</button>
          <button type="button" onClick={() => setAccountOpen(true)}>登录 / 我的</button>
        </nav>
        <div className="privacy-chip"><span /> 照片不上云</div>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">AI BODY INTELLIGENCE · BETA</p>
          <h1>把镜子里的感觉，<br /><em>变成下一组动作。</em></h1>
          <p className="hero-intro">两张全身照，识别 33 个身体关键点。看懂比例与轴线，把训练时间用在最值得改变的地方。</p>
          <div className="hero-actions">
            <a className="button button-primary" href="#assessment">开始 90 秒评估 <span>↘</span></a>
            <span>无需注册 · 免费测试</span>
          </div>
          <div className="hero-proof">
            <div><strong>33</strong><span>人体关键点</span></div>
            <div><strong>2</strong><span>张全身照片</span></div>
            <div><strong>0</strong><span>张照片上传</span></div>
          </div>
        </div>
        <HeroScan />
      </section>

      <section className="how" id="how">
        <div className="section-heading">
          <div><p className="eyebrow">HOW IT WORKS</p><h2>不是给身材打分。<br />是帮训练排优先级。</h2></div>
          <p>浏览器内运行姿态识别，结合你的目标和器械条件，生成可执行建议。比例用于调整动作，不定义“好身材”。</p>
        </div>
        <div className="how-grid">
          <article><span>01</span><h3>拍两张</h3><p>正面与侧面全身照，贴身衣物、自然站立、镜头与腰同高。</p></article>
          <article><span>02</span><h3>看结构</h3><p>定位肩、髋、膝、踝等 33 个关键点，计算比例与静态轴线趋势。</p></article>
          <article><span>03</span><h3>去训练</h3><p>得到四项优先建议、一周起步计划，以及对应的抖音动作搜索入口。</p></article>
        </div>

        <div className="flow-heading">
          <span className="section-number">流程 × 时间轴</span>
          <h3>从拍摄到打卡，每一步都有用时预期。</h3>
        </div>
        <FlowTimeline />
      </section>

      <section className="assessment" id="assessment">
        <div className="assessment-head">
          <div><p className="eyebrow">START ASSESSMENT</p><h2>建立你的训练坐标。</h2></div>
          <p><span>01</span> 训练条件 <i /> <span>02</span> 照片 <i /> <span>03</span> 报告</p>
        </div>

        <div className="assessment-grid">
          <div className="profile-panel">
            <div className="field-row">
              <div className="field-group compact">
                <div className="field-label"><span>01</span><label htmlFor="height">身高</label></div>
                <div className="number-field"><input id="height" type="number" min="120" max="230" value={profile.heightCm} onChange={(event) => setProfile({ ...profile, heightCm: Number(event.target.value) })} /><span>CM</span></div>
              </div>
              <div className="field-group compact">
                <div className="field-label"><span>02</span><label>训练经验</label></div>
                <div className="choice-row">
                  {experiences.map((experience) => (
                    <button className={profile.experience === experience.value ? "selected" : ""} type="button" key={experience.value} onClick={() => setProfile({ ...profile, experience: experience.value })}>{experience.label}</button>
                  ))}
                </div>
              </div>
            </div>
            <div className="field-group">
              <div className="field-label"><span>03</span><label>可用器械</label></div>
              <div className="equipment-row">
                {equipmentOptions.map((item) => (
                  <button className={profile.equipment.includes(item) ? "selected" : ""} type="button" key={item} onClick={() => toggleEquipment(item)}><i />{item}</button>
                ))}
              </div>
            </div>
            <p className="profile-note">训练目的在报告里的「训练处方」中选择，改目的会重新排序训练重点，不需要重新拍照。</p>
          </div>

          <div className="photo-panel">
            <div className="photo-panel-head"><div><span>04</span><strong>添加照片</strong></div><small>JPG / PNG / WebP · 每张 ≤ 15MB</small></div>
            <div className="upload-grid">
              <FileUpload side="front" file={frontFile} onSelect={(file) => chooseFile("front", file)} onCamera={() => setCamera("front")} />
              <FileUpload side="side" file={sideFile} onSelect={(file) => chooseFile("side", file)} onCamera={() => setCamera("side")} />
            </div>
            <div className="photo-tips"><span>穿贴身运动服</span><span>保持自然站立</span><span>头脚完整入镜</span><span>也可以直接用相机拍摄</span></div>
          </div>
        </div>

        {error && <p className="inline-message error" role="alert">{error}</p>}
        {phase === "analyzing" ? (
          <ProgressPanel progress={progress} label={progressLabel} />
        ) : (
          <div className="analyze-bar">
            <div><span className="lock-icon">✓</span><p><strong>隐私设计</strong>照片在本机分析，关闭页面即释放；仅在你主动保存时记录数字报告。</p></div>
            <button className="button button-primary analyze-button" type="button" onClick={startAnalysis}>生成我的身体地图 <span>→</span></button>
          </div>
        )}
      </section>

      {phase === "result" && result && frontFile && sideFile && (
        <ResultView result={result} frontFile={frontFile} sideFile={sideFile} profile={profile} onReset={reset} />
      )}

      <TrainingLab recommendations={result?.recommendations ?? []} equipment={profile.equipment} />

      <FeedbackCenter />

      <footer>
        <BrandMark />
        <p>KINETIX 体序提供训练参考，不替代医学诊断。</p>
        <span>BUILD 2026.09 · SHANGHAI</span>
      </footer>

      <nav className="mobile-nav" aria-label="手机端底部导航">
        <a href="#assessment"><span aria-hidden="true">◎</span>评估</a>
        <a href="#training"><span aria-hidden="true">▮▮</span>训练</a>
        <button type="button" onClick={openCheckinTab}><span aria-hidden="true">✓</span>打卡</button>
        <button type="button" onClick={() => setAccountOpen(true)}><span aria-hidden="true">◉</span>我的</button>
      </nav>

      {historyOpen && <HistoryDrawer onClose={() => setHistoryOpen(false)} />}
      {accountOpen && <AccountPanel onClose={() => setAccountOpen(false)} />}
      {camera && (
        <CameraCapture
          mode={camera}
          onClose={() => setCamera(null)}
          onCapture={(capture) => handleCameraCapture(camera === "front" ? "front" : "side", capture)}
        />
      )}
    </main>
  );
}
