import { eq } from "drizzle-orm";
import { getDb, ensureDbSchema } from "../../../../db";
import { users } from "../../../../db/schema";
import { encodePassword, validatePassword, verifyPassword } from "../../../lib/auth-core";
import { currentSessionUser } from "../../../lib/auth-server";

export async function POST(request: Request) {
  const user = await currentSessionUser();
  if (!user) return Response.json({ error: "请先登录。" }, { status: 401 });

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ error: "请求格式无效" }, { status: 400 });
  }

  const currentPassword = String(body.currentPassword ?? "");
  const newPassword = String(body.newPassword ?? "");
  const problem = validatePassword(newPassword);
  if (problem) return Response.json({ error: problem }, { status: 400 });

  try {
    await ensureDbSchema();
    const rows = await getDb().select().from(users).where(eq(users.id, user.id)).limit(1);
    const account = rows[0];
    if (!account || !(await verifyPassword(currentPassword, account.passwordHash))) {
      return Response.json({ error: "当前密码不对。" }, { status: 401 });
    }
    await getDb()
      .update(users)
      .set({ passwordHash: await encodePassword(newPassword) })
      .where(eq(users.id, user.id));
    return Response.json({ ok: true });
  } catch {
    return Response.json({ error: "修改没有完成，请稍后再试。" }, { status: 500 });
  }
}
