from datetime import datetime

from sqlalchemy import DateTime, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


class RateLimitEntry(Base):
    """
    Persistent sliding-window rate-limit & auth lockout bucket shared across
    serverless workers (PostgreSQL in production, SQLite in local dev).
    Keys are stored as scope + SHA-256 hashes (no raw PII stored).
    """

    __tablename__ = "rate_limit_entries"

    bucket_key: Mapped[str] = mapped_column(
        String(160),
        primary_key=True,
    )

    attempts: Mapped[int] = mapped_column(
        Integer,
        default=0,
        nullable=False,
    )

    window_started_at: Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
    )

    locked_until: Mapped[datetime | None] = mapped_column(
        DateTime,
        nullable=True,
        index=True,
    )
