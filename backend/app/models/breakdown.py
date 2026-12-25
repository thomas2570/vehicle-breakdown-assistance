from datetime import datetime

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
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

    arrival_distance_meters: Mapped[float | None] = mapped_column(
        Float,
        nullable=True,
    )

    arrival_verified: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default="false",
    )

    payment_status: Mapped[str] = mapped_column(
        String(20),
        nullable=False,
        default="NONE",
        server_default="NONE",
    )

    quoted_amount: Mapped[float | None] = mapped_column(
        Float,
        nullable=True,
    )

    quote_notes: Mapped[str | None] = mapped_column(
        String(300),
        nullable=True,
    )

    escrow_token: Mapped[str | None] = mapped_column(
        String(80),
        nullable=True,
    )

    dispute_reason: Mapped[str | None] = mapped_column(
        String(300),
        nullable=True,
    )

    customer_rating: Mapped[int | None] = mapped_column(
        Integer,
        nullable=True,
    )

    customer_review: Mapped[str | None] = mapped_column(
        String(400),
        nullable=True,
    )

    client_outbox_id: Mapped[str | None] = mapped_column(
        String(64),
        nullable=True,
        index=True,
    )

    checksum_sha256: Mapped[str | None] = mapped_column(
        String(64),
        nullable=True,
    )

    privacy_anonymized_at: Mapped[datetime | None] = mapped_column(
        DateTime,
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