import { desc, eq, inArray, sql } from "drizzle-orm";
import { getDb, ensureDbSchema } from "../../../../db";
import { assessments, feedback, users } from "../../../../db/schema";
import { requireAdmin } from "../../../lib/auth-server";

/** 管理员看板：账号、数字报告、建议渠道与问卷的总量和最近记录。 */
export async function GET() {
  const admin = await requireAdmin();
  if (!admin) {
    return Response.json({ error: "需要管理员账号。" }, { status: 403 });
  }

  try {
    await ensureDbSchema();
    const db = getDb();

    const [userRows, assessmentRows, feedbackRows, surveyRows] = await Promise.all([
      db.select({ value: sql<number>`count(*)` }).from(users),
      db.select({ value: sql<number>`count(*)` }).from(assessments),
      db.select({ value: sql<number>`count(*)` }).from(feedback).where(eq(feedback.kind, "feedback")),
      db.select({ value: sql<number>`count(*)` }).from(feedback).where(eq(feedback.kind, "survey")),
    ]);

    const [submissions, accounts, reports] = await Promise.all([
      db
        .select({
          id: feedback.id,
          createdAt: feedback.createdAt,
          kind: feedback.kind,
          category: feedback.category,
          message: feedback.message,
          contact: feedback.contact,
        })
        .from(feedback)
        .where(inArray(feedback.kind, ["feedback", "survey"]))
        .orderBy(desc(feedback.createdAt))
        .limit(12),
      db
        .select({
          username: users.username,
          role: users.role,
          createdAt: users.createdAt,
        })
        .from(users)
        .orderBy(desc(users.createdAt))
        .limit(8),
      db
        .select({
          createdAt: assessments.createdAt,
          goal: assessments.goal,
          score: assessments.score,
          summary: assessments.summary,
        })
        .from(assessments)
        .orderBy(desc(assessments.createdAt))
        .limit(6),
    ]);

    return Response.json({
      counts: {
        users: Number(userRows[0]?.value ?? 0),
        assessments: Number(assessmentRows[0]?.value ?? 0),
        feedback: Number(feedbackRows[0]?.value ?? 0),
        surveys: Number(surveyRows[0]?.value ?? 0),
      },
      submissions,
      accounts,
      reports,
    });
  } catch {
    return Response.json({ error: "看板数据暂时不可用" }, { status: 503 });
  }
}
