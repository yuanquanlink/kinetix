/**
 * Feedback + survey channel shared configuration.
 *
 * `FEEDBACK_EMAIL` is the single place to change where user feedback lands.
 * The form stores a copy on the device, posts to `/api/feedback` when the
 * full-stack deployment is available, and always offers a mailto hand-off so
 * the message reaches a real inbox even on the static mirror.
 */
export const FEEDBACK_EMAIL = "feedback@kinetix.app";

export const FEEDBACK_STORE_KEY = "kinetix_feedback_v1";
export const SURVEY_STORE_KEY = "kinetix_survey_v1";

export type FeedbackKind = "建议" | "投诉" | "问题";

export const feedbackKinds: FeedbackKind[] = ["建议", "投诉", "问题"];

export const feedbackCategories = ["功能", "训练内容", "使用体验", "其他"] as const;

export type FeedbackDraft = {
  kind: FeedbackKind;
  category: string;
  message: string;
  contact: string;
};

export type SurveyQuestion = {
  id: string;
  title: string;
  hint?: string;
  options: string[];
  multiple?: boolean;
};

/** Built-in usage survey. Answers feed the same channel as written feedback. */
export const surveyQuestions: SurveyQuestion[] = [
  {
    id: "tenure",
    title: "你使用 KINETIX 多久了？",
    options: ["今天第一次", "一周以内", "1–4 周", "一个月以上"],
  },
  {
    id: "purpose",
    title: "你主要用它做什么？",
    hint: "可多选",
    options: ["体态评估", "训练计划", "动作库", "打卡记录", "恢复度参考"],
    multiple: true,
  },
  {
    id: "satisfaction",
    title: "整体满意度",
    options: ["1 分 · 很不满意", "2 分", "3 分 · 一般", "4 分", "5 分 · 很满意"],
  },
  {
    id: "recommend",
    title: "你会推荐给朋友吗？",
    options: ["会", "可能会", "不会"],
  },
  {
    id: "next",
    title: "下一步最想让我们做什么？",
    options: ["更准的体态分析", "更完整的训练计划", "饮食与营养建议", "打卡与激励体系", "小程序体验优化"],
  },
];

export function readRecords<T>(key: string): T[] {
  if (typeof window === "undefined") return [];
  try {
    const value = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

export function writeRecords<T>(key: string, value: T[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private browsing can reject writes; the email hand-off still works.
  }
}

export function buildMailtoLink(draft: FeedbackDraft, submittedAt = new Date()) {
  const subject = `[KINETIX ${draft.kind}] ${draft.category}`;
  const body = [
    `类型：${draft.kind}`,
    `分类：${draft.category}`,
    `内容：${draft.message}`,
    `联系方式：${draft.contact.trim() || "未填写"}`,
    `提交时间：${submittedAt.toLocaleString("zh-CN")}`,
    "",
    "— 来自 KINETIX 体序反馈渠道",
  ].join("\n");
  return `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function buildSurveyMailtoLink(
  answers: Record<string, string>,
  comment: string,
  submittedAt = new Date(),
) {
  const lines = surveyQuestions.map((question) => {
    const answer = answers[question.id];
    return `${question.title}\n  ${answer?.trim() ? answer : "未作答"}`;
  });
  const body = [
    ...lines,
    `其他想说的\n  ${comment.trim() || "无"}`,
    `提交时间：${submittedAt.toLocaleString("zh-CN")}`,
    "",
    "— 来自 KINETIX 体序使用情况问卷",
  ].join("\n");
  return `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent("[KINETIX 问卷] 使用情况调查")}&body=${encodeURIComponent(body)}`;
}

/**
 * Posts a submission to the full-stack collector. The static mirror answers
 * `/api/*` with the SPA shell, so a JSON content type is required before the
 * submission is treated as stored.
 */
export async function postSubmission(payload: Record<string, unknown>): Promise<boolean> {
  try {
    const response = await fetch("/api/feedback", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok) return false;
    if (!response.headers.get("content-type")?.includes("application/json")) return false;
    const data = (await response.json()) as { ok?: boolean };
    return data.ok === true;
  } catch {
    return false;
  }
}
