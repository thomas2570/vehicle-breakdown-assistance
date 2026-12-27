from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.database.dependencies import get_db
from app.schemas.auth import (
    TokenResponse,
    UserRegister,
    UserResponse,
)
from app.security.dependencies import get_current_user, require_roles
from app.security.jwt import create_access_token
from app.security.rate_limit import (
    check_login_rate_limits,
    clear_rate_limit,
    enforce_rate_limit,
    get_client_ip,
    record_auth_failure,
)
from app.services.provider_service import get_provider_for_user
from app.services.auth_service import (
    authenticate_user,
    create_user,
    get_user_by_email,
    get_user_by_phone,
)


router = APIRouter(
    prefix="/auth",
    tags=["Authentication"],
)


@router.post(
    "/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
)
def register(
    request: Request,
    user_data: UserRegister,
    db: Session = Depends(get_db),
):
    """
    Register a new customer or mechanic account cleanly with strict rate limits.
    """
    client_ip = get_client_ip(request)
    enforce_rate_limit(
        db,
        scope="register_ip",
        identifier=client_ip,
        max_requests=5,
        window_seconds=900,
        lockout_seconds=900,
        detail_prefix="Too many registration attempts from your network",
    )
    enforce_rate_limit(
        db,
        scope="register_email",
        identifier=user_data.email,
        max_requests=3,
        window_seconds=900,
        lockout_seconds=900,
        detail_prefix="Too many registration attempts with this email address",
    )
    enforce_rate_limit(
        db,
        scope="register_phone",
        identifier=user_data.phone,
        max_requests=3,
        window_seconds=900,
        lockout_seconds=900,
        detail_prefix="Too many registration attempts with this phone number",
    )

    existing_email = get_user_by_email(
        db,
        user_data.email,
    )

    if existing_email:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email is already registered",
        )

    existing_phone = get_user_by_phone(
        db,
        user_data.phone,
    )

    if existing_phone:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Phone number is already registered",
        )

    try:
        user = create_user(
            db=db,
            full_name=user_data.full_name,
            email=user_data.email,
            phone=user_data.phone,
            password=user_data.password,
            role="mechanic" if user_data.role == "mechanic" else "customer",
        )
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email or phone number is already registered",
        )

    return user


def _to_public_user_response(user) -> UserResponse:
    configured_admin = (settings.admin_email or "").strip().lower()
    if (
        configured_admin
        and (user.role or "").lower() == "admin"
        and (user.email or "").strip().lower() != configured_admin
    ):
        return UserResponse(
            id=user.id,
            full_name=user.full_name,
            email=user.email,
            phone=user.phone,
            role="customer",
            created_at=user.created_at,
        )
    return UserResponse.model_validate(user)


@router.post(
    "/login",
    response_model=TokenResponse,
)
def login(
    request: Request,
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
):
    """
    Login using email or phone number with brute-force IP & account lockouts.
    Returns access_token plus user profile and mechanic provider_id in one round trip.
    """
    client_ip = get_client_ip(request)
    identifier = (form_data.username or "").strip().lower()

    has_acct_bucket = check_login_rate_limits(
        db,
        client_ip=client_ip,
        identifier=identifier,
        ip_max_requests=20,
        ip_window_seconds=300,
        ip_lockout_seconds=600,
    )

    user = authenticate_user(
        db=db,
        identifier=form_data.username,
        password=form_data.password,
    )

    if user is None:
        record_auth_failure(
            db,
            scope="login_acct",
            identifier=identifier,
            max_failures=5,
            window_seconds=900,
            lockout_seconds=900,
            detail_prefix="Too many failed login attempts for this account",
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email/phone or password",
            headers={
                "WWW-Authenticate": "Bearer",
            },
        )

    if has_acct_bucket:
        clear_rate_limit(db, scope="login_acct", identifier=identifier)

    public_user = _to_public_user_response(user)
    provider_id: int | None = None
    if (public_user.role or "").lower() == "mechanic":
        provider = get_provider_for_user(db, user)
        if provider is not None:
            provider_id = provider.id

    token = create_access_token(
        subject=str(user.id),
    )

    return TokenResponse(
        access_token=token,
        token_type="bearer",
        user=public_user,
        provider_id=provider_id,
    )


@router.get(
    "/me",
    response_model=UserResponse,
)
def get_me(
    current_user=Depends(get_current_user),
):
    """
    Return the currently authenticated user.
    If ADMIN_EMAIL is configured, only that exact email retains admin role.
    """
    return _to_public_user_response(current_user)


@router.get(
    "/users",
    response_model=list[UserResponse],
)
def list_users(
    db: Session = Depends(get_db),
    current_user=Depends(require_roles("admin")),
):
    """
    Return all registered users for admin views.
    """
    from app.models.user import User

    return db.query(User).order_by(User.id.desc()).all()