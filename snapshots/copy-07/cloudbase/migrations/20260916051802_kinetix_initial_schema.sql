CREATE TABLE IF NOT EXISTS public.users (
  id TEXT PRIMARY KEY,
  username TEXT UNIQUE,
  nickname TEXT,
  password_hash TEXT,
  role TEXT NOT NULL DEFAULT 'user',
  training_goal TEXT,
  avatar_url TEXT,
  wechat_openid_hash TEXT UNIQUE,
  consent_version TEXT NOT NULL,
  consent_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT,
  disabled_at TEXT,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS public.sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  last_seen_at TEXT NOT NULL,
  user_agent TEXT,
  ip_hash TEXT
);

CREATE TABLE IF NOT EXISTS public.training_plans (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  goal TEXT NOT NULL,
  cycle_weeks INTEGER NOT NULL,
  weekly_frequency INTEGER NOT NULL,
  schedule_json TEXT NOT NULL,
  source_report_id TEXT,
  client_record_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(user_id, client_record_id)
);

CREATE TABLE IF NOT EXISTS public.checkins (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  plan_id TEXT REFERENCES public.training_plans(id) ON DELETE SET NULL,
  checkin_date TEXT NOT NULL,
  text TEXT NOT NULL DEFAULT '',
  completion INTEGER NOT NULL,
  stability INTEGER NOT NULL,
  perceived_exertion INTEGER NOT NULL,
  discomfort INTEGER NOT NULL DEFAULT 0,
  media_type TEXT NOT NULL DEFAULT 'text',
  media_url TEXT,
  analysis_json TEXT,
  sync_status TEXT NOT NULL DEFAULT 'synced',
  client_record_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(user_id, client_record_id)
);

CREATE TABLE IF NOT EXISTS public.questionnaires (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  answers_json TEXT NOT NULL,
  comment TEXT NOT NULL DEFAULT '',
  client_record_id TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(user_id, client_record_id)
);

CREATE TABLE IF NOT EXISTS public.feedback (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  category TEXT NOT NULL,
  content TEXT NOT NULL,
  contact TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  admin_reply TEXT NOT NULL DEFAULT '',
  email_status TEXT NOT NULL DEFAULT 'not_configured',
  client_record_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(user_id, client_record_id)
);

CREATE TABLE IF NOT EXISTS public.consent_records (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  consent_type TEXT NOT NULL,
  consent_version TEXT NOT NULL,
  granted INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.pending_assessments (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  consent_version TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id TEXT PRIMARY KEY,
  admin_user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  result TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.assessment_records (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  model_version TEXT NOT NULL,
  capture_quality TEXT NOT NULL,
  body_type TEXT NOT NULL,
  confidence INTEGER NOT NULL,
  report_json TEXT NOT NULL,
  original_images_retained INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.keypoints (
  assessment_id TEXT NOT NULL REFERENCES public.assessment_records(id) ON DELETE CASCADE,
  view_name TEXT NOT NULL,
  landmark_index INTEGER NOT NULL,
  x DOUBLE PRECISION NOT NULL,
  y DOUBLE PRECISION NOT NULL,
  z DOUBLE PRECISION NOT NULL,
  visibility DOUBLE PRECISION NOT NULL,
  PRIMARY KEY (assessment_id, view_name, landmark_index)
);

CREATE TABLE IF NOT EXISTS public.ratio_data (
  assessment_id TEXT NOT NULL REFERENCES public.assessment_records(id) ON DELETE CASCADE,
  metric_key TEXT NOT NULL,
  value DOUBLE PRECISION NOT NULL,
  confidence INTEGER NOT NULL,
  formula_version TEXT NOT NULL,
  PRIMARY KEY (assessment_id, metric_key)
);

CREATE TABLE IF NOT EXISTS public.posture_findings (
  assessment_id TEXT NOT NULL REFERENCES public.assessment_records(id) ON DELETE CASCADE,
  finding_key TEXT NOT NULL,
  severity TEXT NOT NULL,
  value DOUBLE PRECISION,
  confidence INTEGER NOT NULL,
  PRIMARY KEY (assessment_id, finding_key)
);

CREATE TABLE IF NOT EXISTS public.reports (
  assessment_id TEXT PRIMARY KEY REFERENCES public.assessment_records(id) ON DELETE CASCADE,
  strengths_json TEXT NOT NULL,
  priorities_json TEXT NOT NULL,
  summary TEXT NOT NULL,
  generated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_token ON public.sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON public.sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_plans_user ON public.training_plans(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_checkins_user ON public.checkins(user_id, checkin_date DESC);
CREATE INDEX IF NOT EXISTS idx_feedback_status ON public.feedback(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_assessments_user ON public.assessment_records(user_id, created_at DESC);

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO cloudbase_postgres_pgdb_1ui51yrj, service_role;
