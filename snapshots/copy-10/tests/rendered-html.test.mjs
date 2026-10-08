import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

test("builds the KINETIX product shell", async () => {
  const [layout, page, app] = await Promise.all([
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/components/KinetixApp.tsx", import.meta.url), "utf8"),
    access(new URL("../dist/server/index.js", import.meta.url)),
  ]);
  assert.match(layout, /lang="zh-CN"/i);
  assert.match(layout, /KINETIX 体序/);
  assert.match(page, /<KinetixApp \/>/);
  assert.match(app, /开始 90 秒评估/);
  assert.match(app, /照片不上云/);
  assert.doesNotMatch(`${layout}${page}${app}`, /codex-preview|react-loading-skeleton|Starter Project/i);
});

test("ships the local pose model and privacy-first copy", async () => {
  const [model, page, analysis] = await Promise.all([
    import("node:fs/promises").then(({ stat }) => stat(new URL("../public/models/pose_landmarker_lite.task", import.meta.url))),
    import("node:fs/promises").then(({ readFile }) => readFile(new URL("../app/components/KinetixApp.tsx", import.meta.url), "utf8")),
    import("node:fs/promises").then(({ readFile }) => readFile(new URL("../app/lib/pose-analysis.ts", import.meta.url), "utf8")),
  ]);
  assert.ok(model.size > 1_000_000);
  assert.match(page, /照片只在你的浏览器中参与计算/);
  assert.match(analysis, /pose_landmarker_lite\.task/);
  assert.match(analysis, /douyin\.com\/search/);
});

test("includes the local-first training loop", async () => {
  const [training, data] = await Promise.all([
    import("node:fs/promises").then(({ readFile }) => readFile(new URL("../app/components/TrainingLab.tsx", import.meta.url), "utf8")),
    import("node:fs/promises").then(({ readFile }) => readFile(new URL("../app/lib/training-data.ts", import.meta.url), "utf8")),
  ]);
  assert.match(training, /今天适合怎么练/);
  assert.match(training, /组间休息/);
  assert.match(training, /kinetix_workouts_v1/);
  assert.match(training, /训练热力图/);
  assert.match(data, /exerciseLibrary/);
  assert.match(data, /只看我的器械|高脚杯深蹲/);
  assert.match(data, /douyin\.com\/search/);
});

test("keeps the full experience available on the stable mirror", async () => {
  const [app, html, entry, config] = await Promise.all([
    readFile(new URL("../app/components/KinetixApp.tsx", import.meta.url), "utf8"),
    readFile(new URL("../netlify/index.html", import.meta.url), "utf8"),
    readFile(new URL("../netlify/main.tsx", import.meta.url), "utf8"),
    readFile(new URL("../netlify.toml", import.meta.url), "utf8"),
    access(new URL("../netlify-dist/index.html", import.meta.url)),
  ]);
  assert.match(app, /kinetix_assessments_v1/);
  assert.match(app, /已安全保存到本机/);
  assert.match(html, /KINETIX 体序/);
  assert.match(entry, /<KinetixApp \/>/);
  assert.match(config, /publish = "netlify-dist"/);
});

test("lays the prescription out as a horizontal, adjustable time plan", async () => {
  const [app, css, schedule, analysis] = await Promise.all([
    readFile(new URL("../app/components/KinetixApp.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
    readFile(new URL("../app/lib/plan-schedule.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/lib/pose-analysis.ts", import.meta.url), "utf8"),
  ]);
  // The axis is horizontal, not a vertical stack of priority cards.
  assert.match(app, /plan-timeline/);
  assert.match(app, /plan-phase-node/);
  assert.match(app, /plan-phase-weeks/);
  assert.match(css, /\.plan-timeline \{ display: flex;/);
  assert.doesNotMatch(app, /recommendation-timeline/);
  assert.doesNotMatch(css, /\.timeline-item/);
  assert.doesNotMatch(css, /\.recommendation-rank/);
  // Purpose, expected length and weekly frequency are the user's choice.
  assert.match(app, /planGoal/);
  assert.match(app, /planDuration/);
  assert.match(app, /planFrequency/);
  assert.match(app, /planDurations\.map/);
  assert.match(app, /planFrequencies\.map/);
  // Frequency has a visible consequence: a week strip, split name and total.
  assert.match(app, /plan-frequency/);
  assert.match(app, /pattern\.weekdays\.includes/);
  assert.match(app, /plan-frequency-total/);
  assert.match(app, /phase\.sessions/);
  assert.match(schedule, /WEEK_PATTERNS/);
  assert.match(schedule, /sessions = weekSpans\[index\] \* options\.frequency/);
  // Changing them re-ranks the priorities and rebuilds the schedule.
  assert.match(app, /buildRecommendations\(\{ \.\.\.profile, goal: planGoal \}, result\.values\)/);
  assert.match(app, /buildPlanSchedule\(recommendations/);
  assert.match(analysis, /export function buildRecommendations/);
  assert.match(analysis, /values: AnalysisValues/);
  // Phases introduce priorities over weeks with a rising load.
  assert.match(schedule, /PHASE_TITLES/);
  assert.match(schedule, /LOAD_TRACK/);
  assert.match(schedule, /训练量/);
  assert.match(schedule, /第 \$\{weekStart\}–\$\{weekEnd\} 周/);
});

test("keeps the training purpose only in the report's plan section", async () => {
  const [app, css] = await Promise.all([
    readFile(new URL("../app/components/KinetixApp.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  ]);
  // The assessment form no longer asks for the goal.
  assert.doesNotMatch(app, /你的主要目标/);
  assert.doesNotMatch(app, /goal-grid/);
  assert.doesNotMatch(css, /\.goal-grid/);
  assert.doesNotMatch(css, /\.choice-grid/);
  // It is chosen inside the plan, and the condition step is renumbered.
  assert.match(app, /plan-control-label">目的/);
  assert.match(app, /01<\/span> 训练条件/);
  assert.match(app, /<span>01<\/span><label htmlFor="height">身高/);
  assert.match(app, /<span>03<\/span><label>可用器械/);
  assert.match(app, /<span>04<\/span><strong>添加照片/);
});

test("adds a written, local-first training check-in log", async () => {
  const training = await readFile(new URL("../app/components/TrainingLab.tsx", import.meta.url), "utf8");
  assert.match(training, /kinetix_checkins_v1/);
  assert.match(training, /function CheckInPanel/);
  assert.match(training, /把练过的那天记下来/);
  assert.match(training, /buildMonthCells/);
  assert.match(training, /checkinStreak/);
  assert.match(training, /readCheckins/);
  // A written record, not a tap toggle.
  assert.match(training, /id="checkin-note"/);
  assert.match(training, /id="checkin-date"/);
  // Only today or a past day may be recorded.
  assert.match(training, /max=\{todayKey\}/);
  assert.match(training, /只能记录今天或过去的日期/);
  // The month grid is display-only.
  assert.match(training, /checkin-legend/);
  assert.doesNotMatch(training, /onToggle/);
  // Finishing a session also writes that day's record.
  assert.match(training, /Finishing a session counts as that day's check-in/);
});

test("keeps the feedback channel behind a collapsed entry", async () => {
  const [feedback, center, route, schema] = await Promise.all([
    readFile(new URL("../app/lib/feedback.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/components/FeedbackCenter.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/api/feedback/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../db/schema.ts", import.meta.url), "utf8"),
  ]);
  assert.match(feedback, /FEEDBACK_EMAIL/);
  assert.match(feedback, /mailto:/);
  assert.match(feedback, /surveyQuestions/);
  // Collapsed by default, opened from the bar or the #feedback link.
  assert.match(center, /className=\{`feedback-toggle/);
  assert.match(center, /aria-expanded=\{open\}/);
  assert.doesNotMatch(center, /feedback-center/);
  assert.match(center, /建议与投诉/);
  assert.match(center, /使用情况问卷/);
  assert.match(center, /kinetix_feedback_v1|FEEDBACK_STORE_KEY/);
  assert.match(center, /kinetix_survey_v1|SURVEY_STORE_KEY/);
  assert.match(route, /allowedKinds/);
  assert.match(schema, /"feedback"/);
});

test("opens with a one-second splash carrying the product slogan", async () => {
  const [app, css] = await Promise.all([
    readFile(new URL("../app/components/KinetixApp.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  ]);
  // Shown once per browser session, skippable, fades out on its own.
  assert.match(app, /SPLASH_KEY/);
  assert.match(app, /function SplashScreen/);
  assert.match(app, /不是给身材打分。/);
  assert.match(app, /是帮训练排优先级。/);
  assert.match(css, /\.splash\.leaving/);
  assert.match(css, /body\.splash-locked/);
});

test("captures photos in the camera with live pose correction", async () => {
  const [capture, analysis, app] = await Promise.all([
    readFile(new URL("../app/lib/pose-capture.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/lib/pose-analysis.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/components/KinetixApp.tsx", import.meta.url), "utf8"),
  ]);
  // Video-mode landmarker is separate from the IMAGE-mode photo analyzer.
  assert.match(analysis, /runningMode: "IMAGE"/);
  assert.match(capture, /runningMode: "VIDEO"/);
  assert.match(capture, /export function evaluateLandmarks/);
  assert.match(capture, /pose_landmarker_lite\.task/);
  const camera = await readFile(new URL("../app/components/CameraCapture.tsx", import.meta.url), "utf8");
  assert.match(camera, /getUserMedia/);
  assert.match(camera, /MediaRecorder/);
  // Assessment upload cards offer camera capture next to the file picker.
  assert.match(app, /相机拍摄/);
  assert.match(app, /onCamera=\{\(\) => setCamera\("front"\)\}/);
});

test("extends check-in with video, photo and option modes", async () => {
  const training = await readFile(new URL("../app/components/TrainingLab.tsx", import.meta.url), "utf8");
  assert.match(training, /CHECKIN_KIND_LABELS/);
  assert.match(training, /text: "文字"/);
  assert.match(training, /photo: "拍照"/);
  assert.match(training, /video: "视频"/);
  assert.match(training, /options: "选项"/);
  // Video check-ins get an on-device completion score; the video itself is dropped.
  assert.match(training, /动作完成度/);
  assert.match(training, /视频本身不会保存或上传/);
  // Photo check-ins keep only a small local thumbnail.
  assert.match(training, /打卡只保存一张约 320px 的缩略图/);
  assert.match(training, /setCamera\("checkin-video"\)/);
});

test("draws the evaluation flow on a time axis", async () => {
  const [flow, app, css] = await Promise.all([
    readFile(new URL("../app/components/FlowTimeline.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/components/KinetixApp.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/globals.css", import.meta.url), "utf8"),
  ]);
  assert.match(flow, /拍摄采集/);
  assert.match(flow, /姿态校验/);
  assert.match(flow, /打卡追踪/);
  assert.match(app, /<FlowTimeline \/>/);
  assert.match(css, /\.flow-timeline \{/);
  assert.match(css, /\.flow-node/);
});

test("ships user and admin accounts with a server-backed dashboard", async () => {
  const [schema, login, overview, account, db, layout] = await Promise.all([
    readFile(new URL("../db/schema.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/auth/login/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/api/admin/overview/route.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/components/AccountPanel.tsx", import.meta.url), "utf8"),
    readFile(new URL("../db/index.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
  ]);
  assert.match(schema, /sqliteTable\("users"/);
  assert.match(schema, /sqliteTable\("auth_sessions"/);
  assert.match(login, /verifyPassword/);
  // Admin-only dashboard aggregates feedback, surveys, reports and accounts.
  assert.match(overview, /requireAdmin/);
  assert.match(overview, /inArray\(feedback\.kind, \["feedback", "survey"\]\)/);
  assert.match(account, /管理员看板/);
  assert.match(account, /修改密码/);
  // Local miniflare D1 starts empty; schema is ensured at runtime.
  assert.match(db, /CREATE TABLE IF NOT EXISTS users/);
  // The web app installs like a mini-program on phones.
  assert.match(layout, /manifest: "\/manifest\.webmanifest"/);
  const app = await readFile(new URL("../app/components/KinetixApp.tsx", import.meta.url), "utf8");
  assert.match(app, /mobile-nav/);
  assert.match(app, /kinetix:open-checkin/);
});
