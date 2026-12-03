import httpx

from app.config import get_settings


async def send_email(to: str, subject: str, text: str) -> None:
    settings = get_settings()
    if not settings.resend_api_key or not settings.email_from:
        raise RuntimeError(
            "Email delivery is not configured. Set RESEND_API_KEY and EMAIL_FROM."
        )

    async with httpx.AsyncClient(timeout=15) as client:
        response = await client.post(
            "https://api.resend.com/emails",
            headers={
                "Authorization": f"Bearer {settings.resend_api_key}",
                "Content-Type": "application/json",
            },
            json={
                "from": settings.email_from,
                "to": [to],
                "subject": subject,
                "text": text,
            },
        )
        response.raise_for_status()
