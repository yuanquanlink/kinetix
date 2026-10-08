"use client";

import { useEffect, useMemo, useState } from "react";
import {
  FEEDBACK_EMAIL,
  FEEDBACK_STORE_KEY,
  SURVEY_STORE_KEY,
  buildMailtoLink,
  buildSurveyMailtoLink,
  feedbackCategories,
  feedbackKinds,
  postSubmission,
  readRecords,
  surveyQuestions,
  writeRecords,
  type FeedbackDraft,
  type SurveyQuestion,
} from "../lib/feedback";

type StoredFeedback = {
  id: string;
  createdAt: string;
  kind: string;
  category: string;
  message: string;
  contact: string;
  savedOnline: boolean;
};

type StoredSurvey = {
  id: string;
  createdAt: string;
  answers: Record<string, string>;
  comment: string;
  savedOnline: boolean;
};

const splitAnswers = (value: string | undefined) => (value ? value.split(" | ") : []);

function FeedbackForm() {
  const [draft, setDraft] = useState<FeedbackDraft>({
    kind: "建议",
    category: "功能",
    message: "",
    contact: "",
  });
  const [status, setStatus] = useState<"idle" | "sending" | "done">("idle");
  const [savedOnline, setSavedOnline] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [sentLink, setSentLink] = useState("");
  const [history, setHistory] = useState<StoredFeedback[]>([]);

  useEffect(() => {
    // Local copies are read after hydration so the markup stays server-safe.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHistory(readRecords<StoredFeedback>(FEEDBACK_STORE_KEY));
  }, []);

  const previewLink = useMemo(
    () => buildMailtoLink({ ...draft, message: draft.message.trim() || "（请填写具体内容）" }),
    [draft],
  );

  const submit = async () => {
    const message = draft.message.trim();
    if (message.length < 4) {
      setError("请至少写 4 个字，方便我们理解问题。");
      return;
    }
    setError(null);
    setCopied(false);
    setStatus("sending");

    const savedOnlineNow = await postSubmission({
      kind: "feedback",
      category: `${draft.kind} · ${draft.category}`,
      message,
      contact: draft.contact.trim(),
    });

    const record: StoredFeedback = {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      kind: draft.kind,
      category: draft.category,
      message,
      contact: draft.contact.trim(),
      savedOnline: savedOnlineNow,
    };
    const next = [record, ...readRecords<StoredFeedback>(FEEDBACK_STORE_KEY)].slice(0, 30);
    writeRecords(FEEDBACK_STORE_KEY, next);
    setHistory(next);
    setSavedOnline(savedOnlineNow);

    const link = buildMailtoLink({ ...draft, message, contact: draft.contact.trim() });
    setSentLink(link);
    // An explicit mail hand-off is what actually reaches the inbox on the
    // static mirror, where there is no server-side collector.
    if (typeof window !== "undefined") window.location.href = link;
    setStatus("done");
  };

  const copyMessage = async () => {
    const text = `[KINETIX ${draft.kind}] ${draft.category}\n${draft.message.trim()}\n联系方式：${draft.contact.trim() || "未填写"}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <article className="channel-card" id="suggestion">
      <header className="channel-card-head">
        <div><p className="eyebrow">SUGGESTION CHANNEL</p><h3>建议与投诉</h3></div>
        <span className="channel-badge">直达邮箱</span>
      </header>
      <p className="channel-intro">
        功能问题、使用体验、内容错误都可以直接反馈。提交后会先在本机留存，再通过邮件送达 {FEEDBACK_EMAIL}。
      </p>

      <div className="channel-field">
        <span className="channel-label">类型</span>
        <div className="channel-chips">
          {feedbackKinds.map((kind) => (
            <button
              className={draft.kind === kind ? "active" : ""}
              type="button"
              key={kind}
              aria-pressed={draft.kind === kind}
              onClick={() => { setDraft((current) => ({ ...current, kind })); setStatus("idle"); }}
            >
              {kind}
            </button>
          ))}
        </div>
      </div>

      <div className="channel-field">
        <span className="channel-label">分类</span>
        <div className="channel-chips">
          {feedbackCategories.map((category) => (
            <button
              className={draft.category === category ? "active" : ""}
              type="button"
              key={category}
              aria-pressed={draft.category === category}
              onClick={() => { setDraft((current) => ({ ...current, category })); setStatus("idle"); }}
            >
              {category}
            </button>
          ))}
        </div>
      </div>

      <div className="channel-field">
        <label className="channel-label" htmlFor="feedback-message">具体内容</label>
        <textarea
          id="feedback-message"
          rows={5}
          maxLength={600}
          value={draft.message}
          placeholder="例如：动作库希望能按“只有哑铃”筛选，现在选项有点多。"
          onChange={(event) => { setDraft((current) => ({ ...current, message: event.target.value })); setStatus("idle"); }}
        />
        <span className="channel-counter">{draft.message.length} / 600</span>
      </div>

      <div className="channel-field">
        <label className="channel-label" htmlFor="feedback-contact">联系方式（可选）</label>
        <input
          id="feedback-contact"
          maxLength={80}
          value={draft.contact}
          placeholder="邮箱或微信号，方便我们回访"
          onChange={(event) => setDraft((current) => ({ ...current, contact: event.target.value }))}
        />
      </div>

      {error && <p className="inline-message error" role="alert">{error}</p>}

      <div className="channel-actions">
        <button className="button button-primary" type="button" onClick={submit} disabled={status === "sending"}>
          {status === "sending" ? "正在提交…" : status === "done" ? "再次提交" : "提交反馈"}
        </button>
        <a className="channel-link" href={previewLink}>直接用邮件发送 ↗</a>
      </div>

      {status === "done" && (
        <div className="channel-result" role="status">
          <strong>反馈已记录</strong>
          <p>
            {savedOnline ? "已同步到服务器。" : "当前部署没有可用的服务端，已保存在这台设备。"}
            我们同时尝试打开你的邮件客户端；如果它没有自动打开，请用下面的按钮手动发送。
          </p>
          <div className="channel-result-actions">
            <a className="channel-link" href={sentLink || previewLink}>发送邮件 ↗</a>
            <button type="button" onClick={copyMessage}>{copied ? "已复制 ✓" : "复制内容"}</button>
          </div>
        </div>
      )}

      {history.length > 0 && (
        <div className="channel-history">
          <p className="eyebrow">本机提交记录</p>
          <ul>
            {history.slice(0, 3).map((item) => (
              <li key={item.id}>
                <span>{new Date(item.createdAt).toLocaleDateString("zh-CN")}</span>
                <strong>{item.kind} · {item.category}</strong>
                <em>{item.savedOnline ? "已同步" : "本机"}</em>
              </li>
            ))}
          </ul>
        </div>
      )}
    </article>
  );
}

function SurveyForm() {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [comment, setComment] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "done">("idle");
  const [savedOnline, setSavedOnline] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const answeredCount = surveyQuestions.filter((question) => answers[question.id]?.trim()).length;

  const pick = (question: SurveyQuestion, option: string) => {
    setAnswers((current) => {
      if (!question.multiple) {
        return { ...current, [question.id]: current[question.id] === option ? "" : option };
      }
      const selected = splitAnswers(current[question.id]);
      const next = selected.includes(option)
        ? selected.filter((item) => item !== option)
        : [...selected, option];
      return { ...current, [question.id]: next.join(" | ") };
    });
    setStatus("idle");
  };

  const isPicked = (question: SurveyQuestion, option: string) =>
    splitAnswers(answers[question.id]).includes(option);

  const summary = useMemo(
    () => surveyQuestions.map((question) => `${question.title} → ${answers[question.id]?.trim() || "未作答"}`).join("\n"),
    [answers],
  );

  const mailtoLink = useMemo(
    () => buildSurveyMailtoLink(answers, comment),
    [answers, comment],
  );

  const submit = async () => {
    if (answeredCount === 0) {
      setError("请至少回答一个问题。");
      return;
    }
    setError(null);
    setStatus("sending");
    const savedOnlineNow = await postSubmission({
      kind: "survey",
      category: "使用情况问卷",
      message: comment.trim() ? `${summary}\n补充：${comment.trim()}` : summary,
      payload: { answers, comment: comment.trim() },
    });
    const record: StoredSurvey = {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      answers,
      comment: comment.trim(),
      savedOnline: savedOnlineNow,
    };
    const next = [record, ...readRecords<StoredSurvey>(SURVEY_STORE_KEY)].slice(0, 20);
    writeRecords(SURVEY_STORE_KEY, next);
    setSavedOnline(savedOnlineNow);
    setStatus("done");
  };

  return (
    <article className="channel-card" id="survey">
      <header className="channel-card-head">
        <div><p className="eyebrow">USAGE SURVEY</p><h3>使用情况问卷</h3></div>
        <span className="channel-badge">{surveyQuestions.length} 题 · 约 1 分钟</span>
      </header>
      <p className="channel-intro">
        这份问卷帮我们判断下一步先做什么。答案会写入你的设备，并在服务端可用时同步，不影响你继续训练。
      </p>

      <div className="survey-progress">
        <i><b style={{ width: `${(answeredCount / surveyQuestions.length) * 100}%` }} /></i>
        <span>{answeredCount} / {surveyQuestions.length} 已答</span>
      </div>

      <div className="survey-questions">
        {surveyQuestions.map((question, index) => (
          <div className="survey-question" role="group" aria-label={question.title} key={question.id}>
            <p className="survey-question-title">
              <span>{String(index + 1).padStart(2, "0")}</span>
              {question.title}
              {question.hint && <em>{question.hint}</em>}
            </p>
            <div className="survey-options">
              {question.options.map((option) => (
                <button
                  className={isPicked(question, option) ? "active" : ""}
                  type="button"
                  key={option}
                  aria-pressed={isPicked(question, option)}
                  onClick={() => pick(question, option)}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>
        ))}

        <div className="channel-field">
          <label className="channel-label" htmlFor="survey-comment">还有什么想告诉我们的？（可选）</label>
          <textarea
            id="survey-comment"
            rows={4}
            maxLength={600}
            value={comment}
            placeholder="使用中最不满意的一点，或者你最想要的功能。"
            onChange={(event) => { setComment(event.target.value); setStatus("idle"); }}
          />
          <span className="channel-counter">{comment.length} / 600</span>
        </div>
      </div>

      {error && <p className="inline-message error" role="alert">{error}</p>}

      <div className="channel-actions">
        <button className="button button-primary" type="button" onClick={submit} disabled={status === "sending"}>
          {status === "sending" ? "正在提交…" : status === "done" ? "再提交一次" : "提交问卷"}
        </button>
        <a className="channel-link" href={mailtoLink}>用邮件发送答案 ↗</a>
      </div>

      {status === "done" && (
        <div className="channel-result" role="status">
          <strong>问卷已收到，谢谢</strong>
          <p>
            {savedOnline ? "答案已同步到服务器。" : "当前部署没有可用的服务端，答案已保存在这台设备。"}
            你的回答会直接影响下一步的取舍。
          </p>
        </div>
      )}
    </article>
  );
}

export default function FeedbackCenter() {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"feedback" | "survey">("feedback");

  // The header link points at #feedback; opening the entry on that hash keeps
  // the compact bar useful without a second click.
  useEffect(() => {
    const sync = () => {
      if (window.location.hash === "#feedback") setOpen(true);
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  return (
    <section className="feedback-entry" id="feedback">
      <button
        className={`feedback-toggle ${open ? "open" : ""}`}
        type="button"
        aria-expanded={open}
        aria-controls="feedback-panel"
        onClick={() => setOpen((current) => !current)}
      >
        <span className="feedback-toggle-mark" aria-hidden="true">{open ? "－" : "＋"}</span>
        <span className="feedback-toggle-copy">
          <strong>建议与投诉</strong>
          <small>功能问题、体验吐槽、内容错误，或者花 1 分钟填一份使用问卷</small>
        </span>
        <span className="feedback-toggle-mail">{FEEDBACK_EMAIL}</span>
        <span className="feedback-toggle-chevron" aria-hidden="true">⌄</span>
      </button>

      {open && (
        <div className="feedback-panel" id="feedback-panel">
          <div className="feedback-tabs" role="tablist" aria-label="反馈方式">
            <button
              className={tab === "feedback" ? "active" : ""}
              type="button"
              role="tab"
              aria-selected={tab === "feedback"}
              onClick={() => setTab("feedback")}
            >
              写反馈
            </button>
            <button
              className={tab === "survey" ? "active" : ""}
              type="button"
              role="tab"
              aria-selected={tab === "survey"}
              onClick={() => setTab("survey")}
            >
              填问卷
            </button>
          </div>
          {tab === "feedback" ? <FeedbackForm /> : <SurveyForm />}
        </div>
      )}
    </section>
  );
}
