import { sql } from "drizzle-orm";
import { index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const assessments = sqliteTable(
  "assessments",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id").notNull(),
    createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
    goal: text("goal").notNull(),
    heightCm: integer("height_cm").notNull(),
    score: integer("score").notNull(),
    shoulderHipRatio: real("shoulder_hip_ratio").notNull(),
    upperLowerRatio: real("upper_lower_ratio").notNull(),
    shoulderTilt: real("shoulder_tilt").notNull(),
    hipTilt: real("hip_tilt").notNull(),
    headOffset: real("head_offset").notNull(),
    summary: text("summary").notNull(),
    metricsJson: text("metrics_json").notNull(),
    recommendationsJson: text("recommendations_json").notNull(),
  },
  (table) => [index("assessment_session_created_idx").on(table.sessionId, table.createdAt)],
);
