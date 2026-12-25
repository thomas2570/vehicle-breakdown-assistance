from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, status
from jose import JWTError, jwt

from app.config import settings


def _require_jwt_secret() -> str:
    secret = (settings.jwt_secret_key or "").strip()
    if not secret:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="JWT_SECRET_KEY is not configured. Add JWT_SECRET_KEY in environment variables.",
        )
    return secret


def create_access_token(
    subject: str,
) -> str:
    """
    Create a JWT access token for a user.
    """
    secret = _require_jwt_secret()
    expire = datetime.now(timezone.utc) + timedelta(
        minutes=settings.jwt_access_token_expire_minutes
    )

    payload = {
        "sub": subject,
        "exp": expire,
    }

    return jwt.encode(
        payload,
        secret,
        algorithm=settings.jwt_algorithm,
    )


def decode_access_token(token: str) -> dict:
    """
    Decode and validate a JWT token.

    Raises:
        JWTError: If token is invalid or expired.
    """
    secret = _require_jwt_secret()
    return jwt.decode(
        token,
        secret,
        algorithms=[settings.jwt_algorithm],
    )
