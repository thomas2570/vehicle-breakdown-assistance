from datetime import datetime
from enum import Enum

from pydantic import BaseModel, ConfigDict, Field


class BreakdownStatus(str, Enum):
    PENDING = "PENDING"
    SEARCHING = "SEARCHING"
    PROVIDER_ASSIGNED = "PROVIDER_ASSIGNED"
    PROVIDER_EN_ROUTE = "PROVIDER_EN_ROUTE"
    ARRIVED = "ARRIVED"
    IN_PROGRESS = "IN_PROGRESS"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"


class PaymentStatus(str, Enum):
    NONE = "NONE"
    QUOTED = "QUOTED"
    AUTHORIZED = "AUTHORIZED"
    ARRIVED = "ARRIVED"
    CAPTURED = "CAPTURED"
    DISPUTED = "DISPUTED"


class BreakdownCreate(BaseModel):
    """
    Data required to create a breakdown request.
    """

    vehicle_id: int = Field(
        gt=0,
    )

    problem_type: str = Field(
        min_length=2,
        max_length=100,
    )

    description: str | None = Field(
        default=None,
        max_length=1000,
    )

    latitude: float = Field(
        ge=-90,
        le=90,
    )

    longitude: float = Field(
        ge=-180,
        le=180,
    )


class BreakdownStatusUpdate(BaseModel):
    """
    Request body for updating breakdown status.
    """

    status: BreakdownStatus


class BreakdownResponse(BaseModel):
    """
    Breakdown response returned to the client.
    """

    id: int
    user_id: int
    vehicle_id: int
    provider_id: int | None
    problem_type: str
    description: str | None
    latitude: float
    longitude: float
    status: BreakdownStatus
    dispatch_score: float | None = None
    dispatch_eta_minutes: float | None = None
    dispatch_trust_score: float | None = None
    dispatch_distance_km: float | None = None
    dispatch_latency_ms: float | None = None
    dispatch_road_env: str | None = None
    dispatch_weather: str | None = None
    arrival_distance_meters: float | None = None
    arrival_verified: bool = False
    payment_status: str = "NONE"
    quoted_amount: float | None = None
    quote_notes: str | None = None
    escrow_token: str | None = None
    dispute_reason: str | None = None
    customer_rating: int | None = None
    customer_review: str | None = None
    client_outbox_id: str | None = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class BreakdownDetailResponse(BreakdownResponse):
    """
    Enriched breakdown response with customer, vehicle, and provider details.
    """

    customer_name: str | None = None
    customer_phone: str | None = None
    vehicle_make: str | None = None
    vehicle_model: str | None = None
    vehicle_registration: str | None = None
    provider_name: str | None = None
    provider_phone: str | None = None
    provider_latitude: float | None = None
    provider_longitude: float | None = None
    provider_updated_at: datetime | None = None


class QuoteCreateRequest(BaseModel):
    amount: float = Field(gt=0, le=100000)
    notes: str | None = Field(default=None, max_length=300)


class DisputeCreateRequest(BaseModel):
    reason: str = Field(min_length=4, max_length=300)


class ServiceRatingRequest(BaseModel):
    stars: int = Field(ge=1, le=5)
    review: str | None = Field(default=None, max_length=400)


class OfflineSyncRequest(BaseModel):
    """
    Queued dead-zone breakdown request flushed in FIFO order when connectivity
    resumes, accompanied by client SHA-256 integrity checksum.
    """

    client_outbox_id: str = Field(min_length=8, max_length=64)
    vehicle_id: int = Field(gt=0)
    problem_type: str = Field(min_length=2, max_length=100)
    description: str | None = Field(default=None, max_length=1000)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    target_provider_id: int | None = None
    road_env: str = Field(default="auto", pattern="^(auto|urban|motorway|remote)$")
    weather: str = Field(default="auto", pattern="^(auto|clear|rain|fog)$")
    client_created_at: str = Field(min_length=10, max_length=64)
    checksum_sha256: str = Field(min_length=64, max_length=64)


class SmsDispatchRequest(BaseModel):
    """
    Payload from the SMS webhook gateway for offline dead-zone emergency dispatch.
    """

    from_phone: str = Field(min_length=7, max_length=30)
    registration_number: str = Field(min_length=3, max_length=30)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    problem_type: str = Field(min_length=2, max_length=100)


class SmsDispatchResponse(BaseModel):
    """
    Structured SMS dispatch outcome returned to Twilio webhook handler.
    """

    success: bool
    reason: str | None = None
    message: str
    breakdown_id: int | None = None
    status: BreakdownStatus | None = None
    customer_name: str | None = None
    assigned_provider_name: str | None = None
    assigned_provider_phone: str | None = None