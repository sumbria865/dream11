from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.config import get_settings
from app.database import connect_database, close_database
from app.routes.matches import router as matches_router
from app.routes.assistant import router as assistant_router
from app.routes.auth import router as auth_router

@asynccontextmanager
async def lifespan(app: FastAPI):
    await connect_database()
    yield
    await close_database()

settings = get_settings()
app = FastAPI(title="MatchMind API", version="1.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/api/health")
async def health():
    current_settings = get_settings()
    return {
        "status": "ok",
        "live_cricket": "sportmonks" if current_settings.sportmonks_api_token else "demo",
        "integrations": {
            "mongodb_configured": bool(current_settings.mongodb_uri),
            "gemini_configured": bool(current_settings.gemini_api_key),
            "email_configured": bool(current_settings.resend_api_key and current_settings.email_from),
            "sportmonks_configured": bool(current_settings.sportmonks_api_token),
        },
    }

app.include_router(matches_router, prefix="/api")
app.include_router(assistant_router, prefix="/api")
app.include_router(auth_router, prefix="/api")
