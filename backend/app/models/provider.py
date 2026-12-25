from datetime import datetime

from geoalchemy2 import Geography
from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base
from app.database.database import IS_SQLITE


class Provider(Base):
    __tablename__ = "providers"

    id: Mapped[int] = mapped_column(
        primary_key=True,
        index=True,
    )

    user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    business_name: Mapped[str] = mapped_column(
        String(150),
        nullable=False,
    )

    contact_name: Mapped[str] = mapped_column(
        String(100),
        nullable=False,
    )

    phone: Mapped[str] = mapped_column(
        String(20),
        unique=True,
        nullable=False,
        index=True,
    )

    service_type: Mapped[str] = mapped_column(
        String(50),
        nullable=False,
        index=True,
    )

    latitude: Mapped[float] = mapped_column(
        Float,
        nullable=False,
    )

    longitude: Mapped[float] = mapped_column(
        Float,
        nullable=False,
    )

    location = mapped_column(
        String(120)
        if IS_SQLITE
        else Geography(
            geometry_type="POINT",
            srid=4326,
            spatial_index=True,
        ),
        nullable=False,
    )

    geohash: Mapped[str | None] = mapped_column(
        String(12),
        nullable=True,
        index=True,
    )

    rating: Mapped[float] = mapped_column(
        Float,
        nullable=False,
        default=0.0,
    )

    completed_jobs: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        default=0,
    )

    bayesian_weighted_sum: Mapped[float] = mapped_column(
        Float,
        nullable=False,
        default=0.0,
    )

    bayesian_weight_total: Mapped[float] = mapped_column(
        Float,
        nullable=False,
        default=0.0,
    )

    last_trust_decay_at: Mapped[datetime | None] = mapped_column(
        DateTime,
        nullable=True,
    )

    is_available: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=True,
        index=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        default=datetime.utcnow,
        nullable=False,
    )

    updated_at: Mapped[datetime] = mapped_column(
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
        nullable=False,
    )