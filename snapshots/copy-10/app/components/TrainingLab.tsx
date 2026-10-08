"use client";

import { useEffect, useMemo, useState } from "react";
import type { Recommendation } from "../lib/pose-analysis";
import CameraCapture, { type CameraCaptureMode } from "./CameraCapture";
import {
  douyinExerciseSearch,
  exerciseLibrary,
  type Exercise,
} from "../lib/training-data";

type TrainingLabProps = {
  recommendations: Recommendation[];
  equipment: string[];
};

type ReadinessEntry = {
  id: string;
  date: string;
  sleep: number;
  energy: number;
  soreness: number;
  stress: number;
  score: number;
};

type WorkoutEntry = {
  id: string;
  date: string;
  exercises: string[];
  readiness: number | null;
  minutes: number;
};

type CheckinKind = "text" | "photo" | "video" | "options";

/** One record per day: written note, on-device photo/video check-in, or tapped options. */
type CheckinEntry = {
  id: string;
  date: string;
  note: string;
  createdAt: string;
  kind?: CheckinKind;
  /** 小尺寸缩略图 dataURL，只保存在本机。 */
  photo?: string;
  /** 视频打卡的即时评估分与说明。 */
  score?: number;
  scoreDetail?: string;
  tags?: string[];
};

const CHECKIN_KIND_LABELS: Record<CheckinKind, string> = {
  text: "文字",
  photo: "拍照",
  video: "视频",
  options: "选项",
};

const CHECKIN_AREA_OPTIONS = ["上肢", "下肢", "核心", "心肺", "全身"];
const CHECKIN_DURATION_OPTIONS = ["≤20 分钟", "20–40 分钟", "40–60 分钟", "1 小时以上"];
const CHECKIN_EFFORT_OPTIONS = ["轻松", "中等", "很高"];

const READINESS_KEY = "kinetix_readiness_v1";
const WORKOUT_KEY = "kinetix_workouts_v1";
const CHECKIN_KEY = "kinetix_checkins_v1";
const fallbackPlan = [
  { id: "fallback-1", area: "肩胛控制", name: "墙面滑手", dose: "3 组 × 10 次" },
  { id: "fallback-2", area: "核心稳定", name: "死虫式", dose: "每侧 3 组 × 8 次" },
  { id: "fallback-3", area: "下肢力量", name: "高脚杯深蹲", dose: "3 组 × 10 次" },
  { id: "fallback-4", area: "全身整合", name: "俯卧撑", dose: "3 组 × 8–12 次" },
];

function readLocal<T>(key: string): T[] {
  if (typeof window === "undefined") return [];
  try {
    const value = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function writeLocal<T>(key: string, value: T[]) {
  window.localStorage.setItem(key, JSON.stringify(value));
}

function dateKey(value: Date) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}

function localDate(offset = 0) {
  const value = new Date();
  value.setDate(value.getDate() + offset);
  return dateKey(value);
}

function sortByDateDesc<T extends { date: string }>(entries: T[]) {
  return [...entries].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

/**
 * Reads the check-in log and upgrades older shapes (bare `string[]` days, then
 * note-only records) so existing devices keep their history.
 */
function readCheckins(): CheckinEntry[] {
  const raw = readLocal<CheckinEntry | string>(CHECKIN_KEY);
  const entries: CheckinEntry[] = [];
  for (const item of raw) {
    if (typeof item === "string") {
      if (!item) continue;
      entries.push({ id: `legacy-${item}`, date: item, note: "", createdAt: `${item}T12:00:00.000Z` });
      continue;
    }
    if (!item || typeof item.date !== "string" || !item.date) continue;
    const kind = item.kind && item.kind in CHECKIN_KIND_LABELS ? item.kind : "text";
    entries.push({
      id: typeof item.id === "string" && item.id ? item.id : `entry-${item.date}`,
      date: item.date,
      note: typeof item.note === "string" ? item.note : "",
      createdAt: typeof item.createdAt === "string" ? item.createdAt : `${item.date}T12:00:00.000Z`,
      kind,
      photo: kind === "photo" || kind === "video" ? item.photo : undefined,
      score: typeof item.score === "number" ? item.score : undefined,
      scoreDetail: typeof item.scoreDetail === "string" ? item.scoreDetail : undefined,
      tags: Array.isArray(item.tags) ? item.tags.filter((tag) => typeof tag === "string") : undefined,
    });
  }
  return sortByDateDesc(entries);
}

function buildMonthCells(year: number, month: number) {
  const leading = (new Date(year, month, 1).getDay() + 6) % 7;
  const totalDays = new Date(year, month + 1, 0).getDate();
  const cells: Array<{ key: string; day: number; date: string | null }> = [];
  for (let index = 0; index < leading; index += 1) {
    cells.push({ key: `blank-${index}`, day: 0, date: null });
  }
  for (let day = 1; day <= totalDays; day += 1) {
    const date = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    cells.push({ key: date, day, date });
  }
  return cells;
}

function checkinStreak(marked: Set<string>) {
  const cursor = new Date();
  if (!marked.has(dateKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (marked.has(dateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function readinessLabel(score: number) {
  if (score >= 82) return { title: "状态在线，按计划推进", detail: "今天可以保持计划重量；动作稳定时，最后一组增加 1–2 次。", mode: "推进" };
  if (score >= 66) return { title: "保持强度，减少一点总量", detail: "主动作重量不变，每项少做一组，把余力留在 2–3 次。", mode: "维持" };
  return { title: "今天把恢复放在进步前面", detail: "训练量降低约 20%，用活动度和低负荷动作保留节奏。", mode: "恢复" };
}

function ReadinessScale({
  label,
  value,
  low,
  high,
  onChange,
}: {
  label: string;
  value: number;
  low: string;
  high: string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="readiness-scale">
      <div className="readiness-scale-head"><strong>{label}</strong><span>{value}/5</span></div>
      <div className="scale-points" role="group" aria-label={label}>
        {[1, 2, 3, 4, 5].map((point) => (
          <button
            className={point <= value ? "active" : ""}
            type="button"
            key={point}
            onClick={() => onChange(point)}
            aria-label={`${label} ${point} 分`}
          >
            {point}
          </button>
        ))}
      </div>
      <div className="scale-range"><span>{low}</span><span>{high}</span></div>
    </div>
  );
}

function ReadinessPanel({
  entries,
  onSave,
}: {
  entries: ReadinessEntry[];
  onSave: (entry: ReadinessEntry) => void;
}) {
  const [sleep, setSleep] = useState(3);
  const [energy, setEnergy] = useState(3);
  const [soreness, setSoreness] = useState(2);
  const [stress, setStress] = useState(2);
  const [saved, setSaved] = useState(false);
  const score = Math.round(
    ((sleep * 0.32 + energy * 0.3 + (6 - soreness) * 0.23 + (6 - stress) * 0.15) / 5) * 100,
  );
  const prescription = readinessLabel(score);
  const week = Array.from({ length: 7 }, (_, index) => localDate(index - 6));
  const byDate = new Map(entries.map((entry) => [entry.date, entry]));

  const save = () => {
    onSave({
      id: crypto.randomUUID(),
      date: localDate(),
      sleep,
      energy,
      soreness,
      stress,
      score,
    });
    setSaved(true);
  };

  return (
    <div className="training-panel readiness-panel">
      <div className="training-panel-head">
        <div><p className="eyebrow">DAILY SIGNAL</p><h3>今天适合怎么练？</h3></div>
        <span className={`readiness-mode mode-${prescription.mode}`}>{prescription.mode}</span>
      </div>
      <div className="readiness-layout">
        <div className="readiness-inputs">
          <ReadinessScale label="睡眠" value={sleep} low="很差" high="充分" onChange={(value) => { setSleep(value); setSaved(false); }} />
          <ReadinessScale label="精力" value={energy} low="低" high="充足" onChange={(value) => { setEnergy(value); setSaved(false); }} />
          <ReadinessScale label="酸痛" value={soreness} low="无" high="明显" onChange={(value) => { setSoreness(value); setSaved(false); }} />
          <ReadinessScale label="压力" value={stress} low="轻松" high="很高" onChange={(value) => { setStress(value); setSaved(false); }} />
        </div>
        <div className="readiness-output">
          <div className="readiness-score"><strong>{score}</strong><span>/100</span></div>
          <p className="eyebrow">TODAY&apos;S READINESS</p>
          <h4>{prescription.title}</h4>
          <p>{prescription.detail}</p>
          <button className="button button-primary" type="button" onClick={save}>{saved ? "今日状态已记录 ✓" : "记录今日状态"}</button>
        </div>
      </div>
      <div className="readiness-week" aria-label="近七天恢复度">
        {week.map((date) => {
          const entry = byDate.get(date);
          return (
            <div key={date}>
              <i style={{ height: `${entry ? Math.max(entry.score, 18) : 8}%` }} />
              <span>{new Date(`${date}T12:00:00`).toLocaleDateString("zh-CN", { weekday: "short" })}</span>
              <small>{entry?.score ?? "–"}</small>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function WorkoutConsole({
  recommendations,
  readiness,
  onComplete,
}: {
  recommendations: Recommendation[];
  readiness: number | null;
  onComplete: (entry: WorkoutEntry) => void;
}) {
  const plan = useMemo(() => {
    if (!recommendations.length) return fallbackPlan;
    return recommendations.slice(0, 4).map((item) => ({
      id: item.id,
      area: item.area,
      name: item.exercises[0],
      dose: item.dose,
    }));
  }, [recommendations]);
  const [completed, setCompleted] = useState<string[]>([]);
  const [restSeconds, setRestSeconds] = useState(0);
  const [restTotal, setRestTotal] = useState(60);
  const [sessionDone, setSessionDone] = useState(false);

  useEffect(() => {
    if (restSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setRestSeconds((current) => Math.max(0, current - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [restSeconds]);

  useEffect(() => {
    // A new body assessment should begin with a clean session checklist.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCompleted([]);
    setSessionDone(false);
  }, [recommendations]);

  const startRest = (seconds: number) => {
    setRestTotal(seconds);
    setRestSeconds(seconds);
  };
  const minutes = Math.max(25, plan.length * 9);
  const progress = Math.round((completed.length / plan.length) * 100);

  const finish = () => {
    if (!completed.length) return;
    onComplete({
      id: crypto.randomUUID(),
      date: localDate(),
      exercises: plan.filter((item) => completed.includes(item.id)).map((item) => item.name),
      readiness,
      minutes: Math.round((minutes * completed.length) / plan.length),
    });
    setSessionDone(true);
  };

  return (
    <div className="training-panel workout-console">
      <div className="training-panel-head">
        <div><p className="eyebrow">ADAPTIVE SESSION</p><h3>{recommendations.length ? "来自本次身体地图" : "未评估时的基础课表"}</h3></div>
        <div className="session-progress"><span>{completed.length}/{plan.length}</span><i><b style={{ width: `${progress}%` }} /></i></div>
      </div>
      <div className="session-list">
        {plan.map((item, index) => {
          const isDone = completed.includes(item.id);
          return (
            <button
              className={`session-item ${isDone ? "done" : ""}`}
              type="button"
              key={item.id}
              onClick={() => {
                setSessionDone(false);
                setCompleted((current) => isDone ? current.filter((id) => id !== item.id) : [...current, item.id]);
                if (!isDone) startRest(60);
              }}
            >
              <span className="session-check">{isDone ? "✓" : String(index + 1).padStart(2, "0")}</span>
              <span><small>{item.area}</small><strong>{item.name}</strong></span>
              <em>{item.dose}</em>
            </button>
          );
        })}
      </div>
      <div className="rest-console">
        <div className="rest-ring" style={{ "--rest-progress": `${restTotal ? (restSeconds / restTotal) * 360 : 0}deg` } as React.CSSProperties}>
          <strong>{`${String(Math.floor(restSeconds / 60)).padStart(2, "0")}:${String(restSeconds % 60).padStart(2, "0")}`}</strong>
          <small>REST</small>
        </div>
        <div>
          <p>组间休息</p>
          <div className="rest-presets">
            {[45, 60, 90].map((seconds) => <button type="button" key={seconds} onClick={() => startRest(seconds)}>{seconds}s</button>)}
            <button type="button" onClick={() => setRestSeconds(0)}>跳过</button>
          </div>
        </div>
        <button className="button button-primary finish-session" type="button" disabled={!completed.length || sessionDone} onClick={finish}>
          {sessionDone ? "训练已记录 ✓" : "完成本次训练"}
        </button>
      </div>
    </div>
  );
}

function ExerciseCard({ exercise }: { exercise: Exercise }) {
  return (
    <article className="exercise-card">
      <div className="exercise-card-top"><span>{exercise.pattern}</span><small>{exercise.level}</small></div>
      <h4>{exercise.name}</h4>
      <p>{exercise.cue}</p>
      <div className="exercise-muscles">{exercise.muscles.map((muscle) => <span key={muscle}>{muscle}</span>)}</div>
      <div className="exercise-card-bottom">
        <strong>{exercise.prescription}</strong>
        <a href={douyinExerciseSearch(exercise.searchQuery)} target="_blank" rel="noreferrer" aria-label={`在抖音搜索 ${exercise.name}`}>看动作 ↗</a>
      </div>
    </article>
  );
}

function LibraryPanel({ equipment }: { equipment: string[] }) {
  const [search, setSearch] = useState("");
  const [area, setArea] = useState("全部");
  const [onlyAvailable, setOnlyAvailable] = useState(true);
  const areas = ["全部", "上肢", "核心", "下肢", "活动度", "心肺"];
  const visible = exerciseLibrary.filter((exercise) => {
    const matchesSearch = `${exercise.name}${exercise.pattern}${exercise.muscles.join("")}`.toLowerCase().includes(search.trim().toLowerCase());
    const matchesArea = area === "全部" || exercise.area === area;
    const matchesEquipment = !onlyAvailable || exercise.equipment.some((item) => equipment.includes(item) || (equipment.includes("健身房") && item !== "弹力带"));
    return matchesSearch && matchesArea && matchesEquipment;
  });

  return (
    <div className="library-panel" id="library">
      <div className="library-toolbar">
        <label className="exercise-search">
          <span>⌕</span>
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="搜索动作、肌群或模式" aria-label="搜索动作" />
        </label>
        <div className="library-areas">
          {areas.map((item) => <button className={area === item ? "active" : ""} type="button" key={item} onClick={() => setArea(item)}>{item}</button>)}
        </div>
        <button className={`available-toggle ${onlyAvailable ? "active" : ""}`} type="button" onClick={() => setOnlyAvailable((current) => !current)}><i />只看我的器械</button>
      </div>
      <div className="library-count"><span>{String(visible.length).padStart(2, "0")}</span> 个可用动作</div>
      {visible.length ? (
        <div className="exercise-grid">{visible.map((exercise) => <ExerciseCard exercise={exercise} key={exercise.id} />)}</div>
      ) : (
        <div className="library-empty"><strong>当前条件下没有匹配动作</strong><span>关闭“只看我的器械”，或换一个搜索词。</span></div>
      )}
    </div>
  );
}

function ActivityPanel({ workouts }: { workouts: WorkoutEntry[] }) {
  const days = Array.from({ length: 28 }, (_, index) => localDate(index - 27));
  const counts = new Map<string, number>();
  workouts.forEach((entry) => counts.set(entry.date, (counts.get(entry.date) ?? 0) + entry.minutes));
  const totalMinutes = workouts.reduce((total, entry) => total + entry.minutes, 0);
  const trainedDays = new Set(workouts.map((entry) => entry.date)).size;
  let streak = 0;
  for (let offset = 0; offset > -60; offset -= 1) {
    if (counts.has(localDate(offset))) streak += 1;
    else if (offset < 0 || counts.size > 0) break;
  }

  return (
    <div className="activity-panel">
      <div className="activity-stats">
        <div><strong>{workouts.length}</strong><span>完成训练</span></div>
        <div><strong>{totalMinutes}</strong><span>累计分钟</span></div>
        <div><strong>{trainedDays}</strong><span>训练日</span></div>
        <div><strong>{streak}</strong><span>连续天数</span></div>
      </div>
      <div className="activity-map-head"><p className="eyebrow">LOCAL ACTIVITY · 28 DAYS</p><span>仅保存在本设备</span></div>
      <div className="activity-map" aria-label="近二十八天训练热力图">
        {days.map((date) => {
          const minutes = counts.get(date) ?? 0;
          const level = minutes === 0 ? 0 : minutes < 25 ? 1 : minutes < 45 ? 2 : 3;
          return <span className={`level-${level}`} key={date} title={`${date} · ${minutes} 分钟`} />;
        })}
      </div>
      <div className="recent-sessions">
        {workouts.slice(0, 4).map((entry) => (
          <article key={entry.id}>
            <span>{new Date(`${entry.date}T12:00:00`).toLocaleDateString("zh-CN", { month: "2-digit", day: "2-digit" })}</span>
            <p>{entry.exercises.join(" · ")}</p>
            <strong>{entry.minutes} MIN</strong>
          </article>
        ))}
        {!workouts.length && <div className="activity-empty">完成第一节训练后，这里会形成你的训练节奏。</div>}
      </div>
    </div>
  );
}

function CheckInPanel({
  checkins,
  onSave,
  onRemove,
}: {
  checkins: CheckinEntry[];
  onSave: (entry: CheckinEntry) => void;
  onRemove: (id: string) => void;
}) {
  const now = new Date();
  const todayKey = dateKey(now);
  const [view, setView] = useState({ year: now.getFullYear(), month: now.getMonth() });
  const [draftDate, setDraftDate] = useState(todayKey);
  const [draftNote, setDraftNote] = useState("");
  const [mode, setMode] = useState<CheckinKind>("text");
  const [draftPhoto, setDraftPhoto] = useState<string | null>(null);
  const [videoScore, setVideoScore] = useState<{ score: number; detail: string; thumbnail: string } | null>(null);
  const [areas, setAreas] = useState<string[]>([]);
  const [duration, setDuration] = useState("");
  const [effort, setEffort] = useState("");
  const [camera, setCamera] = useState<CameraCaptureMode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const byDate = useMemo(() => new Map(checkins.map((entry) => [entry.date, entry])), [checkins]);
  const markedDates = useMemo(() => new Set(checkins.map((entry) => entry.date)), [checkins]);
  const streak = checkinStreak(markedDates);
  const cells = buildMonthCells(view.year, view.month);
  const monthPrefix = `${view.year}-${String(view.month + 1).padStart(2, "0")}`;
  const monthCount = checkins.filter((entry) => entry.date.startsWith(monthPrefix)).length;
  const existing = byDate.get(draftDate);

  const shift = (delta: number) => {
    setView((current) => {
      const next = new Date(current.year, current.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  };

  const pickDate = (value: string) => {
    setDraftDate(value);
    setError(null);
    setSaved(false);
    // Re-opening a day that already has a record loads its text for editing.
    setDraftNote(value ? (byDate.get(value)?.note ?? "") : "");
  };

  const resetDrafts = () => {
    setDraftPhoto(null);
    setVideoScore(null);
    setAreas([]);
    setDuration("");
    setEffort("");
  };

  const switchMode = (next: CheckinKind) => {
    setMode(next);
    setError(null);
    setSaved(false);
  };

  const composedNote = () => {
    if (mode === "options") {
      const parts = [
        areas.length ? `练了 ${areas.join("、")}` : "",
        duration ? `时长 ${duration}` : "",
        effort ? `强度${effort}` : "",
      ].filter(Boolean);
      return parts.length ? parts.join(" · ") : "";
    }
    return draftNote.trim();
  };

  const submit = () => {
    if (!draftDate || draftDate.length !== 10) {
      setError("请选择要记录的日期。");
      return;
    }
    if (draftDate > todayKey) {
      setError("只能记录今天或过去的日期。");
      return;
    }
    const note = composedNote();
    const base = {
      id: existing?.id ?? crypto.randomUUID(),
      date: draftDate,
      createdAt: new Date().toISOString(),
      kind: mode,
    };

    if (mode === "text") {
      if (note.length < 2) {
        setError("写一句当天做了什么，至少 2 个字。");
        return;
      }
    } else if (mode === "photo") {
      if (!draftPhoto && note.length < 2) {
        setError("先拍一张打卡照片，或写一句今天的训练内容。");
        return;
      }
    } else if (mode === "video") {
      if (!videoScore && note.length < 2) {
        setError("先录制一段打卡视频，或写一句今天的训练内容。");
        return;
      }
    } else if (!areas.length && note.length < 2) {
      setError("至少点选一个训练部位。");
      return;
    }

    setError(null);
    onSave({
      ...base,
      note: note || "（没有写文字）",
      photo: mode === "photo" ? (draftPhoto ?? undefined) : mode === "video" ? videoScore?.thumbnail : undefined,
      score: mode === "video" ? videoScore?.score : undefined,
      scoreDetail: mode === "video" ? videoScore?.detail : undefined,
      tags: mode === "options" ? [...areas, duration, effort].filter(Boolean) : undefined,
    });
    setSaved(true);
    resetDrafts();
  };

  const recent = checkins.slice(0, 4);

  return (
    <div className="checkin-panel">
      <div className="training-panel-head">
        <div><p className="eyebrow">TRAINING CHECK-IN</p><h3>把练过的那天记下来。</h3></div>
        <span className="checkin-streak">{streak} 天连续</span>
      </div>

      <div className="checkin-modes" role="tablist" aria-label="打卡方式">
        {(Object.keys(CHECKIN_KIND_LABELS) as CheckinKind[]).map((kind) => (
          <button
            className={mode === kind ? "active" : ""}
            type="button"
            key={kind}
            role="tab"
            aria-selected={mode === kind}
            onClick={() => switchMode(kind)}
          >
            {CHECKIN_KIND_LABELS[kind]}打卡
          </button>
        ))}
      </div>

      <div className="checkin-layout">
        <div className="checkin-calendar">
          <div className="checkin-toolbar">
            <span>{view.year} 年 {view.month + 1} 月</span>
            <button type="button" onClick={() => shift(-1)} aria-label="上一个月">‹</button>
            <button type="button" onClick={() => shift(1)} aria-label="下一个月">›</button>
          </div>
          <div className="checkin-weekdays" aria-hidden="true">
            {["一", "二", "三", "四", "五", "六", "日"].map((label) => <span key={label}>{label}</span>)}
          </div>
          <div className="checkin-grid" aria-hidden="true">
            {cells.map((cell) => {
              if (!cell.date) return <span className="checkin-blank" key={cell.key} />;
              const classes = ["checkin-day"];
              if (markedDates.has(cell.date)) classes.push("marked");
              if (cell.date === todayKey) classes.push("today");
              if (cell.date > todayKey) classes.push("future");
              return (
                <span className={classes.join(" ")} key={cell.key} title={cell.date}>
                  <b>{cell.day}</b>
                  <i>{markedDates.has(cell.date) ? "✓" : ""}</i>
                </span>
              );
            })}
          </div>
          <p className="checkin-legend">✓ 表示这天已记录。日历只作展示，点它不会有任何改动。</p>
        </div>

        <div className="checkin-entry">
          <p className="eyebrow">NEW RECORD · {CHECKIN_KIND_LABELS[mode]}打卡</p>
          <div className="channel-field">
            <label className="channel-label" htmlFor="checkin-date">日期</label>
            <input
              id="checkin-date"
              type="date"
              max={todayKey}
              value={draftDate}
              onChange={(event) => pickDate(event.target.value)}
            />
            <span className="checkin-hint">只能选今天或过去的日子。</span>
          </div>

          {mode === "text" && (
            <div className="channel-field">
              <label className="channel-label" htmlFor="checkin-note">这天做了什么</label>
              <textarea
                id="checkin-note"
                rows={6}
                maxLength={400}
                value={draftNote}
                placeholder="例如：深蹲 4 组 × 8，臀桥 3 组，坡度走 20 分钟。肩胛有点紧，下次先做滑手。"
                onChange={(event) => { setDraftNote(event.target.value); setSaved(false); }}
              />
              <span className="channel-counter">{draftNote.length} / 400</span>
            </div>
          )}

          {mode === "photo" && (
            <div className="checkin-capture-block">
              {draftPhoto ? (
                <div className="checkin-thumb-row">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={draftPhoto} alt="打卡照片缩略图" />
                  <button type="button" onClick={() => setDraftPhoto(null)}>重拍</button>
                </div>
              ) : (
                <button className="button button-secondary" type="button" onClick={() => setCamera("checkin-photo")}>
                  打开相机拍照 <span>→</span>
                </button>
              )}
              <div className="channel-field">
                <label className="channel-label" htmlFor="checkin-note">补充一句（可选）</label>
                <textarea
                  id="checkin-note"
                  rows={3}
                  maxLength={400}
                  value={draftNote}
                  placeholder="例如：今天只做了热身和拉伸。"
                  onChange={(event) => { setDraftNote(event.target.value); setSaved(false); }}
                />
              </div>
              <p className="checkin-hint">打卡只保存一张约 320px 的缩略图，原图不会存储或上传。</p>
            </div>
          )}

          {mode === "video" && (
            <div className="checkin-capture-block">
              {videoScore ? (
                <div className="checkin-thumb-row">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={videoScore.thumbnail} alt="打卡视频缩略图" />
                  <div className="checkin-video-score">
                    <strong>{videoScore.score}</strong>
                    <span>动作完成度 / 100</span>
                    <small>{videoScore.detail}</small>
                  </div>
                  <button type="button" onClick={() => setVideoScore(null)}>重录</button>
                </div>
              ) : (
                <button className="button button-secondary" type="button" onClick={() => setCamera("checkin-video")}>
                  录制打卡视频（≤ 8 秒）<span>→</span>
                </button>
              )}
              <div className="channel-field">
                <label className="channel-label" htmlFor="checkin-note">补充一句（可选）</label>
                <textarea
                  id="checkin-note"
                  rows={3}
                  maxLength={400}
                  value={draftNote}
                  placeholder="例如：深蹲最后一组有点晃，下次降 5 公斤。"
                  onChange={(event) => { setDraftNote(event.target.value); setSaved(false); }}
                />
              </div>
              <p className="checkin-hint">
                录制时会在本机逐帧检查姿态，停止后立即给出「动作完成度」评估分；视频本身不会保存或上传。
              </p>
            </div>
          )}

          {mode === "options" && (
            <div className="checkin-options">
              <p className="channel-label">练了哪里（可多选）</p>
              <div className="channel-chips">
                {CHECKIN_AREA_OPTIONS.map((item) => (
                  <button
                    className={areas.includes(item) ? "active" : ""}
                    type="button"
                    key={item}
                    aria-pressed={areas.includes(item)}
                    onClick={() => { setAreas((current) => current.includes(item) ? current.filter((value) => value !== item) : [...current, item]); setSaved(false); }}
                  >
                    {item}
                  </button>
                ))}
              </div>
              <p className="channel-label">时长</p>
              <div className="channel-chips">
                {CHECKIN_DURATION_OPTIONS.map((item) => (
                  <button
                    className={duration === item ? "active" : ""}
                    type="button"
                    key={item}
                    aria-pressed={duration === item}
                    onClick={() => { setDuration(current => current === item ? "" : item); setSaved(false); }}
                  >
                    {item}
                  </button>
                ))}
              </div>
              <p className="channel-label">强度</p>
              <div className="channel-chips">
                {CHECKIN_EFFORT_OPTIONS.map((item) => (
                  <button
                    className={effort === item ? "active" : ""}
                    type="button"
                    key={item}
                    aria-pressed={effort === item}
                    onClick={() => { setEffort(current => current === item ? "" : item); setSaved(false); }}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>
          )}

          {existing && !saved && <p className="checkin-warn">这一天已经有记录，保存会替换它。</p>}
          {error && <p className="inline-message error" role="alert">{error}</p>}
          <div className="checkin-entry-actions">
            <button className="button button-primary" type="button" onClick={submit}>
              {saved ? "已保存 ✓" : existing ? "更新这一天" : "保存记录"}
            </button>
          </div>
        </div>

        <div className="checkin-side">
          <div className="checkin-stats">
            <p className="eyebrow">THIS MONTH</p>
            <div><span>本月记录</span><strong>{monthCount}</strong></div>
            <div><span>累计天数</span><strong>{checkins.length}</strong></div>
            <div><span>当前连续</span><strong>{streak}</strong></div>
          </div>
          <div className="checkin-recent">
            <p className="eyebrow">RECENT RECORDS</p>
            {recent.length ? (
              <ul>
                {recent.map((entry) => {
                  const kind = entry.kind && entry.kind in CHECKIN_KIND_LABELS ? entry.kind : "text";
                  return (
                    <li key={entry.id}>
                      <div className="checkin-recent-main">
                        <span>
                          {new Date(`${entry.date}T12:00:00`).toLocaleDateString("zh-CN", { month: "2-digit", day: "2-digit", weekday: "short" })}
                          <em className="checkin-kind-badge">{CHECKIN_KIND_LABELS[kind]}{typeof entry.score === "number" ? ` · ${entry.score} 分` : ""}</em>
                        </span>
                        {entry.photo && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={entry.photo} alt="打卡缩略图" />
                        )}
                        <p>{entry.note || "（没有写文字）"}</p>
                      </div>
                      <div className="checkin-recent-actions">
                        <button type="button" onClick={() => pickDate(entry.date)}>编辑</button>
                        <button type="button" onClick={() => onRemove(entry.id)}>删除</button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="checkin-empty">还没有记录。选一个日期，写下那天练了什么。</p>
            )}
          </div>
        </div>
      </div>
      <p className="checkin-note">记录只保存在这台设备上，不会上传。完成一节训练会自动为当天生成一条记录。</p>

      {camera && (
        <CameraCapture
          mode={camera}
          onClose={() => setCamera(null)}
          onCapture={(result) => {
            if (camera === "checkin-photo") {
              setDraftPhoto(result.thumbnail ?? null);
              setSaved(false);
              setError(null);
            } else {
              if (typeof result.score === "number" && result.thumbnail) {
                setVideoScore({ score: result.score, detail: result.scoreDetail ?? "", thumbnail: result.thumbnail });
                setSaved(false);
                setError(null);
              }
            }
            setCamera(null);
          }}
        />
      )}
    </div>
  );
}

export default function TrainingLab({ recommendations, equipment }: TrainingLabProps) {
  const [tab, setTab] = useState<"today" | "library" | "activity" | "checkin">("today");
  const [readinessEntries, setReadinessEntries] = useState<ReadinessEntry[]>([]);
  const [workouts, setWorkouts] = useState<WorkoutEntry[]>([]);
  const [checkins, setCheckins] = useState<CheckinEntry[]>([]);

  useEffect(() => {
    // Local-first logs are deliberately loaded after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setReadinessEntries(readLocal<ReadinessEntry>(READINESS_KEY));
    setWorkouts(readLocal<WorkoutEntry>(WORKOUT_KEY));
    setCheckins(readCheckins());
    // 手机端底部导航的「打卡」按钮会直接切到打卡 Tab。
    const openCheckin = () => setTab("checkin");
    window.addEventListener("kinetix:open-checkin", openCheckin);
    return () => window.removeEventListener("kinetix:open-checkin", openCheckin);
  }, []);

  const saveReadiness = (entry: ReadinessEntry) => {
    setReadinessEntries((current) => {
      const next = [entry, ...current.filter((item) => item.date !== entry.date)].slice(0, 60);
      writeLocal(READINESS_KEY, next);
      return next;
    });
  };
  const saveCheckin = (entry: CheckinEntry) => {
    setCheckins((current) => {
      const next = sortByDateDesc([...current.filter((item) => item.date !== entry.date), entry]);
      writeLocal(CHECKIN_KEY, next);
      return next;
    });
  };
  const removeCheckin = (id: string) => {
    setCheckins((current) => {
      const next = current.filter((item) => item.id !== id);
      writeLocal(CHECKIN_KEY, next);
      return next;
    });
  };
  const saveWorkout = (entry: WorkoutEntry) => {
    setWorkouts((current) => {
      const next = [entry, ...current].slice(0, 120);
      writeLocal(WORKOUT_KEY, next);
      return next;
    });
    // Finishing a session counts as that day's check-in, but a note the user
    // wrote by hand is never overwritten.
    const summary = [entry.exercises.join("、"), entry.minutes ? `${entry.minutes} 分钟` : ""]
      .filter(Boolean)
      .join(" · ");
    setCheckins((current) => {
      const previous = current.find((item) => item.date === entry.date);
      if (previous?.note) return current;
      const record: CheckinEntry = {
        id: previous?.id ?? crypto.randomUUID(),
        date: entry.date,
        note: summary ? `完成训练：${summary}` : "完成训练",
        createdAt: new Date().toISOString(),
      };
      const next = sortByDateDesc([...current.filter((item) => item.date !== entry.date), record]);
      writeLocal(CHECKIN_KEY, next);
      return next;
    });
  };

  const latestReadiness = readinessEntries.find((entry) => entry.date === localDate())?.score ?? null;

  return (
    <section className="training-lab" id="training">
      <div className="training-lab-heading">
        <div><p className="eyebrow">KINETIX TRAINING LOOP</p><h2>评估只是起点。<br />训练才产生变化。</h2></div>
        <p>状态决定今天练多少，身体地图决定优先练什么。训练记录留在你的设备上，下一次打开仍可继续。</p>
      </div>
      <div className="training-tabs" role="tablist" aria-label="训练台视图">
        <button className={tab === "today" ? "active" : ""} type="button" role="tab" aria-selected={tab === "today"} onClick={() => setTab("today")}><span>01</span>今日训练</button>
        <button className={tab === "checkin" ? "active" : ""} type="button" role="tab" aria-selected={tab === "checkin"} onClick={() => setTab("checkin")}><span>02</span>打卡</button>
        <button className={tab === "library" ? "active" : ""} type="button" role="tab" aria-selected={tab === "library"} onClick={() => setTab("library")}><span>03</span>动作库</button>
        <button className={tab === "activity" ? "active" : ""} type="button" role="tab" aria-selected={tab === "activity"} onClick={() => setTab("activity")}><span>04</span>训练节奏</button>
      </div>
      {tab === "today" && (
        <div className="today-grid">
          <ReadinessPanel entries={readinessEntries} onSave={saveReadiness} />
          <WorkoutConsole recommendations={recommendations} readiness={latestReadiness} onComplete={saveWorkout} />
        </div>
      )}
      {tab === "checkin" && <CheckInPanel checkins={checkins} onSave={saveCheckin} onRemove={removeCheckin} />}
      {tab === "library" && <LibraryPanel equipment={equipment.length ? equipment : ["徒手"]} />}
      {tab === "activity" && <ActivityPanel workouts={workouts} />}
    </section>
  );
}
