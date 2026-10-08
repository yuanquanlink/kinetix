from __future__ import annotations

import json
import os
import re
import shutil
import sqlite3
import time
import uuid
from collections.abc import Iterator, Mapping
from pathlib import Path
from typing import Any

import httpx


ROOT = Path(__file__).resolve().parents[1]
DATABASE_PATH = Path(os.getenv("KINETIX_DATABASE_PATH", ROOT / "data" / "kinetix.db"))
UPLOAD_DIR = Path(os.getenv("KINETIX_UPLOAD_DIR", ROOT / "data" / "pending"))

USER_MIGRATIONS = {
    "username": "TEXT",
    "nickname": "TEXT",
    "password_hash": "TEXT",
    "role": "TEXT NOT NULL DEFAULT 'user'",
    "training_goal": "TEXT",
    "avatar_url": "TEXT",
    "consent_at": "TEXT",
    "updated_at": "TEXT",
    "disabled_at": "TEXT",
}


class CloudRow(Mapping[str, Any]):
    """兼容 sqlite3.Row：既能 row['id']，也能 row[0]。"""

    def __init__(self, payload: Mapping[str, Any]):
        self._data = dict(payload)
        self._values = list(self._data.values())

    def __getitem__(self, key: str | int) -> Any:
        return self._values[key] if isinstance(key, int) else self._data[key]

    def __iter__(self) -> Iterator[str]:
        return iter(self._data)

    def __len__(self) -> int:
        return len(self._data)


class CloudCursor:
    def __init__(self, rows: list[dict[str, Any]]):
        self._rows = [CloudRow(row) for row in rows]
        self.rowcount = len(self._rows)

    def fetchone(self) -> CloudRow | None:
        return self._rows[0] if self._rows else None

    def fetchall(self) -> list[CloudRow]:
        return self._rows

    def __iter__(self) -> Iterator[CloudRow]:
        return iter(self._rows)


def _postgres_sql(sql: str) -> str:
    index = 0

    def replace(_: re.Match[str]) -> str:
        nonlocal index
        index += 1
        return f"${index}"

    return re.sub(r"\?", replace, sql)


class CloudBaseConnection:
    """通过 CloudBase PostgreSQL 管理 HTTP API 执行参数化 SQL。"""

    def __init__(self) -> None:
        env_id = os.environ["CLOUDBASE_ENV_ID"]
        self.url = f"https://{env_id}.api.tcloudbasegateway.com/v1/rdb/exec-pgsql"
        self.api_key = os.environ["CLOUDBASE_API_KEY"]
        self.timeout = float(os.getenv("KINETIX_DATABASE_TIMEOUT_SECONDS", "20"))

    def __enter__(self) -> "CloudBaseConnection":
        return self

    def __exit__(self, exc_type, exc, traceback) -> bool:
        return False

    def execute(self, sql: str, parameters: Any = ()) -> CloudCursor:
        statement = _postgres_sql(sql.strip())
        verb = statement.lstrip().split(None, 1)[0].upper() if statement.strip() else ""
        if verb in {"UPDATE", "DELETE"} and " RETURNING " not in f" {statement.upper()} ":
            statement = f"{statement.rstrip(';')} RETURNING 1 AS __affected__"
        response = httpx.post(
            self.url,
            headers={
                "Authorization": f"Bearer {self.api_key}",
                "Content-Type": "application/json",
                "X-Request-Id": str(uuid.uuid4()),
            },
            json={"sql": statement, "parameters": list(parameters or ()), "role": "cloudbase_postgres"},
            timeout=self.timeout,
        )
        if response.status_code >= 400:
            try:
                error = response.json()
            except ValueError:
                error = {"message": response.text[:500]}
            if error.get("code") == "DATABASE_23505":
                raise sqlite3.IntegrityError(error.get("message", "unique constraint violation"))
            request_id = error.get("requestId") or response.headers.get("X-Request-Id")
            raise RuntimeError(
                f"CloudBase PostgreSQL 请求失败：{error.get('message', response.reason_phrase)} "
                f"(requestId={request_id})"
            )
        payload = response.json()
        if not isinstance(payload, list):
            raise RuntimeError("CloudBase PostgreSQL 返回格式不正确")
        return CloudCursor(payload)


def database_backend() -> str:
    if os.getenv("CLOUDBASE_ENV_ID") and os.getenv("CLOUDBASE_API_KEY"):
        return "cloudbase-postgresql"
    return "sqlite"


def connect() -> sqlite3.Connection | CloudBaseConnection:
    if database_backend() == "cloudbase-postgresql":
        return CloudBaseConnection()
    connection = sqlite3.connect(DATABASE_PATH)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys=ON")
    return connection


def initialize() -> None:
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    if database_backend() == "cloudbase-postgresql":
        # 云端表结构由可审计的 CloudBase migration 创建；启动时只做连通性检查。
        with connect() as connection:
            connection.execute("SELECT 1 AS ready").fetchone()
    else:
        DATABASE_PATH.parent.mkdir(parents=True, exist_ok=True)
        with sqlite3.connect(DATABASE_PATH) as connection:
            connection.executescript((ROOT / "database.sql").read_text(encoding="utf-8"))
            existing = {row[1] for row in connection.execute("PRAGMA table_info(users)")}
            for column, declaration in USER_MIGRATIONS.items():
                if column not in existing:
                    connection.execute(f"ALTER TABLE users ADD COLUMN {column} {declaration}")
    cutoff = time.time() - 1800
    for path in UPLOAD_DIR.iterdir():
        if path.is_dir() and path.stat().st_mtime < cutoff:
            shutil.rmtree(path, ignore_errors=True)


def assessment_dir(assessment_id: str) -> Path:
    path = UPLOAD_DIR / assessment_id
    path.mkdir(parents=True, exist_ok=True)
    return path


def store_report(report: dict, user_id: str | None = None) -> None:
    values = (
        report["id"], user_id, report["created_at"], report["model_version"], report["capture_quality"],
        report["body_type"], report["confidence"], json.dumps(report, ensure_ascii=False),
    )
    with connect() as connection:
        if database_backend() == "cloudbase-postgresql":
            connection.execute(
                """INSERT INTO assessment_records(id,user_id,created_at,model_version,capture_quality,body_type,confidence,report_json,original_images_retained)
                   VALUES(?,?,?,?,?,?,?,?,0)
                   ON CONFLICT(id) DO UPDATE SET user_id=EXCLUDED.user_id,created_at=EXCLUDED.created_at,
                     model_version=EXCLUDED.model_version,capture_quality=EXCLUDED.capture_quality,
                     body_type=EXCLUDED.body_type,confidence=EXCLUDED.confidence,report_json=EXCLUDED.report_json""",
                values,
            )
        else:
            connection.execute(
                "INSERT OR REPLACE INTO assessment_records(id,user_id,created_at,model_version,capture_quality,body_type,confidence,report_json,original_images_retained) VALUES(?,?,?,?,?,?,?,?,0)",
                values,
            )


def load_report(assessment_id: str, user_id: str | None = None) -> dict | None:
    with connect() as connection:
        row = connection.execute(
            "SELECT report_json FROM assessment_records WHERE id=? AND (? IS NULL OR user_id=?)",
            (assessment_id, user_id, user_id),
        ).fetchone()
    return json.loads(row[0]) if row else None


def delete_report(assessment_id: str, user_id: str | None = None) -> None:
    with connect() as connection:
        connection.execute(
            "DELETE FROM assessment_records WHERE id=? AND (? IS NULL OR user_id=?)",
            (assessment_id, user_id, user_id),
        )


def purge_originals(assessment_id: str) -> None:
    shutil.rmtree(UPLOAD_DIR / assessment_id, ignore_errors=True)
