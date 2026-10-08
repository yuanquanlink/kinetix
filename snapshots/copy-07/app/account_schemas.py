from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator, model_validator


Goal = Literal["shape", "strength", "mobility", "fat-loss"]


class RegisterRequest(BaseModel):
    username: str = Field(min_length=3, max_length=24, pattern=r"^[A-Za-z0-9_]+$")
    nickname: str = Field(min_length=2, max_length=20)
    password: str = Field(min_length=8, max_length=72)
    confirm_password: str = Field(min_length=8, max_length=72)
    training_goal: Goal | None = None
    consent_version: str = Field(min_length=1, max_length=32)
    accepted_terms: bool

    @field_validator("password")
    @classmethod
    def strong_password(cls, value: str) -> str:
        if not any(item.isalpha() for item in value) or not any(item.isdigit() for item in value):
            raise ValueError("密码必须同时包含字母和数字")
        return value

    @model_validator(mode="after")
    def validate_confirmation(self) -> "RegisterRequest":
        if self.password != self.confirm_password:
            raise ValueError("两次输入的密码不一致")
        if not self.accepted_terms:
            raise ValueError("必须同意用户协议和隐私政策")
        return self


class LoginRequest(BaseModel):
    username: str = Field(min_length=3, max_length=24)
    password: str = Field(min_length=8, max_length=72)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int = 604800
    user: "UserOut"


class UserOut(BaseModel):
    id: str
    username: str
    nickname: str
    role: str
    training_goal: str | None
    avatar_url: str | None = None
    consent_version: str
    consent_at: str | None
    created_at: str


class ProfileUpdate(BaseModel):
    nickname: str | None = Field(default=None, min_length=2, max_length=20)
    training_goal: Goal | None = None
    avatar_url: str | None = Field(default=None, max_length=500)


class PasswordUpdate(BaseModel):
    current_password: str = Field(min_length=8, max_length=72)
    new_password: str = Field(min_length=8, max_length=72)

    @field_validator("new_password")
    @classmethod
    def strong_password(cls, value: str) -> str:
        if not any(item.isalpha() for item in value) or not any(item.isdigit() for item in value):
            raise ValueError("新密码必须同时包含字母和数字")
        return value


class AccountDeleteRequest(BaseModel):
    password: str = Field(min_length=8, max_length=72)
    confirmation: Literal["注销我的账号"]


class PlanCreate(BaseModel):
    goal: Goal
    cycle_weeks: Literal[4, 8, 12]
    weekly_frequency: Literal[2, 3, 4]
    schedule: dict[str, Any] | list[Any]
    source_report_id: str | None = None
    client_record_id: str | None = Field(default=None, max_length=100)


class PlanUpdate(BaseModel):
    goal: Goal | None = None
    cycle_weeks: Literal[4, 8, 12] | None = None
    weekly_frequency: Literal[2, 3, 4] | None = None
    schedule: dict[str, Any] | list[Any] | None = None


class CheckinCreate(BaseModel):
    plan_id: str | None = None
    checkin_date: str = Field(min_length=8, max_length=20)
    text: str = Field(default="", max_length=1000)
    completion: int = Field(ge=1, le=5)
    stability: int = Field(ge=1, le=5)
    perceived_exertion: int = Field(ge=1, le=5)
    discomfort: bool = False
    media_type: Literal["text", "photo", "video"] = "text"
    media_url: str | None = Field(default=None, max_length=500)
    analysis: dict[str, Any] | None = None
    client_record_id: str | None = Field(default=None, max_length=100)


class CheckinUpdate(BaseModel):
    text: str | None = Field(default=None, max_length=1000)
    completion: int | None = Field(default=None, ge=1, le=5)
    stability: int | None = Field(default=None, ge=1, le=5)
    perceived_exertion: int | None = Field(default=None, ge=1, le=5)
    discomfort: bool | None = None


class FeedbackCreate(BaseModel):
    type: Literal["建议", "问题", "投诉"]
    category: str = Field(min_length=1, max_length=30)
    content: str = Field(min_length=4, max_length=2000)
    contact: str = Field(default="", max_length=100)
    client_record_id: str | None = Field(default=None, max_length=100)


class FeedbackAdminUpdate(BaseModel):
    status: Literal["pending", "processing", "resolved", "closed"]
    admin_reply: str = Field(default="", max_length=2000)


class UserStatusUpdate(BaseModel):
    disabled: bool


class ConsentCreate(BaseModel):
    consent_type: str = Field(min_length=1, max_length=50)
    consent_version: str = Field(min_length=1, max_length=32)
    granted: bool


TokenResponse.model_rebuild()
