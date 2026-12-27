import re
import threading
import time
from dataclasses import dataclass
from datetime import datetime
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError
from sqlalchemy.orm import Session

from app.config import settings
from app.database.dependencies import get_db
from app.models.provider import Provider
from app.models.user import User
from app.security.jwt import decode_access_token


@dataclass(frozen=True)
class CachedUser:
    id: int
    full_name: str
    email: str
    phone: str
    role: str
    created_at: datetime | None


_USER_CACHE_TTL_S = 30.0
_USER_CACHE_LOCK = threading.Lock()
_USER_CACHE: dict[int, tuple[CachedUser, float]] = {}


def invalidate_user_cache(user_id: int | None = None) -> None:
    with _USER_CACHE_LOCK:
        if user_id is None:
            _USER_CACHE.clear()
        else:
            _USER_CACHE.pop(user_id, None)


oauth2_scheme = OAuth2PasswordBearer(
    tokenUrl="/api/v1/auth/login",
)


def normalize_phone(phone: str | None) -> str:
    if not phone:
        return ""
    return re.sub(r"\s+", "", phone).strip()


def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> User:
    """
    Extract the JWT token, validate it, and return
    the authenticated user.
    """

    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={
            "WWW-Authenticate": "Bearer",
        },
    )

    try:
        payload = decode_access_token(token)

        user_id = payload.get("sub")

        if user_id is None:
            raise credentials_exception

        user_id = int(user_id)

    except (JWTError, ValueError, TypeError):
        raise credentials_exception

    now_ts = time.monotonic()
    with _USER_CACHE_LOCK:
        cached = _USER_CACHE.get(user_id)
        if cached and (now_ts - cached[1]) < _USER_CACHE_TTL_S:
            return cached[0]  # type: ignore[return-value]

    user = (
        db.query(User)
        .filter(User.id == user_id)
        .first()
    )

    if user is None:
        raise credentials_exception

    snapshot = CachedUser(
        id=user.id,
        full_name=user.full_name,
        email=user.email,
        phone=user.phone,
        role=user.role,
        created_at=user.created_at,
    )
    with _USER_CACHE_LOCK:
        if len(_USER_CACHE) > 512:
            _USER_CACHE.clear()
        _USER_CACHE[user_id] = (snapshot, now_ts)

    return snapshot  # type: ignore[return-value]


def require_roles(*allowed_roles: str):
    """
    Dependency factory restricting endpoint access to users having one of
    the specified roles.
    """

    normalized_allowed = {r.lower() for r in allowed_roles}

    def _checker(current_user: User = Depends(get_current_user)) -> User:
        role = (current_user.role or "customer").lower()
        if role not in normalized_allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Insufficient permissions for role '{role}'.",
            )
        if role == "admin":
            configured_admin = (settings.admin_email or "").strip().lower()
            if configured_admin and (current_user.email or "").strip().lower() != configured_admin:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Admin panel access is restricted exclusively to the authorized Admin account.",
                )
        return current_user

    return _checker


def is_provider_owned_by_user(
    db: Session,
    provider: Provider,
    user: User,
) -> bool:
    """
    Verify whether a mechanic user owns the given Provider record,
    backfilling provider.user_id on legacy phone-matched records.
    """
    if (user.role or "").lower() == "admin":
        return True

    if (user.role or "").lower() != "mechanic":
        return False

    if provider.user_id is not None:
        return provider.user_id == user.id

    user_phone = normalize_phone(user.phone)
    prov_phone = normalize_phone(provider.phone)
    if user_phone and prov_phone and (
        user_phone == prov_phone
        or (len(user_phone) >= 10 and len(prov_phone) >= 10 and user_phone[-10:] == prov_phone[-10:])
    ):
        provider.user_id = user.id
        db.commit()
        db.refresh(provider)
        return True

    return False


def assert_provider_access(
    db: Session,
    provider: Provider,
    user: User,
) -> Provider:
    """
    Enforce admin or owning mechanic permissions on a Provider resource.
    """
    if not is_provider_owned_by_user(db, provider, user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to manage this service provider.",
        )
    return provider
