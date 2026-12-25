from datetime import datetime

from sqlalchemy import (
    DateTime,
    Float,
    ForeignKey,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


class BreakdownRequest(Base):
    """
    Represents a roadside breakdown assistance request.
    """

    __tablename__ = "breakdown_requests"

    id: Mapped[int] = mapped_column(
        primary_key=True,
        index=True,
    )

    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    vehicle_id: Mapped[int] = mapped_column(
        ForeignKey("vehicles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    provider_id: Mapped[int | None] = mapped_column(
        ForeignKey("providers.id"),
        nullable=True,
        index=True,
    )
    problem_type: Mapped[str] = mapped_column(
        String(100),
        nullable=False,
    )

    description: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    latitude: Mapped[float] = mapped_column(
        Float,
        nullable=False,
    )

    longitude: Mapped[float] = mapped_column(
        Float,
        nullable=False,
    )

    status: Mapped[str] = mapped_column(
        String(30),
        default="pending",
        nullable=False,
        index=True,
    )

    dispatch_score: Mapped[float | None] = mapped_column(
        Float,
        nullable=True,
    )

    dispatch_eta_minutes: Mapped[float | None] = mapped_column(
        Float,
        nullable=True,
    )

    dispatch_trust_score: Mapped[float | None] = mapped_column(
        Float,
        nullable=True,
    )

    dispatch_distance_km: Mapped[float | None] = mapped_column(
        Float,
        nullable=True,
    )

    dispatch_latency_ms: Mapped[float | None] = mapped_column(
        Float,
        nullable=True,
    )

    dispatch_road_env: Mapped[str | None] = mapped_column(
        String(20),
        nullable=True,
    )

    dispatch_weather: Mapped[str | None] = mapped_column(
        String(20),
        nullable=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=datetime.utcnow,
        nullable=False,
    )

    user = relationship(
        "User",
        backref="breakdown_requests",
    )

    vehicle = relationship(
        "Vehicle",
        backref="breakdown_requests",
    )

    provider = relationship(
        "Provider",
        backref="breakdown_requests",
    )