import os
from functools import lru_cache
from dotenv import load_dotenv

load_dotenv()


class Settings:
    def __init__(self):
        self.gemini_api_key = os.getenv("GEMINI_API_KEY", "")
        self.gemini_model = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
        self.mongodb_uri = os.getenv("MONGODB_URI", "")
        self.mongodb_db = os.getenv("MONGODB_DB", "matchmind")
        self.sportmonks_api_token = os.getenv("SPORTMONKS_API_TOKEN", "").strip()
        self.sportmonks_cache_seconds = int(os.getenv("SPORTMONKS_CACHE_SECONDS", "15"))
        self.auth_secret = os.getenv("AUTH_SECRET", "")
        self.auth_cookie_secure = os.getenv("AUTH_COOKIE_SECURE", "false").lower() in {
            "1", "true", "yes"
        }
        self.resend_api_key = os.getenv("RESEND_API_KEY", "").strip()
        self.email_from = os.getenv("EMAIL_FROM", "").strip()
        self.public_app_url = os.getenv("PUBLIC_APP_URL", "http://localhost:5173").strip()

        self.allowed_origins = [
            origin.strip()
            for origin in os.getenv(
                "CORS_ORIGINS", "http://localhost:5173"
            ).split(",")
            if origin.strip()
        ]


@lru_cache
def get_settings():
    return Settings()