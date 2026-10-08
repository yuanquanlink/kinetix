import { cookies } from "next/headers";
import { and, eq, gt } from "drizzle-orm";
import { getDb, ensureDbSchema } from "../../db";
import { users, authSessions } from "../../db/schema";

export const AUTH_COOKIE = "kinetix_auth";
const SESSION_DAYS = 30;

export type SessionUser = {
  id: string;
  username: string;
  role: string;
  createdAt: string;
};

export async function setSessionCookie(userId: string) {
  const token = crypto.randomUUID() + crypto.randomUUID();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await ensureDbSchema();
  await getDb().insert(authSessions).values({ token, userId, expiresAt: expiresAt.toISOString() });
  const store = await cookies();
  store.set(AUTH_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSession() {
  const store = await cookies();
  const token = store.get(AUTH_COOKIE)?.value;
  if (token) {
    try {
      await ensureDbSchema();
      await getDb().delete(authSessions).where(eq(authSessions.token, token));
    } catch {
      // 数据库不可用时也要把 cookie 清掉。
    }
  }
  store.delete(AUTH_COOKIE);
}

/** 返回当前登录用户；数据库不可用或未登录返回 null（available 区分这两种情况）。 */
export async function currentSessionUser(): Promise<SessionUser | null> {
  const token = (await cookies()).get(AUTH_COOKIE)?.value;
  if (!token) return null;
  try {
    await ensureDbSchema();
    const rows = await getDb()
      .select({
        id: users.id,
        username: users.username,
        role: users.role,
        createdAt: users.createdAt,
      })
      .from(authSessions)
      .innerJoin(users, eq(users.id, authSessions.userId))
      .where(and(eq(authSessions.token, token), gt(authSessions.expiresAt, new Date().toISOString())))
      .limit(1);
    return rows[0] ?? null;
  } catch {
    return null;
  }
}

export async function requireAdmin() {
  const user = await currentSessionUser();
  if (!user || user.role !== "admin") return null;
  return user;
}
