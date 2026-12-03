import base64
import binascii
import hashlib
import hmac
import json
import logging
import re
import secrets
import time
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field, field_validator
from pymongo.errors import DuplicateKeyError

from app.config import get_settings
from app.database import get_database
from app.services.email_service import send_email

router = APIRouter(prefix="/auth", tags=["authentication"])
logger = logging.getLogger(__name__)

SESSION_COOKIE = "matchmind_session"
SESSION_MAX_AGE = 60 * 60 * 24 * 7
PASSWORD_ITERATIONS = 600_000


class Credentials(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=10, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        normalized = value.strip().lower()
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", normalized):
            raise ValueError("Enter a valid email address.")
        return normalized


class AuthUser(BaseModel):
    id: str
    email: str
    created_at: datetime
    email_verified: bool = False
    verification_email_sent: bool = False


class EmailRequest(BaseModel):
    email: str = Field(min_length=3, max_length=254)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        normalized = value.strip().lower()
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", normalized):
            raise ValueError("Enter a valid email address.")
        return normalized


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=20, max_length=512)
    password: str = Field(min_length=10, max_length=128)


class TokenRequest(BaseModel):
    token: str = Field(min_length=20, max_length=512)


class EmailActionResponse(BaseModel):
    message: str


def _database():
    database = get_database()
    if database is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Account sign-in needs MongoDB. Configure MONGODB_URI and restart the backend.",
        )
    if not get_settings().auth_secret:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Account sign-in is not configured. Set AUTH_SECRET and restart the backend.",
        )
    return database


def _b64encode(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).rstrip(b"=").decode("ascii")


def _b64decode(value: str) -> bytes:
    return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))


def _hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), salt, PASSWORD_ITERATIONS
    )
    return f"pbkdf2_sha256${PASSWORD_ITERATIONS}${_b64encode(salt)}${_b64encode(digest)}"


def _verify_password(password: str, stored_hash: str) -> bool:
    try:
        scheme, iterations, salt, expected = stored_hash.split("$", 3)
        if scheme != "pbkdf2_sha256":
            return False
        actual = hashlib.pbkdf2_hmac(
            "sha256", password.encode("utf-8"), _b64decode(salt), int(iterations)
        )
        return hmac.compare_digest(actual, _b64decode(expected))
    except (ValueError, TypeError):
        return False


def _create_token(user_id: str, token_id: str, now: int | None = None) -> str:
    issued_at = int(time.time()) if now is None else now
    header = _b64encode(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode())
    payload = _b64encode(json.dumps({
        "sub": user_id,
        "jti": token_id,
        "iat": issued_at,
        "exp": issued_at + SESSION_MAX_AGE,
    }, separators=(",", ":")).encode())
    message = f"{header}.{payload}".encode("ascii")
    signature = hmac.new(
        get_settings().auth_secret.encode("utf-8"), message, hashlib.sha256
    ).digest()
    return f"{header}.{payload}.{_b64encode(signature)}"


def _decode_token(token: str) -> dict:
    try:
        header_part, payload_part, signature_part = token.split(".")
        header = json.loads(_b64decode(header_part))
        payload = json.loads(_b64decode(payload_part))
        if header != {"alg": "HS256", "typ": "JWT"}:
            raise ValueError("Unexpected token header")
        message = f"{header_part}.{payload_part}".encode("ascii")
        expected = hmac.new(
            get_settings().auth_secret.encode("utf-8"), message, hashlib.sha256
        ).digest()
        if not hmac.compare_digest(expected, _b64decode(signature_part)):
            raise ValueError("Invalid token signature")
        if not isinstance(payload.get("exp"), int) or payload["exp"] <= int(time.time()):
            raise ValueError("Expired token")
        if not isinstance(payload.get("sub"), str) or not isinstance(payload.get("jti"), str):
            raise ValueError("Invalid token claims")
        return payload
    except (ValueError, TypeError, KeyError, UnicodeError, binascii.Error):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Please sign in again.")


def _set_session_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key=SESSION_COOKIE,
        value=token,
        max_age=SESSION_MAX_AGE,
        httponly=True,
        secure=get_settings().auth_cookie_secure,
        samesite="lax",
        path="/api",
    )


def _clear_session_cookie(response: Response) -> None:
    response.delete_cookie(
        key=SESSION_COOKIE,
        httponly=True,
        secure=get_settings().auth_cookie_secure,
        samesite="lax",
        path="/api",
    )


async def _start_session(
    database,
    user: dict,
    response: Response,
    verification_email_sent: bool = False,
) -> AuthUser:
    token_id = uuid.uuid4().hex
    expires_at = datetime.now(timezone.utc) + timedelta(seconds=SESSION_MAX_AGE)
    await database.auth_sessions.insert_one({
        "token_id": token_id,
        "user_id": user["_id"],
        "expires_at": expires_at,
    })
    _set_session_cookie(response, _create_token(user["_id"], token_id))
    return AuthUser(
        id=user["_id"],
        email=user["email"],
        created_at=user["created_at"],
        email_verified=bool(user.get("email_verified", False)),
        verification_email_sent=verification_email_sent,
    )


async def require_authenticated_user(request: Request) -> AuthUser:
    database = _database()
    token = request.cookies.get(SESSION_COOKIE)
    if not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Sign in required.")
    claims = _decode_token(token)
    session = await database.auth_sessions.find_one({
        "token_id": claims["jti"],
        "user_id": claims["sub"],
    })
    if not session:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Please sign in again.")
    user = await database.users.find_one({"_id": claims["sub"]}, {"password_hash": 0})
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Please sign in again.")
    return AuthUser(
        id=user["_id"],
        email=user["email"],
        created_at=user["created_at"],
        email_verified=bool(user.get("email_verified", False)),
    )


@router.post("/register", response_model=AuthUser, status_code=status.HTTP_201_CREATED)
async def register(credentials: Credentials, response: Response):
    database = _database()
    user = {
        "_id": uuid.uuid4().hex,
        "email": credentials.email,
        "password_hash": await run_in_threadpool(_hash_password, credentials.password),
        "created_at": datetime.now(timezone.utc),
        "email_verified": False,
    }
    try:
        await database.users.insert_one(user)
    except DuplicateKeyError:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists. Try signing in instead.",
        )

    verification_token = secrets.token_urlsafe(32)
    verification_hash = hashlib.sha256(verification_token.encode("utf-8")).hexdigest()
    await database.users.update_one(
        {"_id": user["_id"]},
        {"$set": {
            "email_verification_token_hash": verification_hash,
            "email_verification_expires_at": datetime.now(timezone.utc) + timedelta(hours=24),
        }},
    )
    settings = get_settings()
    verify_url = f"{settings.public_app_url.rstrip('/')}/verify-email?token={verification_token}"
    email_sent = False
    try:
        await send_email(
            credentials.email,
            "Verify your MatchMind email",
            f"Verify your email address within 24 hours:\n{verify_url}",
        )
        email_sent = True
    except RuntimeError as exc:
        logger.warning("Verification email unavailable during registration: %s", exc)
    except Exception:
        logger.exception("Could not send verification email during registration")

    return await _start_session(database, user, response, email_sent)


@router.post("/login", response_model=AuthUser)
async def login(credentials: Credentials, response: Response):
    database = _database()
    user = await database.users.find_one({"email": credentials.email})
    password_hash = user["password_hash"] if user else await run_in_threadpool(
        _hash_password, "invalid-account-password"
    )
    password_matches = await run_in_threadpool(
        _verify_password, credentials.password, password_hash
    )
    if not user or not password_matches:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Email or password is incorrect.",
        )
    return await _start_session(database, user, response)


@router.post("/forgot-password", response_model=EmailActionResponse)
async def forgot_password(request: EmailRequest):
    database = _database()
    user = await database.users.find_one({"email": request.email})
    if user:
        token = secrets.token_urlsafe(32)
        token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
        expires_at = datetime.now(timezone.utc) + timedelta(minutes=30)
        await database.users.update_one(
            {"_id": user["_id"]},
            {"$set": {
                "password_reset_token_hash": token_hash,
                "password_reset_expires_at": expires_at,
            }},
        )
        settings = get_settings()
        reset_url = f"{settings.public_app_url.rstrip('/')}/reset-password?token={token}"
        try:
            await send_email(
                request.email,
                "Reset your MatchMind password",
                f"Reset your password within 30 minutes:\n{reset_url}",
            )
        except RuntimeError:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Password reset email is not configured on the server.",
            )
        except Exception:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Password reset email could not be sent.",
            )

    return EmailActionResponse(
        message="If an account exists for that email, password reset instructions have been sent."
    )


@router.post("/reset-password", response_model=EmailActionResponse)
async def reset_password(request: ResetPasswordRequest):
    database = _database()
    token_hash = hashlib.sha256(request.token.encode("utf-8")).hexdigest()
    user = await database.users.find_one({
        "password_reset_token_hash": token_hash,
        "password_reset_expires_at": {"$gt": datetime.now(timezone.utc)},
    })
    if not user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This reset link is invalid or has expired.",
        )

    password_hash = await run_in_threadpool(_hash_password, request.password)
    await database.users.update_one(
        {"_id": user["_id"]},
        {"$set": {"password_hash": password_hash}, "$unset": {
            "password_reset_token_hash": "",
            "password_reset_expires_at": "",
        }},
    )
    await database.auth_sessions.delete_many({"user_id": user["_id"]})
    return EmailActionResponse(message="Your password has been reset. Sign in with your new password.")


@router.post("/send-verification", response_model=EmailActionResponse)
async def send_verification(user: AuthUser = Depends(require_authenticated_user)):
    database = _database()
    account = await database.users.find_one({"_id": user.id})
    if not account:
        raise HTTPException(status_code=401, detail="Please sign in again.")
    if bool(account.get("email_verified", False)):
        return EmailActionResponse(message="This email address is already verified.")

    token = secrets.token_urlsafe(32)
    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    expires_at = datetime.now(timezone.utc) + timedelta(hours=24)
    await database.users.update_one(
        {"_id": user.id},
        {"$set": {
            "email_verification_token_hash": token_hash,
            "email_verification_expires_at": expires_at,
        }},
    )
    settings = get_settings()
    verify_url = f"{settings.public_app_url.rstrip('/')}/verify-email?token={token}"
    try:
        await send_email(
            user.email,
            "Verify your MatchMind email",
            f"Verify your email address within 24 hours:\n{verify_url}",
        )
    except Exception as exc:
        logger.exception("Could not send verification email: %s", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Verification email could not be sent. Check email configuration.",
        )
    return EmailActionResponse(message="Verification instructions have been sent.")


@router.post("/verify-email", response_model=EmailActionResponse)
async def verify_email(request: TokenRequest):
    database = _database()
    token_hash = hashlib.sha256(request.token.encode("utf-8")).hexdigest()
    user = await database.users.find_one({
        "email_verification_token_hash": token_hash,
        "email_verification_expires_at": {"$gt": datetime.now(timezone.utc)},
    })
    if not user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This verification link is invalid or has expired.",
        )
    await database.users.update_one(
        {"_id": user["_id"]},
        {"$set": {"email_verified": True}, "$unset": {
            "email_verification_token_hash": "",
            "email_verification_expires_at": "",
        }},
    )
    return EmailActionResponse(message="Your email address has been verified.")


@router.get("/me", response_model=AuthUser)
async def current_user(user: AuthUser = Depends(require_authenticated_user)):
    return user


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(request: Request, response: Response):
    database = _database()
    token = request.cookies.get(SESSION_COOKIE)
    if token:
        try:
            claims = _decode_token(token)
        except HTTPException:
            claims = None
        if claims:
            await database.auth_sessions.delete_one({"token_id": claims["jti"]})
    _clear_session_cookie(response)
    response.status_code = status.HTTP_204_NO_CONTENT
    return response
