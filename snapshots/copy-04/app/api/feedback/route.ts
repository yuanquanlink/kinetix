import { cookies } from "next/headers";
import { getDb } from "../../../db";
import { feedback } from "../../../db/schema";

const SESSION_COOKIE = "kinetix_session";
const allowedKinds = new Set(["feedback", "survey"]);
const allowedFeedbackKinds = new Set(["建议", "投诉", "问题"]);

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

/**
 * Collector for the feedback channel and the usage survey.
 *
 * Feedback is meant to reach the owner's inbox through the `mailto` hand-off in
 * the client; this endpoint keeps a server-side copy when the full-stack
 * deployment (and therefore D1) is available. The static mirror never calls it
 * successfully, and the client falls back to the local record.
 */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const kind = String(body.kind ?? "").trim();
    if (!allowedKinds.has(kind)) throw new Error("invalid kind");

    const message = String(body.message ?? "").trim().slice(0, 4000);
    if (message.length < 2) throw new Error("empty message");

    const category = String(body.category ?? "").trim().slice(0, 80) || "未分类";
    if (kind === "feedback" && !allowedFeedbackKinds.has(category.split(" · ")[0])) {
      throw new Error("invalid category");
    }

    const contact = String(body.contact ?? "").trim().slice(0, 200);
    const payloadJson =
      body.payload === undefined ? null : JSON.stringify(body.payload).slice(0, 12_000);

    const sessionId = await ensureSession();
    const id = crypto.randomUUID();
    await getDb().insert(feedback).values({
      id,
      sessionId,
      kind,
      category,
      message,
      contact: contact || null,
      payloadJson,
    });

    return Response.json({ ok: true, id }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof SyntaxError ? "请求格式无效" : "反馈暂时无法保存";
    return Response.json({ ok: false, error: message }, { status: 400 });
  }
}
