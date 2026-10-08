from __future__ import annotations

import json
import os
import sqlite3
import tempfile
import uuid
import base64
import binascii

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile

from .account_schemas import CheckinCreate, CheckinUpdate, ConsentCreate, FeedbackCreate, PlanCreate, PlanUpdate
from .auth import CurrentUser, current_user
from .emailer import send_feedback_email
from .schemas import Base64UploadRequest
from .security import now_iso
from .storage import connect


router = APIRouter(prefix="/api/v1", tags=["user-data"])
MAX_MEDIA_BYTES = int(os.getenv("KINETIX_MAX_MEDIA_MB", "40")) * 1024 * 1024


def row_dict(row) -> dict:
    result = dict(row)
    for field in ("schedule_json", "analysis_json"):
        if field in result:
            result[field.removesuffix("_json")] = json.loads(result.pop(field) or "null")
    if "discomfort" in result:
        result["discomfort"] = bool(result["discomfort"])
    return result


def analyze_media_payload(payload: bytes, content_type: str) -> dict:
    """CPU 端抽帧分析。只评价可见度、幅度和稳定线索，不冒充专项动作诊断。"""
    allowed = {"image/jpeg", "image/png", "image/webp", "video/mp4", "video/quicktime"}
    if content_type not in allowed:
        raise HTTPException(415, "仅支持 JPEG、PNG、WebP、MP4 或 MOV")
    if not payload or len(payload) > MAX_MEDIA_BYTES:
        raise HTTPException(413, f"媒体文件不能超过 {MAX_MEDIA_BYTES // 1024 // 1024}MB")
    suffix = ".mp4" if content_type.startswith("video/") else ".jpg"
    path = None
    try:
        import cv2
        import mediapipe as mp
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as target:
            target.write(payload); path = target.name
        frames = []
        if suffix == ".jpg":
            image = cv2.imread(path)
            if image is not None: frames = [image]
        else:
            capture = cv2.VideoCapture(path)
            total = max(1, int(capture.get(cv2.CAP_PROP_FRAME_COUNT)))
            for index in range(min(24, total)):
                capture.set(cv2.CAP_PROP_POS_FRAMES, int(index * max(1, total - 1) / max(1, min(24, total) - 1)))
                ok, frame = capture.read()
                if ok: frames.append(frame)
            capture.release()
        if not frames:
            raise HTTPException(422, "媒体无法解码")
        visibility, centers, ranges = [], [], []
        with mp.solutions.pose.Pose(static_image_mode=suffix == ".jpg", model_complexity=1, min_detection_confidence=.5) as pose:
            for frame in frames:
                result = pose.process(cv2.cvtColor(frame, cv2.COLOR_BGR2RGB))
                if not result.pose_landmarks: continue
                points = result.pose_landmarks.landmark
                key = [11,12,23,24,25,26,27,28]
                visibility.append(sum(points[i].visibility for i in key) / len(key))
                centers.append(((points[23].x + points[24].x) / 2, (points[23].y + points[24].y) / 2))
                ranges.append(abs(((points[15].y + points[16].y) / 2) - ((points[23].y + points[24].y) / 2)))
        detected = len(visibility)
        if not detected: raise HTTPException(422, "没有识别到清晰人体，请确保全身入镜")
        coverage = detected / len(frames)
        avg_visibility = sum(visibility) / detected
        motion_range = max(ranges) - min(ranges) if len(ranges) > 1 else 0
        drift = max((abs(x - centers[0][0]) + abs(y - centers[0][1]) for x,y in centers), default=0)
        confidence = round(min(96, max(35, coverage * 55 + avg_visibility * 40)))
        mode = "video" if suffix == ".mp4" else "photo"
        return {
            "mode": mode,
            "confidence": confidence,
            "frames_sampled": len(frames),
            "frames_detected": detected,
            "evidence": {
                "full_body_coverage": round(coverage, 3),
                "landmark_visibility": round(avg_visibility, 3),
                "motion_range": round(motion_range, 3) if mode == "video" else None,
                "center_drift": round(drift, 3) if mode == "video" else None,
            },
            "summary": "视频已按时间抽帧，结合多帧关键点可见度、动作幅度和身体中心稳定性生成参考。" if mode == "video" else "照片已提取单帧人体关键点，可用于静态姿势参考，不能证明完整动作过程。",
            "limitations": "当前不判断具体动作名称或医疗风险；专项动作评分需要动作模板、拍摄机位标定和更多训练数据。",
        }
    finally:
        if path:
            try: os.remove(path)
            except OSError: pass


@router.post("/checkins/analyze-media")
async def analyze_checkin_media(file: UploadFile = File(...), user: CurrentUser = Depends(current_user)) -> dict:
    payload = await file.read(MAX_MEDIA_BYTES + 1)
    return analyze_media_payload(payload, file.content_type or "")


@router.post("/checkins/analyze-media/base64")
def analyze_checkin_media_base64(request: Base64UploadRequest, user: CurrentUser = Depends(current_user)) -> dict:
    """微信小程序 callContainer 兼容入口；客户端限制体积以控制 Base64 膨胀。"""
    try:
        payload = base64.b64decode(request.data_base64, validate=True)
    except (binascii.Error, ValueError) as error:
        raise HTTPException(400, "文件数据不是有效的 Base64") from error
    return analyze_media_payload(payload, request.content_type)


@router.get("/plans")
def list_plans(user: CurrentUser = Depends(current_user)) -> list[dict]:
    with connect() as connection:
        return [row_dict(row) for row in connection.execute("SELECT * FROM training_plans WHERE user_id=? ORDER BY created_at DESC", (user.id,)).fetchall()]


@router.post("/plans", status_code=201)
def create_plan(payload: PlanCreate, user: CurrentUser = Depends(current_user)) -> dict:
    record_id, now = str(uuid.uuid4()), now_iso()
    with connect() as connection:
        try:
            connection.execute(
                """INSERT INTO training_plans(id,user_id,goal,cycle_weeks,weekly_frequency,schedule_json,source_report_id,client_record_id,created_at,updated_at)
                   VALUES(?,?,?,?,?,?,?,?,?,?)""",
                (record_id, user.id, payload.goal, payload.cycle_weeks, payload.weekly_frequency, json.dumps(payload.schedule, ensure_ascii=False), payload.source_report_id, payload.client_record_id, now, now),
            )
        except sqlite3.IntegrityError:
            if not payload.client_record_id:
                raise
            row = connection.execute("SELECT * FROM training_plans WHERE user_id=? AND client_record_id=?", (user.id, payload.client_record_id)).fetchone()
            return {**row_dict(row), "deduplicated": True}
        row = connection.execute("SELECT * FROM training_plans WHERE id=?", (record_id,)).fetchone()
    return row_dict(row)


@router.patch("/plans/{plan_id}")
def update_plan(plan_id: str, payload: PlanUpdate, user: CurrentUser = Depends(current_user)) -> dict:
    updates, values = [], []
    for column, value in (("goal", payload.goal), ("cycle_weeks", payload.cycle_weeks), ("weekly_frequency", payload.weekly_frequency)):
        if value is not None:
            updates.append(f"{column}=?"); values.append(value)
    if payload.schedule is not None:
        updates.append("schedule_json=?"); values.append(json.dumps(payload.schedule, ensure_ascii=False))
    if not updates:
        raise HTTPException(400, "没有需要更新的计划内容")
    updates.append("updated_at=?"); values.extend([now_iso(), plan_id, user.id])
    with connect() as connection:
        cursor = connection.execute(f"UPDATE training_plans SET {','.join(updates)} WHERE id=? AND user_id=?", values)
        if cursor.rowcount == 0:
            raise HTTPException(404, "训练计划不存在")
        row = connection.execute("SELECT * FROM training_plans WHERE id=?", (plan_id,)).fetchone()
    return row_dict(row)


@router.delete("/plans/{plan_id}", status_code=204)
def delete_plan(plan_id: str, user: CurrentUser = Depends(current_user)) -> Response:
    with connect() as connection:
        cursor = connection.execute("DELETE FROM training_plans WHERE id=? AND user_id=?", (plan_id, user.id))
        if cursor.rowcount == 0:
            raise HTTPException(404, "训练计划不存在")
    return Response(status_code=204)


@router.get("/checkins")
def list_checkins(user: CurrentUser = Depends(current_user)) -> list[dict]:
    with connect() as connection:
        return [row_dict(row) for row in connection.execute("SELECT * FROM checkins WHERE user_id=? ORDER BY checkin_date DESC,created_at DESC", (user.id,)).fetchall()]


@router.post("/checkins", status_code=201)
def create_checkin(payload: CheckinCreate, user: CurrentUser = Depends(current_user)) -> dict:
    record_id, now = str(uuid.uuid4()), now_iso()
    with connect() as connection:
        if payload.plan_id and not connection.execute("SELECT 1 FROM training_plans WHERE id=? AND user_id=?", (payload.plan_id, user.id)).fetchone():
            raise HTTPException(404, "训练计划不存在")
        try:
            connection.execute(
                """INSERT INTO checkins(id,user_id,plan_id,checkin_date,text,completion,stability,perceived_exertion,discomfort,media_type,media_url,analysis_json,sync_status,client_record_id,created_at,updated_at)
                   VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                (record_id, user.id, payload.plan_id, payload.checkin_date, payload.text, payload.completion, payload.stability, payload.perceived_exertion, int(payload.discomfort), payload.media_type, payload.media_url, json.dumps(payload.analysis, ensure_ascii=False) if payload.analysis else None, "synced", payload.client_record_id, now, now),
            )
        except sqlite3.IntegrityError:
            if not payload.client_record_id:
                raise
            row = connection.execute("SELECT * FROM checkins WHERE user_id=? AND client_record_id=?", (user.id, payload.client_record_id)).fetchone()
            return {**row_dict(row), "deduplicated": True}
        row = connection.execute("SELECT * FROM checkins WHERE id=?", (record_id,)).fetchone()
    return row_dict(row)


@router.patch("/checkins/{checkin_id}")
def update_checkin(checkin_id: str, payload: CheckinUpdate, user: CurrentUser = Depends(current_user)) -> dict:
    updates, values = [], []
    for column, value in (("text", payload.text), ("completion", payload.completion), ("stability", payload.stability), ("perceived_exertion", payload.perceived_exertion)):
        if value is not None:
            updates.append(f"{column}=?"); values.append(value)
    if payload.discomfort is not None:
        updates.append("discomfort=?"); values.append(int(payload.discomfort))
    if not updates:
        raise HTTPException(400, "没有需要更新的打卡内容")
    updates.append("updated_at=?"); values.extend([now_iso(), checkin_id, user.id])
    with connect() as connection:
        cursor = connection.execute(f"UPDATE checkins SET {','.join(updates)} WHERE id=? AND user_id=?", values)
        if cursor.rowcount == 0:
            raise HTTPException(404, "打卡记录不存在")
        row = connection.execute("SELECT * FROM checkins WHERE id=?", (checkin_id,)).fetchone()
    return row_dict(row)


@router.delete("/checkins/{checkin_id}", status_code=204)
def delete_checkin(checkin_id: str, user: CurrentUser = Depends(current_user)) -> Response:
    with connect() as connection:
        cursor = connection.execute("DELETE FROM checkins WHERE id=? AND user_id=?", (checkin_id, user.id))
        if cursor.rowcount == 0:
            raise HTTPException(404, "打卡记录不存在")
    return Response(status_code=204)


@router.post("/feedback", status_code=201)
def create_feedback(payload: FeedbackCreate, user: CurrentUser = Depends(current_user)) -> dict:
    record_id, now = str(uuid.uuid4()), now_iso()
    with connect() as connection:
        try:
            connection.execute(
                """INSERT INTO feedback(id,user_id,type,category,content,contact,status,email_status,client_record_id,created_at,updated_at)
                   VALUES(?,?,?,?,?,?,'pending','not_configured',?,?,?)""",
                (record_id, user.id, payload.type, payload.category, payload.content, payload.contact, payload.client_record_id, now, now),
            )
        except sqlite3.IntegrityError:
            if not payload.client_record_id:
                raise
            row = connection.execute("SELECT * FROM feedback WHERE user_id=? AND client_record_id=?", (user.id, payload.client_record_id)).fetchone()
            return {**dict(row), "deduplicated": True}
    email_status = send_feedback_email(
        f"[KINETIX {payload.type}] {payload.category}",
        f"用户：{user.username}\n类型：{payload.type}\n分类：{payload.category}\n内容：{payload.content}\n联系方式：{payload.contact or '未提供'}\n时间：{now}",
    )
    with connect() as connection:
        connection.execute("UPDATE feedback SET email_status=? WHERE id=?", (email_status, record_id))
        row = connection.execute("SELECT * FROM feedback WHERE id=?", (record_id,)).fetchone()
    return dict(row)


@router.get("/feedback/mine")
def my_feedback(user: CurrentUser = Depends(current_user)) -> list[dict]:
    with connect() as connection:
        return [dict(row) for row in connection.execute("SELECT * FROM feedback WHERE user_id=? ORDER BY created_at DESC", (user.id,)).fetchall()]


@router.post("/consents", status_code=201)
def create_consent(payload: ConsentCreate, user: CurrentUser = Depends(current_user)) -> dict:
    record = {"id": str(uuid.uuid4()), "user_id": user.id, "consent_type": payload.consent_type, "consent_version": payload.consent_version, "granted": payload.granted, "created_at": now_iso()}
    with connect() as connection:
        connection.execute("INSERT INTO consent_records(id,user_id,consent_type,consent_version,granted,created_at) VALUES(?,?,?,?,?,?)", (record["id"], user.id, payload.consent_type, payload.consent_version, int(payload.granted), record["created_at"]))
    return record
