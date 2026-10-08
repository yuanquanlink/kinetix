from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone

from fastapi import Cookie, Depends, Header, HTTPException

from .security import now_iso, token_hash
from .storage import connect


@dataclass(frozen=True)
class CurrentUser:
    id: str
    username: str
    nickname: str
    role: str
    training_goal: str | None
    session_id: str


def current_user(
    authorization: str | None = Header(default=None),
    kinetix_session: str | None = Cookie(default=None),
) -> CurrentUser:
    token = kinetix_session
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
    if not token:
        raise HTTPException(401, "请先登录")
    with connect() as connection:
        row = connection.execute(
            """
            SELECT s.id session_id, s.expires_at, s.revoked_at,
                   u.id, u.username, u.nickname, u.role, u.training_goal, u.disabled_at, u.deleted_at
            FROM sessions s JOIN users u ON u.id=s.user_id
            WHERE s.token_hash=?
            """,
            (token_hash(token),),
        ).fetchone()
        if not row or row["revoked_at"] or row["deleted_at"] or row["disabled_at"]:
            raise HTTPException(401, "登录状态已失效")
        if datetime.fromisoformat(row["expires_at"]) <= datetime.now(timezone.utc):
            raise HTTPException(401, "登录已过期，请重新登录")
        connection.execute("UPDATE sessions SET last_seen_at=? WHERE id=?", (now_iso(), row["session_id"]))
    return CurrentUser(
        id=row["id"], username=row["username"], nickname=row["nickname"], role=row["role"],
        training_goal=row["training_goal"], session_id=row["session_id"],
    )


def admin_user(user: CurrentUser = Depends(current_user)) -> CurrentUser:
    if user.role != "admin":
        raise HTTPException(403, "需要管理员权限")
    return user
