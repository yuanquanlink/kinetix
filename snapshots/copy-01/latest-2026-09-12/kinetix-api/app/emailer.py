from __future__ import annotations

import os
import smtplib
from email.message import EmailMessage


def send_feedback_email(subject: str, body: str) -> str:
    host = os.getenv("KINETIX_SMTP_HOST", "smtp.qq.com")
    port = int(os.getenv("KINETIX_SMTP_PORT", "465"))
    username = os.getenv("KINETIX_SMTP_USERNAME", "")
    authorization_code = os.getenv("KINETIX_SMTP_AUTH_CODE", "")
    recipient = os.getenv("KINETIX_FEEDBACK_TO", "feedback@example.com")
    if not username or not authorization_code:
        return "not_configured"
    message = EmailMessage()
    message["From"] = username
    message["To"] = recipient
    message["Subject"] = subject[:120]
    message.set_content(body)
    try:
        if port == 465:
            with smtplib.SMTP_SSL(host, port, timeout=12) as client:
                client.login(username, authorization_code)
                client.send_message(message)
        else:
            with smtplib.SMTP(host, port, timeout=12) as client:
                client.starttls()
                client.login(username, authorization_code)
                client.send_message(message)
        return "sent"
    except (OSError, smtplib.SMTPException):
        return "failed"
