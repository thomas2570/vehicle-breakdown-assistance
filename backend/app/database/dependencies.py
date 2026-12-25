from collections.abc import Generator

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.database.database import (
    DATABASE_CONFIG_ERROR,
    SessionLocal,
    ensure_database_ready,
)


def get_db() -> Generator[Session, None, None]:
    """
    Provide a database session to a FastAPI request.

    Ensures the target schema/tables are initialized once per process and closes
    the session automatically after the request finishes.
    """
    if SessionLocal is None or DATABASE_CONFIG_ERROR:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=DATABASE_CONFIG_ERROR
            or "Database is not configured. Set DATABASE_URL in environment variables.",
        )

    ensure_database_ready()
    db = SessionLocal()

    try:
        yield db
    finally:
        db.close()
