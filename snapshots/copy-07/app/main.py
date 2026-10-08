from __future__ import annotations

import os
import uuid
import base64
import binascii
from io import BytesIO
from datetime import datetime, timezone
from pathlib import Path
from typing import Annotated

from fastapi import Depends, FastAPI, File, HTTPException, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, UnidentifiedImageError

from .account_routes import router as account_router
from .admin_routes import router as admin_router
from .auth import CurrentUser, current_user
from .business_routes import router as business_router
from .domain import avatar_parameters, build_narrative, calculate_posture, calculate_ratios, classify_body_type
from .schemas import AnalyzeRequest, Base64UploadRequest, BodyReport, CreateAssessmentRequest, CreateAssessmentResponse, UploadViewResponse, ViewName
from .security import now_iso
from .storage import assessment_dir, connect, database_backend, delete_report, initialize, load_report, purge_originals, store_report
from .vision import analyze_image


MAX_UPLOAD_BYTES = int(os.getenv("KINETIX_MAX_UPLOAD_MB", "12")) * 1024 * 1024
ALLOWED_TYPES = {"image/jpeg", "image/png", "image/webp"}
MODEL_VERSION = "mediapipe-pose-0.10.21+kinetix-ratios-1.0"

app = FastAPI(title="KINETIX Body Intelligence API", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[item for item in os.getenv("KINETIX_ALLOWED_ORIGINS", "http://localhost:10086").split(",") if item],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization", "X-Request-Id"],
)
app.include_router(account_router)
app.include_router(business_router)
app.include_router(admin_router)


def checked_id(value: str) -> str:
    try:
        return str(uuid.UUID(value))
    except ValueError as error:
        raise HTTPException(400, "评估 ID 格式不正确") from error


def decode_base64_payload(value: str, maximum: int) -> bytes:
    try:
        payload = base64.b64decode(value, validate=True)
    except (binascii.Error, ValueError) as error:
        raise HTTPException(400, "文件数据不是有效的 Base64") from error
    if not payload or len(payload) > maximum:
        raise HTTPException(413, f"文件不能超过 {maximum // 1024 // 1024}MB")
    return payload


def store_checked_view(assessment_id: str, view: ViewName, content_type: str, payload: bytes) -> UploadViewResponse:
    if content_type not in ALLOWED_TYPES:
        raise HTTPException(415, "仅支持 JPEG、PNG 或 WebP 图片")
    if not payload or len(payload) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, f"单张图片不能超过 {MAX_UPLOAD_BYTES // 1024 // 1024}MB")
    try:
        with Image.open(BytesIO(payload)) as image:
            image.verify()
    except (UnidentifiedImageError, OSError) as error:
        raise HTTPException(415, "图片内容无法解码") from error
    (assessment_dir(assessment_id) / f"{view}.image").write_bytes(payload)
    return UploadViewResponse(assessment_id=assessment_id, view=view, received=True)


@app.on_event("startup")
def startup() -> None:
    initialize()


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "model": MODEL_VERSION, "device": "cpu", "database": database_backend()}


@app.post("/api/v1/assessments", response_model=CreateAssessmentResponse)
def create_assessment(request: CreateAssessmentRequest, user: CurrentUser = Depends(current_user)) -> CreateAssessmentResponse:
    if not request.consent_granted:
        raise HTTPException(403, "未授权时不能上传身体照片")
    assessment_id = str(uuid.uuid4())
    assessment_dir(assessment_id)
    with connect() as connection:
        connection.execute("INSERT INTO pending_assessments(id,user_id,consent_version,created_at) VALUES(?,?,?,?)", (assessment_id, user.id, request.consent_version, now_iso()))
        connection.execute("INSERT INTO consent_records(id,user_id,consent_type,consent_version,granted,created_at) VALUES(?,?,?,?,1,?)", (str(uuid.uuid4()), user.id, "body_photo_analysis", request.consent_version, now_iso()))
    return CreateAssessmentResponse(assessment_id=assessment_id, required_views=["front", "side", "back"])


@app.post("/api/v1/assessments/{assessment_id}/views/{view}", response_model=UploadViewResponse)
async def upload_view(assessment_id: str, view: ViewName, file: Annotated[UploadFile, File(description="正面、侧面或背面全身照")], user: CurrentUser = Depends(current_user)) -> UploadViewResponse:
    assessment_id = checked_id(assessment_id)
    with connect() as connection:
        if not connection.execute("SELECT 1 FROM pending_assessments WHERE id=? AND user_id=?", (assessment_id, user.id)).fetchone():
            raise HTTPException(404, "评估任务不存在")
    payload = await file.read(MAX_UPLOAD_BYTES + 1)
    return store_checked_view(assessment_id, view, file.content_type or "", payload)


@app.post("/api/v1/assessments/{assessment_id}/views/{view}/base64", response_model=UploadViewResponse)
def upload_view_base64(assessment_id: str, view: ViewName, request: Base64UploadRequest, user: CurrentUser = Depends(current_user)) -> UploadViewResponse:
    """微信小程序通过 callContainer 上传照片，无需配置 uploadFile 合法域名。"""
    assessment_id = checked_id(assessment_id)
    with connect() as connection:
        if not connection.execute("SELECT 1 FROM pending_assessments WHERE id=? AND user_id=?", (assessment_id, user.id)).fetchone():
            raise HTTPException(404, "评估任务不存在")
    return store_checked_view(assessment_id, view, request.content_type, decode_base64_payload(request.data_base64, MAX_UPLOAD_BYTES))


@app.post("/api/v1/assessments/{assessment_id}/analyze", response_model=BodyReport)
def analyze(assessment_id: str, request: AnalyzeRequest, user: CurrentUser = Depends(current_user)) -> BodyReport:
    assessment_id = checked_id(assessment_id)
    with connect() as connection:
        if not connection.execute("SELECT 1 FROM pending_assessments WHERE id=? AND user_id=?", (assessment_id, user.id)).fetchone():
            raise HTTPException(404, "评估任务不存在")
    folder = assessment_dir(assessment_id)
    missing = [view for view in ("front", "side", "back") if not (folder / f"{view}.image").exists()]
    if missing:
        raise HTTPException(400, f"缺少照片：{', '.join(missing)}")
    try:
        results = {view: analyze_image((folder / f"{view}.image").read_bytes(), view) for view in ("front", "side", "back")}
        if any(item.view.quality == "red" for item in results.values()):
            raise HTTPException(422, {"code": "CAPTURE_RETAKE_REQUIRED", "message": "至少一张照片严重不合格，请根据提示重拍", "views": [item.view.model_dump() for item in results.values()]})
        ratios = calculate_ratios(results["front"].view, results["front"].silhouette)
        posture = calculate_posture(results["front"].view, results["side"].view, results["back"].view)
        body_type, body_type_code = classify_body_type(ratios)
        quality = "yellow" if any(item.view.quality == "yellow" for item in results.values()) else "green"
        confidence = min(item.view.quality_score for item in results.values())
        strengths, priorities, summary = build_narrative(body_type, ratios, posture)
        report = BodyReport(
            id=assessment_id,
            created_at=datetime.now(timezone.utc).isoformat(),
            model_version=MODEL_VERSION,
            body_type=body_type,
            body_type_code=body_type_code,
            confidence=confidence,
            capture_quality=quality,
            quality_notice="本次拍摄角度略有偏差，数据可能存在 5%–10% 误差，建议重新拍摄以获得更准确结果。" if quality == "yellow" else "三张照片均达到本次分析的拍摄质量要求。",
            ratios=ratios,
            posture=posture,
            strengths=strengths,
            priorities=priorities,
            summary=summary,
            avatar=avatar_parameters(body_type_code, ratios),
            views=[results[view].view for view in ("front", "side", "back")],
            disclaimer="本报告仅用于健身训练参考，不构成医疗诊断、治疗建议或审美评价。二维照片会受到机位、衣着、光线与姿势影响。",
        )
        if request.persist_derived_report:
            store_report(report.model_dump(), user.id)
        with connect() as connection:
            connection.execute("DELETE FROM pending_assessments WHERE id=? AND user_id=?", (assessment_id, user.id))
        return report
    finally:
        # 无论成功或失败都删除原始照片；数据库仅保存用户同意的派生报告。
        purge_originals(assessment_id)


@app.get("/api/v1/assessments", response_model=list[BodyReport])
def list_assessments(user: CurrentUser = Depends(current_user)) -> list[dict]:
    with connect() as connection:
        rows = connection.execute("SELECT report_json FROM assessment_records WHERE user_id=? ORDER BY created_at DESC LIMIT 50", (user.id,)).fetchall()
    import json
    return [json.loads(row[0]) for row in rows]


@app.get("/api/v1/assessments/{assessment_id}", response_model=BodyReport)
def get_assessment(assessment_id: str, user: CurrentUser = Depends(current_user)) -> dict:
    assessment_id = checked_id(assessment_id)
    report = load_report(assessment_id, user.id)
    if report is None:
        raise HTTPException(404, "评估报告不存在或已删除")
    return report


@app.delete("/api/v1/assessments/{assessment_id}", status_code=204, response_class=Response)
def abort_assessment(assessment_id: str, user: CurrentUser = Depends(current_user)) -> Response:
    assessment_id = checked_id(assessment_id)
    with connect() as connection:
        owns_pending = connection.execute("SELECT 1 FROM pending_assessments WHERE id=? AND user_id=?", (assessment_id, user.id)).fetchone()
        owns_report = connection.execute("SELECT 1 FROM assessment_records WHERE id=? AND user_id=?", (assessment_id, user.id)).fetchone()
        if not owns_pending and not owns_report:
            raise HTTPException(404, "评估任务不存在")
        connection.execute("DELETE FROM pending_assessments WHERE id=? AND user_id=?", (assessment_id, user.id))
    purge_originals(assessment_id)
    delete_report(assessment_id, user.id)
    return Response(status_code=204)
