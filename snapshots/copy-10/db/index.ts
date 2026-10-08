import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "./schema";
import { hashPassword } from "../app/lib/auth-core";

export function getDb() {
  if (!env.DB) {
    throw new Error(
      "Cloudflare D1 binding `DB` is unavailable. Set the `d1` field in .openai/hosting.json to `DB` or let your control plane inject the real binding values before using the database."
    );
  }

  return drizzle(env.DB, { schema });
}

/**
 * 本地 miniflare D1 是空库，不会自动执行 drizzle 迁移；这里用
 * `CREATE TABLE IF NOT EXISTS` 兜底建表，生产 D1 已有同名表时是无害空操作。
 * 首次调用还会在没有管理员时创建默认管理员 admin（密码见 DEFAULT_ADMIN_PASSWORD）。
 */
let schemaReady: Promise<boolean> | null = null;

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    id text PRIMARY KEY NOT NULL,
    username text NOT NULL UNIQUE,
    password_hash text NOT NULL,
    role text DEFAULT 'user' NOT NULL,
    created_at text DEFAULT CURRENT_TIMESTAMP NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS auth_sessions (
    token text PRIMARY KEY NOT NULL,
    user_id text NOT NULL,
    created_at text DEFAULT CURRENT_TIMESTAMP NOT NULL,
    expires_at text NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS assessments (
    id text PRIMARY KEY NOT NULL,
    session_id text NOT NULL,
    created_at text DEFAULT CURRENT_TIMESTAMP NOT NULL,
    goal text NOT NULL,
    height_cm integer NOT NULL,
    score integer NOT NULL,
    shoulder_hip_ratio real NOT NULL,
    upper_lower_ratio real NOT NULL,
    shoulder_tilt real NOT NULL,
    hip_tilt real NOT NULL,
    head_offset real NOT NULL,
    summary text NOT NULL,
    metrics_json text NOT NULL,
    recommendations_json text NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS assessment_session_created_idx ON assessments (session_id, created_at)`,
  `CREATE TABLE IF NOT EXISTS feedback (
    id text PRIMARY KEY NOT NULL,
    session_id text NOT NULL,
    created_at text DEFAULT CURRENT_TIMESTAMP NOT NULL,
    kind text NOT NULL,
    category text NOT NULL,
    message text NOT NULL,
    contact text,
    payload_json text
  )`,
  `CREATE INDEX IF NOT EXISTS feedback_kind_created_idx ON feedback (kind, created_at)`,
];

export const DEFAULT_ADMIN_USERNAME = "admin";
export const DEFAULT_ADMIN_PASSWORD = "Kinetix@2026";

async function ensureSchema(): Promise<boolean> {
  const db = env.DB;
  if (!db) return false;
  try {
    await db.batch(SCHEMA_STATEMENTS.map((statement) => db.prepare(statement)));

    const admin = await db
      .prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1")
      .first<{ id: string }>();
    if (!admin) {
      const { salt, hash } = await hashPassword(DEFAULT_ADMIN_PASSWORD);
      await db
        .prepare(
          "INSERT OR IGNORE INTO users (id, username, password_hash, role) VALUES (?1, ?2, ?3, 'admin')",
        )
        .bind(crypto.randomUUID(), DEFAULT_ADMIN_USERNAME, `${salt}$${hash}`)
        .run();
    }
    return true;
  } catch {
    return false;
  }
}

/** 需要数据库的业务路由在读写前 await 一次；失败返回 false，调用方走 503。 */
export function ensureDbSchema() {
  if (!schemaReady) {
    schemaReady = ensureSchema();
  }
  return schemaReady;
}
