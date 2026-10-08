from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


ViewName = Literal["front", "side", "back"]
QualityLevel = Literal["green", "yellow", "red"]
Severity = Literal["normal", "mild", "moderate", "severe", "unavailable"]


class Landmark(BaseModel):
    index: int
    x: float
    y: float
    z: float = 0
    visibility: float = 0


class QualityMetric(BaseModel):
    key: str
    value: float | bool
    level: QualityLevel
    message: str


class ViewAnalysis(BaseModel):
    view: ViewName
    width: int
    height: int
    quality: QualityLevel
    quality_score: int = Field(ge=0, le=100)
    quality_metrics: list[QualityMetric]
    landmarks: list[Landmark]


class RatioMetric(BaseModel):
    key: str
    label: str
    value: float
    display: str
    reference: str
    formula: str
    status: Literal["within_reference", "below_reference", "above_reference", "estimate"]
    confidence: int = Field(ge=0, le=100)


class PostureFinding(BaseModel):
    key: str
    label: str
    severity: Severity
    value: float | None
    unit: str
    evidence: str
    confidence: int = Field(ge=0, le=100)
    suggestion: str


class AvatarParameters(BaseModel):
    preset: Literal["rectangle", "pear", "apple", "inverted_triangle", "balanced"]
    shoulder_scale: float
    waist_scale: float
    hip_scale: float
    leg_scale: float
    torso_scale: float


class BodyReport(BaseModel):
    id: str
    created_at: str
    model_version: str
    body_type: str
    body_type_code: str
    confidence: int
    capture_quality: QualityLevel
    quality_notice: str
    ratios: list[RatioMetric]
    posture: list[PostureFinding]
    strengths: list[str]
    priorities: list[str]
    summary: str
    avatar: AvatarParameters
    views: list[ViewAnalysis]
    disclaimer: str


class CreateAssessmentResponse(BaseModel):
    assessment_id: str
    required_views: list[ViewName]


class CreateAssessmentRequest(BaseModel):
    consent_version: str = Field(min_length=1, max_length=32)
    consent_granted: bool


class UploadViewResponse(BaseModel):
    assessment_id: str
    view: ViewName
    received: bool


class Base64UploadRequest(BaseModel):
    """供微信云托管 callContainer 使用的文件载荷。"""

    filename: str = Field(min_length=1, max_length=160)
    content_type: str = Field(min_length=1, max_length=80)
    data_base64: str = Field(min_length=1)


class AnalyzeRequest(BaseModel):
    height_cm: float | None = Field(default=None, ge=120, le=230)
    consent_version: str = "2026-09-14"
    persist_derived_report: bool = True
