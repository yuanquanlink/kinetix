from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException

from .account_schemas import FeedbackAdminUpdate, UserStatusUpdate
from .auth import CurrentUser, admin_user
from .security import now_iso
from .storage import connect, database_backend


router = APIRouter(prefix="/api/v1/admin", tags=["admin"])


def audit(connection, admin_id: str, action: str, target_type: str, target_id: str | None, result: str = "success") -> None:
    connection.execute(
        "INSERT INTO admin_audit_logs(id,admin_user_id,action,target_type,target_id,result,created_at) VALUES(?,?,?,?,?,?,?)",
        (str(uuid.uuid4()), admin_id, action, target_type, target_id, result, now_iso()),
    )


@router.get("/dashboard")
def dashboard(admin: CurrentUser = Depends(admin_user)) -> dict:
    since = (datetime.now(timezone.utc) - timedelta(days=7)).isoformat()
    with connect() as connection:
        result = {
            "users_total": connection.execute("SELECT COUNT(*) FROM users WHERE deleted_at IS NULL").fetchone()[0],
            "users_new_7d": connection.execute("SELECT COUNT(*) FROM users WHERE created_at>=?", (since,)).fetchone()[0],
            "plans_total": connection.execute("SELECT COUNT(*) FROM training_plans").fetchone()[0],
            "checkins_total": connection.execute("SELECT COUNT(*) FROM checkins").fetchone()[0],
            "assessments_total": connection.execute("SELECT COUNT(*) FROM assessment_records").fetchone()[0],
            "feedback_pending": connection.execute("SELECT COUNT(*) FROM feedback WHERE status='pending'").fetchone()[0],
            "sessions_active": connection.execute("SELECT COUNT(*) FROM sessions WHERE revoked_at IS NULL AND expires_at>?", (now_iso(),)).fetchone()[0],
            "database": database_backend(),
            "questionnaire_cloud": "deferred",
        }
        audit(connection, admin.id, "view_dashboard", "system", None)
    return result


@router.get("/users")
def users(admin: CurrentUser = Depends(admin_user)) -> list[dict]:
    with connect() as connection:
        rows = connection.execute(
            """SELECT id,username,nickname,role,training_goal,created_at,disabled_at,deleted_at,
                      (SELECT COUNT(*) FROM checkins c WHERE c.user_id=users.id) checkins,
                      (SELECT COUNT(*) FROM assessment_records a WHERE a.user_id=users.id) assessments
               FROM users ORDER BY created_at DESC LIMIT 200"""
        ).fetchall()
        audit(connection, admin.id, "list_users", "user", None)
    return [dict(row) for row in rows]


@router.patch("/users/{user_id}/status")
def update_user_status(user_id: str, payload: UserStatusUpdate, admin: CurrentUser = Depends(admin_user)) -> dict:
    if user_id == admin.id:
        raise HTTPException(400, "不能在当前会话中禁用自己")
    with connect() as connection:
        cursor = connection.execute("UPDATE users SET disabled_at=?,updated_at=? WHERE id=? AND deleted_at IS NULL", (now_iso() if payload.disabled else None, now_iso(), user_id))
        if cursor.rowcount == 0:
            raise HTTPException(404, "用户不存在")
        if payload.disabled:
            connection.execute("UPDATE sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL", (now_iso(), user_id))
        audit(connection, admin.id, "disable_user" if payload.disabled else "restore_user", "user", user_id)
    return {"id": user_id, "disabled": payload.disabled}


@router.get("/feedback")
def feedback(admin: CurrentUser = Depends(admin_user)) -> list[dict]:
    with connect() as connection:
        rows = connection.execute(
            """SELECT f.id,f.type,f.category,f.content,f.contact,f.status,f.admin_reply,f.email_status,f.created_at,f.updated_at,
                      u.username,u.nickname FROM feedback f JOIN users u ON u.id=f.user_id ORDER BY f.created_at DESC LIMIT 200"""
        ).fetchall()
        audit(connection, admin.id, "list_feedback", "feedback", None)
    return [dict(row) for row in rows]


@router.patch("/feedback/{feedback_id}")
def update_feedback(feedback_id: str, payload: FeedbackAdminUpdate, admin: CurrentUser = Depends(admin_user)) -> dict:
    with connect() as connection:
        cursor = connection.execute("UPDATE feedback SET status=?,admin_reply=?,updated_at=? WHERE id=?", (payload.status, payload.admin_reply, now_iso(), feedback_id))
        if cursor.rowcount == 0:
            raise HTTPException(404, "反馈不存在")
        audit(connection, admin.id, "update_feedback", "feedback", feedback_id)
        row = connection.execute("SELECT id,status,admin_reply,updated_at FROM feedback WHERE id=?", (feedback_id,)).fetchone()
    return dict(row)


@router.get("/assessments/stats")
def assessment_stats(admin: CurrentUser = Depends(admin_user)) -> dict:
    with connect() as connection:
        total = connection.execute("SELECT COUNT(*) FROM assessment_records").fetchone()[0]
        quality = {row[0]: row[1] for row in connection.execute("SELECT capture_quality,COUNT(*) FROM assessment_records GROUP BY capture_quality")}
        body_types = {row[0]: row[1] for row in connection.execute("SELECT body_type,COUNT(*) FROM assessment_records GROUP BY body_type")}
        audit(connection, admin.id, "view_assessment_stats", "assessment", None)
    return {"total": total, "capture_quality": quality, "body_types": body_types, "original_images_retained": 0}


@router.get("/audit-logs")
def audit_logs(admin: CurrentUser = Depends(admin_user)) -> list[dict]:
    with connect() as connection:
        rows = connection.execute(
            """SELECT l.id,l.action,l.target_type,l.target_id,l.result,l.created_at,u.username admin_username
               FROM admin_audit_logs l JOIN users u ON u.id=l.admin_user_id ORDER BY l.created_at DESC LIMIT 200"""
        ).fetchall()
    return [dict(row) for row in rows]
