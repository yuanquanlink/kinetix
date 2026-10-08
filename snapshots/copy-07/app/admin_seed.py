from __future__ import annotations

import os
import sys
import uuid
from pathlib import Path

from .security import hash_password, now_iso
from .storage import connect, initialize


def main() -> int:
    env_file = Path(__file__).resolve().parents[1] / ".env"
    if env_file.exists():
        for raw_line in env_file.read_text(encoding="utf-8-sig").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            os.environ.setdefault(key.strip(), value.strip())
    username = os.getenv("KINETIX_BOOTSTRAP_ADMIN_USERNAME", "").lower().strip()
    password = os.getenv("KINETIX_BOOTSTRAP_ADMIN_PASSWORD", "")
    nickname = os.getenv("KINETIX_BOOTSTRAP_ADMIN_NICKNAME", "KINETIX 管理员").strip()
    if not username or len(password) < 8 or not any(c.isalpha() for c in password) or not any(c.isdigit() for c in password):
        print("Set KINETIX_BOOTSTRAP_ADMIN_USERNAME and a strong KINETIX_BOOTSTRAP_ADMIN_PASSWORD.", file=sys.stderr)
        return 2
    initialize()
    now = now_iso()
    with connect() as connection:
        existing = connection.execute("SELECT id FROM users WHERE username=?", (username,)).fetchone()
        if existing:
            connection.execute("UPDATE users SET nickname=?,password_hash=?,role='admin',updated_at=?,disabled_at=NULL,deleted_at=NULL WHERE id=?", (nickname, hash_password(password), now, existing["id"]))
            admin_id = existing["id"]
        else:
            admin_id = str(uuid.uuid4())
            connection.execute(
                """INSERT INTO users(id,username,nickname,password_hash,role,consent_version,consent_at,created_at,updated_at)
                   VALUES(?,?,?,?,?,?,?,?,?)""",
                (admin_id, username, nickname, hash_password(password), "admin", "admin-bootstrap-v1", now, now, now),
            )
    print(f"Admin ready: {username} ({admin_id})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
