from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.models.user import User
from app.security.password import hash_password, verify_password


def get_user_by_email(
    db: Session,
    email: str,
) -> User | None:
    """
    Find a user by email address (case-insensitive).
    """
    normalized = email.strip().lower()
    return (
        db.query(User)
        .filter(func.lower(User.email) == normalized)
        .first()
    )


def get_user_by_phone(
    db: Session,
    phone: str,
) -> User | None:
    """
    Find a user by phone number.
    """

    return (
        db.query(User)
        .filter(User.phone == phone.strip())
        .first()
    )


def get_user_by_identifier(
    db: Session,
    identifier: str,
) -> User | None:
    """
    Find a user using either email (case-insensitive) or phone number.
    """
    cleaned = identifier.strip()
    return (
        db.query(User)
        .filter(
            or_(
                func.lower(User.email) == cleaned.lower(),
                User.phone == cleaned,
            )
        )
        .first()
    )


def create_user(
    db: Session,
    full_name: str,
    email: str,
    phone: str,
    password: str,
    role: str = "customer",
) -> User:
    """
    Create and persist a new user.
    """

    user = User(
        full_name=full_name.strip(),
        email=email.strip().lower(),
        phone=phone.strip(),
        password_hash=hash_password(password),
        role=role,
    )

    db.add(user)
    db.commit()
    db.refresh(user)

    return user


def authenticate_user(
    db: Session,
    identifier: str,
    password: str,
) -> User | None:
    """
    Authenticate a user using either email or phone number.
    """

    user = get_user_by_identifier(
        db,
        identifier,
    )

    if user is None:
        return None

    if not verify_password(
        password,
        user.password_hash,
    ):
        return None

    return user