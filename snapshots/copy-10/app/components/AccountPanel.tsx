"use client";

import { useEffect, useState } from "react";

export type AuthUser = {
  id: string;
  username: string;
  role: string;
  createdAt: string;
};

type AdminOverview = {
  counts: { users: number; assessments: number; feedback: number; surveys: number };
  submissions: Array<{
    id: string;
    createdAt: string;
    kind: string;
    category: string;
    message: string;
    contact: string | null;
  }>;
  accounts: Array<{ username: string; role: string; createdAt: string }>;
  reports: Array<{ createdAt: string; goal: string; score: number; summary: string }>;
};

const GOAL_LABELS: Record<string, string> = {
  shape: "增肌塑形",
  strength: "提升力量",
  mobility: "改善活动",
  "fat-loss": "减脂体能",
};

async function postJson(url: string, body: Record<string, unknown>) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as { error?: string; user?: AuthUser };
  if (!response.ok) throw new Error(data.error ?? "操作没有完成，请稍后再试。");
  return data;
}

/**
 * 登录 / 注册 / 管理员看板的抽屉。静态镜像没有服务端时会明确提示
 * 「登录服务不可用」，本机的训练与打卡记录不受影响。
 */
export default function AccountPanel({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<"login" | "register">("login");
  const [user, setUser] = useState<AuthUser | null>(null);
  const [serverAvailable, setServerAvailable] = useState(true);
  const [loading, setLoading] = useState(true);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordSaved, setPasswordSaved] = useState(false);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me")
      .then(async (response) => {
        if (!response.ok) throw new Error("unavailable");
        return response.json() as Promise<{ user: AuthUser | null }>;
      })
      .then((data) => {
        if (cancelled) return;
        setUser(data.user);
        setServerAvailable(true);
      })
      .catch(() => {
        if (cancelled) return;
        setServerAvailable(false);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const submitAuth = async () => {
    setError(null);
    setBusy(true);
    try {
      const data = await postJson(tab === "login" ? "/api/auth/login" : "/api/auth/register", {
        username: username.trim(),
        password,
      });
      if (data.user) setUser(data.user);
      setPassword("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "操作没有完成。");
    } finally {
      setBusy(false);
    }
  };

  const logout = async () => {
    setBusy(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      setUser(null);
      setOverview(null);
      setUsername("");
      setPassword("");
      setPasswordOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const changePassword = async () => {
    setError(null);
    setPasswordSaved(false);
    setBusy(true);
    try {
      await postJson("/api/auth/password", { currentPassword, newPassword });
      setPasswordSaved(true);
      setCurrentPassword("");
      setNewPassword("");
      setPasswordOpen(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "修改没有完成。");
    } finally {
      setBusy(false);
    }
  };

  const loadOverview = async () => {
    setOverviewLoading(true);
    setOverviewError(null);
    try {
      const response = await fetch("/api/admin/overview");
      const data = (await response.json().catch(() => ({}))) as AdminOverview & { error?: string };
      if (!response.ok) throw new Error(data.error ?? "看板数据暂时不可用。");
      setOverview(data);
    } catch (reason) {
      setOverviewError(reason instanceof Error ? reason.message : "看板数据暂时不可用。");
    } finally {
      setOverviewLoading(false);
    }
  };

  return (
    <div className="drawer-backdrop" role="presentation" onMouseDown={onClose}>
      <aside className="history-drawer account-drawer" aria-label="我的账户" onMouseDown={(event) => event.stopPropagation()}>
        <div className="drawer-head">
          <div><p className="eyebrow">MY ACCOUNT</p><h2>登录与账户</h2></div>
          <button type="button" onClick={onClose} aria-label="关闭账户面板">×</button>
        </div>

        {loading && <p className="history-empty">正在检查登录状态…</p>}

        {!loading && !serverAvailable && (
          <div className="account-offline">
            <strong>当前环境没有登录服务</strong>
            <p>
              静态镜像没有服务端，登录功能不可用。你的体态报告、打卡与反馈记录仍会照常保存在这台设备上。
            </p>
          </div>
        )}

        {!loading && serverAvailable && !user && (
          <div className="account-auth">
            <div className="feedback-tabs" role="tablist" aria-label="登录或注册">
              <button className={tab === "login" ? "active" : ""} type="button" role="tab" aria-selected={tab === "login"} onClick={() => { setTab("login"); setError(null); }}>登录</button>
              <button className={tab === "register" ? "active" : ""} type="button" role="tab" aria-selected={tab === "register"} onClick={() => { setTab("register"); setError(null); }}>注册</button>
            </div>

            <div className="channel-field">
              <label className="channel-label" htmlFor="account-username">用户名</label>
              <input
                id="account-username"
                value={username}
                maxLength={24}
                autoComplete="username"
                placeholder="中文、字母、数字或下划线"
                onChange={(event) => setUsername(event.target.value)}
              />
            </div>
            <div className="channel-field">
              <label className="channel-label" htmlFor="account-password">密码</label>
              <input
                id="account-password"
                type="password"
                value={password}
                maxLength={72}
                autoComplete={tab === "login" ? "current-password" : "new-password"}
                placeholder="至少 6 位"
                onChange={(event) => setPassword(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && username.trim() && password) submitAuth();
                }}
              />
            </div>

            {error && <p className="inline-message error" role="alert">{error}</p>}

            <button className="button button-primary" type="button" disabled={busy || !username.trim() || !password} onClick={submitAuth}>
              {busy ? "请稍候…" : tab === "login" ? "登录" : "创建账户"}
            </button>

            <p className="account-hint">
              演示管理员：admin / Kinetix@2026，登录后可在「修改密码」中更换。注册的账户都是普通用户角色。
            </p>
          </div>
        )}

        {!loading && serverAvailable && user && (
          <div className="account-profile">
            <div className="account-card">
              <span className="account-avatar" aria-hidden="true">{user.username.slice(0, 1).toUpperCase()}</span>
              <div>
                <strong>{user.username}</strong>
                <span className={`account-role ${user.role === "admin" ? "admin" : ""}`}>
                  {user.role === "admin" ? "管理员" : "用户"}
                </span>
              </div>
            </div>

            <div className="account-actions">
              <button type="button" onClick={() => { setPasswordOpen((current) => !current); setPasswordSaved(false); }}>
                {passwordOpen ? "收起修改密码" : "修改密码"}
              </button>
              <button type="button" onClick={logout} disabled={busy}>退出登录</button>
            </div>

            {passwordOpen && (
              <div className="account-password">
                <div className="channel-field">
                  <label className="channel-label" htmlFor="account-current">当前密码</label>
                  <input id="account-current" type="password" value={currentPassword} autoComplete="current-password" onChange={(event) => setCurrentPassword(event.target.value)} />
                </div>
                <div className="channel-field">
                  <label className="channel-label" htmlFor="account-new">新密码</label>
                  <input id="account-new" type="password" value={newPassword} autoComplete="new-password" placeholder="至少 6 位" onChange={(event) => setNewPassword(event.target.value)} />
                </div>
                <button className="button button-primary" type="button" disabled={busy || !currentPassword || !newPassword} onClick={changePassword}>
                  确认修改
                </button>
                {passwordSaved && <p className="inline-message ok" role="status">密码已更新 ✓</p>}
              </div>
            )}

            {error && <p className="inline-message error" role="alert">{error}</p>}

            {user.role === "admin" && (
              <div className="admin-panel">
                <div className="admin-head">
                  <div><p className="eyebrow">ADMIN DASHBOARD</p><h3>管理员看板</h3></div>
                  <button className="button button-secondary" type="button" onClick={loadOverview} disabled={overviewLoading}>
                    {overviewLoading ? "加载中…" : overview ? "刷新数据" : "加载看板"}
                  </button>
                </div>
                <p className="admin-note">汇总服务端收到的数字报告、建议渠道与问卷提交。</p>
                {overviewError && <p className="inline-message error" role="alert">{overviewError}</p>}

                {overview && (
                  <>
                    <div className="admin-stats">
                      <div><strong>{overview.counts.users}</strong><span>账户</span></div>
                      <div><strong>{overview.counts.assessments}</strong><span>数字报告</span></div>
                      <div><strong>{overview.counts.feedback}</strong><span>建议反馈</span></div>
                      <div><strong>{overview.counts.surveys}</strong><span>问卷提交</span></div>
                    </div>

                    <p className="eyebrow">最近的反馈与问卷</p>
                    <div className="admin-list">
                      {overview.submissions.length ? overview.submissions.map((item) => (
                        <article key={item.id}>
                          <div>
                            <span className={`admin-kind ${item.kind}`}>{item.kind === "survey" ? "问卷" : "反馈"}</span>
                            <em>{new Date(item.createdAt).toLocaleDateString("zh-CN")} · {item.category}</em>
                          </div>
                          <p>{item.message.slice(0, 120)}</p>
                          {item.contact && <small>联系方式：{item.contact}</small>}
                        </article>
                      )) : <p className="history-empty">还没有收到反馈或问卷。</p>}
                    </div>

                    <p className="eyebrow">最近注册的账户</p>
                    <div className="admin-accounts">
                      {overview.accounts.map((account) => (
                        <span key={account.username}>
                          {account.username}
                          <em>{account.role === "admin" ? "管理员" : "用户"}</em>
                        </span>
                      ))}
                    </div>

                    {overview.reports.length > 0 && (
                      <>
                        <p className="eyebrow">最近的数字报告</p>
                        <div className="admin-list">
                          {overview.reports.map((report) => (
                            <article key={report.createdAt + report.goal}>
                              <div>
                                <em>{new Date(report.createdAt).toLocaleDateString("zh-CN")} · {GOAL_LABELS[report.goal] ?? report.goal}</em>
                                <strong>{report.score}</strong>
                              </div>
                              <p>{report.summary}</p>
                            </article>
                          ))}
                        </div>
                      </>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
