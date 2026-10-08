import { cookies } from "next/headers";
import { desc, eq } from "drizzle-orm";
import { getDb } from "../../../db";
import { assessments } from "../../../db/schema";

const SESSION_COOKIE = "kinetix_session";
const allowedGoals = new Set(["shape", "strength", "mobility", "fat-loss"]);

function numberInRange(value: unknown, min: number, max: number) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    throw new Error("invalid number");
  }
  return parsed;
}

async function existingSession() {
  return (await cookies()).get(SESSION_COOKIE)?.value ?? null;
}

async function ensureSession() {
  const store = await cookies();
  const current = store.get(SESSION_COOKIE)?.value;
  if (current) return current;
  const sessionId = crypto.randomUUID();
  store.set(SESSION_COOKIE, sessionId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  return sessionId;
}

export async function GET() {
  const sessionId = await existingSession();
  if (!sessionId) return Response.json({ assessments: [] });

  try {
    const rows = await getDb()
      .select({
        id: assessments.id,
        createdAt: assessments.createdAt,
        goal: assessments.goal,
        score: assessments.score,
        summary: assessments.summary,
        metricsJson: assessments.metricsJson,
      })
      .from(assessments)
      .where(eq(assessments.sessionId, sessionId))
      .orderBy(desc(assessments.createdAt))
      .limit(20);
    return Response.json({ assessments: rows });
  } catch {
    return Response.json({ error: "记录服务暂时不可用" }, { status: 503 });
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    if (!allowedGoals.has(String(body.goal))) throw new Error("invalid goal");
    if (!Array.isArray(body.metrics) || !Array.isArray(body.recommendations)) {
      throw new Error("invalid report");
    }

    const summary = String(body.summary ?? "").slice(0, 500);
    const metricsJson = JSON.stringify(body.metrics).slice(0, 12_000);
    const recommendationsJson = JSON.stringify(body.recommendations).slice(0, 16_000);
    if (!summary || metricsJson.length < 3 || recommendationsJson.length < 3) {
      throw new Error("incomplete report");
    }

    const sessionId = await ensureSession();
    const id = crypto.randomUUID();
    await getDb().insert(assessments).values({
      id,
      sessionId,
      goal: String(body.goal),
      heightCm: Math.round(numberInRange(body.heightCm, 120, 230)),
      score: Math.round(numberInRange(body.score, 0, 100)),
      shoulderHipRatio: numberInRange(body.shoulderHipRatio, 0, 5),
      upperLowerRatio: numberInRange(body.upperLowerRatio, 0, 5),
      shoulderTilt: numberInRange(body.shoulderTilt, 0, 90),
      hipTilt: numberInRange(body.hipTilt, 0, 90),
      headOffset: numberInRange(body.headOffset, 0, 200),
      summary,
      metricsJson,
      recommendationsJson,
    });
    return Response.json({ id }, { status: 201 });
  } catch (error) {
    const message = error instanceof SyntaxError ? "请求格式无效" : "报告无法保存";
    return Response.json({ error: message }, { status: 400 });
  }
}

export async function DELETE() {
  const sessionId = await existingSession();
  if (!sessionId) return Response.json({ deleted: true });
  try {
    await getDb().delete(assessments).where(eq(assessments.sessionId, sessionId));
    return Response.json({ deleted: true });
  } catch {
    return Response.json({ error: "记录无法删除" }, { status: 503 });
  }
}
