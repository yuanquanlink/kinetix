import { eq } from "drizzle-orm";
import { getDb, ensureDbSchema } from "../../../../db";
import { users } from "../../../../db/schema";
import { encodePassword, validateUsername, validatePassword } from "../../../lib/auth-core";
import { setSessionCookie } from "../../../lib/auth-server";

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ error: "请求格式无效" }, { status: 400 });
  }

  const username = String(body.username ?? "").trim();
  const password = String(body.password ?? "");
  const problem = validateUsername(username) ?? validatePassword(password);
  if (problem) return Response.json({ error: problem }, { status: 400 });

  if (!(await ensureDbSchema())) {
    return Response.json({ error: "登录服务在当前环境不可用" }, { status: 503 });
  }

  try {
    const existing = await getDb()
      .select({ id: users.id })
      .from(users)
      .where(eq(users.username, username))
      .limit(1);
    if (existing.length) {
      return Response.json({ error: "这个用户名已经被注册了。" }, { status: 409 });
    }

    const id = crypto.randomUUID();
    await getDb().insert(users).values({
      id,
      username,
      passwordHash: await encodePassword(password),
      role: "user",
    });
    await setSessionCookie(id);
    return Response.json({ user: { id, username, role: "user" } }, { status: 201 });
  } catch {
    return Response.json({ error: "注册没有完成，请稍后再试。" }, { status: 500 });
  }
}
