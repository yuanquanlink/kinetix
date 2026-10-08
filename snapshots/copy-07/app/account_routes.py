from __future__ import annotations

import os
import sqlite3
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response

from .account_schemas import AccountDeleteRequest, LoginRequest, PasswordUpdate, ProfileUpdate, RegisterRequest, TokenResponse, UserOut
from .auth import CurrentUser, current_user
from .security import WindowLimit, expires_iso, hash_password, new_token, now_iso, privacy_hash, rate_limiter, token_hash, verify_password
from .storage import connect, purge_originals


router = APIRouter(prefix="/api/v1/auth", tags=["auth"])
COOKIE_SECURE = os.getenv("KINETIX_COOKIE_SECURE", "false").lower() == "true"


def user_out(row) -> UserOut:
    return UserOut(
        id=row["id"], username=row["username"], nickname=row["nickname"], role=row["role"],
        training_goal=row["training_goal"], avatar_url=row["avatar_url"], consent_version=row["consent_version"],
        consent_at=row["consent_at"], created_at=row["created_at"],
    )


def set_session_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        "kinetix_session", token, max_age=7 * 24 * 3600, httponly=True, secure=COOKIE_SECURE,
        samesite="lax", path="/api/v1",
    )


def create_session(connection, user_id: str, request: Request) -> tuple[str, str]:
    session_id, token = str(uuid.uuid4()), new_token()
    now = now_iso()
    connection.execute(
        "INSERT INTO sessions(id,user_id,token_hash,created_at,expires_at,last_seen_at,user_agent,ip_hash) VALUES(?,?,?,?,?,?,?,?)",
        (session_id, user_id, token_hash(token), now, expires_iso(), now, request.headers.get("user-agent", "")[:300], privacy_hash(request.client.host if request.client else "unknown")),
    )
    return session_id, token


@router.post("/register", response_model=TokenResponse, status_code=201)
def register(payload: RegisterRequest, request: Request, response: Response) -> TokenResponse:
    ip = request.client.host if request.client else "unknown"
    if not rate_limiter.allow(f"register:{ip}", WindowLimit(5, 3600)):
        raise HTTPException(429, "注册操作过于频繁，请稍后再试")
    username = payload.username.lower()
    user_id, now = str(uuid.uuid4()), now_iso()
    with connect() as connection:
        try:
            connection.execute(
                """INSERT INTO users(id,username,nickname,password_hash,role,training_goal,consent_version,consent_at,created_at,updated_at)
                   VALUES(?,?,?,?,?,?,?,?,?,?)""",
                (user_id, username, payload.nickname.strip(), hash_password(payload.password), "user", payload.training_goal, payload.consent_version, now, now, now),
            )
            connection.execute(
                "INSERT INTO consent_records(id,user_id,consent_type,consent_version,granted,created_at) VALUES(?,?,?,?,1,?)",
                (str(uuid.uuid4()), user_id, "terms_and_privacy", payload.consent_version, now),
            )
            _, token = create_session(connection, user_id, request)
            row = connection.execute("SELECT * FROM users WHERE id=?", (user_id,)).fetchone()
        except sqlite3.IntegrityError as error:
            raise HTTPException(409, "用户名已被使用") from error
    set_session_cookie(response, token)
    return TokenResponse(access_token=token, user=user_out(row))


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, request: Request, response: Response) -> TokenResponse:
    ip = request.client.host if request.client else "unknown"
    username = payload.username.lower()
    limiter_key = f"login:{privacy_hash(ip)}:{username}"
    if not rate_limiter.allow(limiter_key, WindowLimit(5, 600)):
        raise HTTPException(429, "登录失败次数过多，请10分钟后再试")
    with connect() as connection:
        row = connection.execute("SELECT * FROM users WHERE username=?", (username,)).fetchone()
        if not row or not row["password_hash"] or not verify_password(payload.password, row["password_hash"]):
            raise HTTPException(401, "用户名或密码不正确")
        if row["deleted_at"] or row["disabled_at"]:
            raise HTTPException(403, "账号当前不可用")
        _, token = create_session(connection, row["id"], request)
    rate_limiter.clear(limiter_key)
    set_session_cookie(response, token)
    return TokenResponse(access_token=token, user=user_out(row))


@router.post("/logout", status_code=204)
def logout(response: Response, user: CurrentUser = Depends(current_user)) -> Response:
    with connect() as connection:
        connection.execute("UPDATE sessions SET revoked_at=? WHERE id=?", (now_iso(), user.session_id))
    response.delete_cookie("kinetix_session", path="/api/v1")
    response.status_code = 204
    return response


@router.post("/refresh", response_model=TokenResponse)
def refresh(request: Request, response: Response, user: CurrentUser = Depends(current_user)) -> TokenResponse:
    token = new_token()
    with connect() as connection:
        connection.execute("UPDATE sessions SET token_hash=?,expires_at=?,last_seen_at=? WHERE id=?", (token_hash(token), expires_iso(), now_iso(), user.session_id))
        row = connection.execute("SELECT * FROM users WHERE id=?", (user.id,)).fetchone()
    set_session_cookie(response, token)
    return TokenResponse(access_token=token, user=user_out(row))


@router.get("/me", response_model=UserOut)
def me(user: CurrentUser = Depends(current_user)) -> UserOut:
    with connect() as connection:
        return user_out(connection.execute("SELECT * FROM users WHERE id=?", (user.id,)).fetchone())


@router.patch("/profile", response_model=UserOut)
def update_profile(payload: ProfileUpdate, user: CurrentUser = Depends(current_user)) -> UserOut:
    updates, values = [], []
    for column, value in (("nickname", payload.nickname), ("training_goal", payload.training_goal), ("avatar_url", payload.avatar_url)):
        if value is not None:
            updates.append(f"{column}=?"); values.append(value.strip() if isinstance(value, str) else value)
    if not updates:
        raise HTTPException(400, "没有需要更新的资料")
    updates.append("updated_at=?"); values.extend([now_iso(), user.id])
    with connect() as connection:
        connection.execute(f"UPDATE users SET {','.join(updates)} WHERE id=?", values)
        row = connection.execute("SELECT * FROM users WHERE id=?", (user.id,)).fetchone()
    return user_out(row)


@router.patch("/password", status_code=204)
def update_password(payload: PasswordUpdate, user: CurrentUser = Depends(current_user)) -> Response:
    with connect() as connection:
        row = connection.execute("SELECT password_hash FROM users WHERE id=?", (user.id,)).fetchone()
        if not verify_password(payload.current_password, row["password_hash"]):
            raise HTTPException(401, "原密码不正确")
        connection.execute("UPDATE users SET password_hash=?,updated_at=? WHERE id=?", (hash_password(payload.new_password), now_iso(), user.id))
        connection.execute("UPDATE sessions SET revoked_at=? WHERE user_id=? AND id<>?", (now_iso(), user.id, user.session_id))
    return Response(status_code=204)


@router.delete("/account")
def delete_account(payload: AccountDeleteRequest, response: Response, user: CurrentUser = Depends(current_user)) -> dict:
    with connect() as connection:
        row = connection.execute("SELECT password_hash FROM users WHERE id=?", (user.id,)).fetchone()
        if not verify_password(payload.password, row["password_hash"]):
            raise HTTPException(401, "密码不正确，账号未注销")
        pending_ids = [item[0] for item in connection.execute("SELECT id FROM pending_assessments WHERE user_id=?", (user.id,)).fetchall()]
        counts = {
            "plans": connection.execute("SELECT COUNT(*) FROM training_plans WHERE user_id=?", (user.id,)).fetchone()[0],
            "checkins": connection.execute("SELECT COUNT(*) FROM checkins WHERE user_id=?", (user.id,)).fetchone()[0],
            "assessments": connection.execute("SELECT COUNT(*) FROM assessment_records WHERE user_id=?", (user.id,)).fetchone()[0],
        }
        connection.execute("DELETE FROM users WHERE id=?", (user.id,))
    for assessment_id in pending_ids:
        purge_originals(assessment_id)
    response.delete_cookie("kinetix_session", path="/api/v1")
    return {"deleted": True, "deleted_records": counts}
