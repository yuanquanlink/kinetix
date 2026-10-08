import { eq } from "drizzle-orm";
import { getDb, ensureDbSchema } from "../../../../db";
import { users } from "../../../../db/schema";
import { verifyPassword } from "../../../lib/auth-core";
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
  if (!username || !password) {
    return Response.json({ error: "请输入用户名和密码。" }, { status: 400 });
  }

  if (!(await ensureDbSchema())) {
    return Response.json({ error: "登录服务在当前环境不可用" }, { status: 503 });
  }

  try {
    const rows = await getDb()
      .select()
      .from(users)
      .where(eq(users.username, username))
      .limit(1);
    const account = rows[0];
    if (!account || !(await verifyPassword(password, account.passwordHash))) {
      return Response.json({ error: "用户名或密码不对。" }, { status: 401 });
    }

    await setSessionCookie(account.id);
    return Response.json({
      user: { id: account.id, username: account.username, role: account.role },
    });
  } catch {
    return Response.json({ error: "登录没有完成，请稍后再试。" }, { status: 500 });
  }
}
