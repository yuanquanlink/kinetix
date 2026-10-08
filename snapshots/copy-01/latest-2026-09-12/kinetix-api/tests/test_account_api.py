from __future__ import annotations

import os
import uuid
import unittest
import base64
from io import BytesIO

from PIL import Image


TEST_ID = uuid.uuid4().hex
os.environ["KINETIX_DATABASE_PATH"] = f"data/test-auth-{TEST_ID}.db"
os.environ["KINETIX_UPLOAD_DIR"] = f"data/test-auth-pending-{TEST_ID}"

from fastapi.testclient import TestClient

from app.main import app
from app.security import hash_password, now_iso
from app.storage import connect


class AccountApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.context = TestClient(app)
        cls.client = cls.context.__enter__()

    @classmethod
    def tearDownClass(cls) -> None:
        cls.context.__exit__(None, None, None)

    def register(self, username: str, password: str = "StrongPass123") -> dict:
        response = self.client.post("/api/v1/auth/register", json={
            "username": username, "nickname": f"{username}昵称", "password": password,
            "confirm_password": password, "training_goal": "shape", "consent_version": "2026-09-16", "accepted_terms": True,
        })
        self.assertEqual(response.status_code, 201, response.text)
        return response.json()

    def test_01_registration_validation_and_duplicate(self) -> None:
        weak = self.client.post("/api/v1/auth/register", json={
            "username": "weak_user", "nickname": "弱密码", "password": "abcdefgh", "confirm_password": "abcdefgh",
            "consent_version": "v1", "accepted_terms": True,
        })
        self.assertEqual(weak.status_code, 422)
        result = self.register("alpha_user")
        self.assertNotIn("password_hash", str(result))
        duplicate = self.client.post("/api/v1/auth/register", json={
            "username": "alpha_user", "nickname": "重复用户", "password": "StrongPass123", "confirm_password": "StrongPass123",
            "consent_version": "v1", "accepted_terms": True,
        })
        self.assertEqual(duplicate.status_code, 409)

    def test_02_login_limit_logout_and_session_invalidation(self) -> None:
        self.register("login_user")
        self.client.cookies.clear()
        for _ in range(5):
            response = self.client.post("/api/v1/auth/login", json={"username": "login_user", "password": "WrongPass999"})
            self.assertEqual(response.status_code, 401)
        limited = self.client.post("/api/v1/auth/login", json={"username": "login_user", "password": "WrongPass999"})
        self.assertEqual(limited.status_code, 429)

        login = self.client.post("/api/v1/auth/login", json={"username": "alpha_user", "password": "StrongPass123"})
        self.assertEqual(login.status_code, 200)
        token = login.json()["access_token"]
        header = {"Authorization": f"Bearer {token}"}
        self.assertEqual(self.client.get("/api/v1/auth/me", headers=header).status_code, 200)
        self.assertEqual(self.client.post("/api/v1/auth/logout", headers=header).status_code, 204)
        self.client.cookies.clear()
        self.assertEqual(self.client.get("/api/v1/auth/me", headers=header).status_code, 401)

    def test_03_ownership_and_admin_permissions(self) -> None:
        first = self.register("owner_a")
        second = self.register("owner_b")
        header_a = {"Authorization": f"Bearer {first['access_token']}"}
        header_b = {"Authorization": f"Bearer {second['access_token']}"}
        plan = self.client.post("/api/v1/plans", headers=header_a, json={
            "goal": "shape", "cycle_weeks": 8, "weekly_frequency": 3, "schedule": {"days": [1, 3, 5]}, "client_record_id": "local-plan-a",
        })
        self.assertEqual(plan.status_code, 201, plan.text)
        plan_id = plan.json()["id"]
        self.assertEqual(self.client.patch(f"/api/v1/plans/{plan_id}", headers=header_b, json={"cycle_weeks": 12}).status_code, 404)
        assessment = self.client.post("/api/v1/assessments", headers=header_a, json={"consent_version": "2026-09-16", "consent_granted": True})
        self.assertEqual(assessment.status_code, 200)
        self.assertEqual(self.client.get(f"/api/v1/assessments/{assessment.json()['assessment_id']}", headers=header_b).status_code, 404)
        self.assertEqual(self.client.get("/api/v1/admin/dashboard", headers=header_a).status_code, 403)

        admin_id, now = str(uuid.uuid4()), now_iso()
        with connect() as connection:
            connection.execute(
                "INSERT INTO users(id,username,nickname,password_hash,role,consent_version,consent_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)",
                (admin_id, "test_admin", "测试管理员", hash_password("AdminPass123"), "admin", "seed", now, now, now),
            )
        login = self.client.post("/api/v1/auth/login", json={"username": "test_admin", "password": "AdminPass123"})
        admin_header = {"Authorization": f"Bearer {login.json()['access_token']}"}
        users = self.client.get("/api/v1/admin/users", headers=admin_header)
        self.assertEqual(users.status_code, 200)
        payload = str(users.json())
        self.assertNotIn("password_hash", payload)
        self.assertNotIn("token_hash", payload)

    def test_04_checkin_feedback_and_media_security(self) -> None:
        account = self.client.post("/api/v1/auth/login", json={"username": "owner_b", "password": "StrongPass123"})
        self.assertEqual(account.status_code, 200, account.text)
        header = {"Authorization": f"Bearer {account.json()['access_token']}"}
        checkin = self.client.post("/api/v1/checkins", headers=header, json={
            "checkin_date": "2026-09-16", "text": "深蹲 4x8，动作稳定", "completion": 4,
            "stability": 4, "perceived_exertion": 3, "discomfort": False, "media_type": "text",
            "analysis": {"confidence": 25}, "client_record_id": "checkin-data-owner-1",
        })
        self.assertEqual(checkin.status_code, 201, checkin.text)
        duplicate = self.client.post("/api/v1/checkins", headers=header, json={
            "checkin_date": "2026-09-16", "text": "重复请求", "completion": 4,
            "stability": 4, "perceived_exertion": 3, "media_type": "text", "client_record_id": "checkin-data-owner-1",
        })
        self.assertTrue(duplicate.json()["deduplicated"])
        feedback = self.client.post("/api/v1/feedback", headers=header, json={
            "type": "建议", "category": "功能", "content": "希望保留真实邮件状态", "client_record_id": "feedback-data-owner-1",
        })
        self.assertEqual(feedback.status_code, 201, feedback.text)
        self.assertIn(feedback.json()["email_status"], {"not_configured", "failed", "sent"})
        self.client.cookies.clear()
        self.assertEqual(self.client.post("/api/v1/checkins/analyze-media", files={"file": ("bad.txt", b"bad", "text/plain")}).status_code, 401)
        self.assertEqual(self.client.post("/api/v1/checkins/analyze-media", headers=header, files={"file": ("bad.txt", b"bad", "text/plain")}).status_code, 415)
        self.assertEqual(self.client.post("/api/v1/checkins/analyze-media/base64", headers=header, json={
            "filename": "bad.txt", "content_type": "text/plain", "data_base64": base64.b64encode(b"bad").decode(),
        }).status_code, 415)

        assessment = self.client.post("/api/v1/assessments", headers=header, json={
            "consent_version": "2026-09-16", "consent_granted": True,
        }).json()["assessment_id"]
        buffer = BytesIO()
        Image.new("RGB", (2, 2), "white").save(buffer, format="PNG")
        upload = self.client.post(f"/api/v1/assessments/{assessment}/views/front/base64", headers=header, json={
            "filename": "front.png", "content_type": "image/png", "data_base64": base64.b64encode(buffer.getvalue()).decode(),
        })
        self.assertEqual(upload.status_code, 200, upload.text)
        self.assertTrue(upload.json()["received"])


if __name__ == "__main__":
    unittest.main()
