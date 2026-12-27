import hashlib
from fastapi import HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.models.breakdown import BreakdownRequest
from app.models.provider import Provider
from app.schemas.breakdown import BreakdownDetailResponse, BreakdownStatus
from app.services.environment_detector import detect_environment
from app.services.gistall_engine import haversine_meters
from app.services.location_service import (
    dispatch_and_rank_providers,
    rank_providers,
)
from app.services.problem_mapping import get_required_service

ALLOWED_STATUS_TRANSITIONS = {
    BreakdownStatus.PENDING: {
        BreakdownStatus.SEARCHING,
        BreakdownStatus.CANCELLED,
    },

    BreakdownStatus.SEARCHING: {
        BreakdownStatus.PROVIDER_ASSIGNED,
        BreakdownStatus.CANCELLED,
    },

    BreakdownStatus.PROVIDER_ASSIGNED: {
        BreakdownStatus.PROVIDER_EN_ROUTE,
        BreakdownStatus.CANCELLED,
    },

    BreakdownStatus.PROVIDER_EN_ROUTE: {
        BreakdownStatus.ARRIVED,
        BreakdownStatus.CANCELLED,
    },

    BreakdownStatus.ARRIVED: {
        BreakdownStatus.IN_PROGRESS,
        BreakdownStatus.CANCELLED,
    },

    BreakdownStatus.IN_PROGRESS: {
        BreakdownStatus.COMPLETED,
    },

    BreakdownStatus.COMPLETED: set(),

    BreakdownStatus.CANCELLED: set(),
}


def create_breakdown(
    db: Session,
    user_id: int,
    vehicle_id: int,
    problem_type: str,
    description: str | None,
    latitude: float,
    longitude: float,
) -> BreakdownRequest:
    """
    Create a new breakdown request.
    """

    breakdown = BreakdownRequest(
        user_id=user_id,
        vehicle_id=vehicle_id,
        problem_type=problem_type,
        description=description,
        latitude=latitude,
        longitude=longitude,
        status="PENDING",
    )

    db.add(breakdown)
    db.commit()
    db.refresh(breakdown)

    return breakdown


def get_user_breakdowns(
    db: Session,
    user_id: int,
    limit: int | None = None,
) -> list[BreakdownRequest]:
    """
    Return all breakdown requests belonging to a user.
    """

    query = (
        db.query(BreakdownRequest)
        .options(
            joinedload(BreakdownRequest.user),
            joinedload(BreakdownRequest.vehicle),
            joinedload(BreakdownRequest.provider),
        )
        .filter(
            BreakdownRequest.user_id == user_id
        )
        .order_by(
            BreakdownRequest.id.desc()
        )
    )
    if limit is not None and limit > 0:
        query = query.limit(limit)
    return query.all()


def get_user_breakdown(
    db: Session,
    user_id: int,
    breakdown_id: int,
) -> BreakdownRequest | None:
    """
    Return one breakdown belonging to the authenticated user.
    """

    return (
        db.query(BreakdownRequest)
        .options(
            joinedload(BreakdownRequest.user),
            joinedload(BreakdownRequest.vehicle),
            joinedload(BreakdownRequest.provider),
        )
        .filter(
            BreakdownRequest.id == breakdown_id,
            BreakdownRequest.user_id == user_id,
        )
        .first()
    )


def get_breakdown_by_id(
    db: Session,
    breakdown_id: int,
) -> BreakdownRequest | None:
    """
    Return one breakdown with customer, vehicle, and provider loaded.
    """

    return (
        db.query(BreakdownRequest)
        .options(
            joinedload(BreakdownRequest.user),
            joinedload(BreakdownRequest.vehicle),
            joinedload(BreakdownRequest.provider),
        )
        .filter(BreakdownRequest.id == breakdown_id)
        .first()
    )


def get_all_breakdowns(db: Session, limit: int | None = None) -> list[BreakdownRequest]:
    """
    Return all breakdown requests for admin monitoring.
    """

    query = (
        db.query(BreakdownRequest)
        .options(
            joinedload(BreakdownRequest.user),
            joinedload(BreakdownRequest.vehicle),
            joinedload(BreakdownRequest.provider),
        )
        .order_by(BreakdownRequest.id.desc())
    )
    if limit is not None and limit > 0:
        query = query.limit(limit)
    return query.all()


def get_provider_breakdowns(
    db: Session,
    provider_id: int,
    limit: int | None = None,
) -> list[BreakdownRequest]:
    """
    Return breakdowns assigned to a provider as well as open pending/searching requests.
    """

    query = (
        db.query(BreakdownRequest)
        .options(
            joinedload(BreakdownRequest.user),
            joinedload(BreakdownRequest.vehicle),
            joinedload(BreakdownRequest.provider),
        )
        .filter(
            (BreakdownRequest.provider_id == provider_id)
            | (
                (BreakdownRequest.provider_id.is_(None))
                & (BreakdownRequest.status.in_(["PENDING", "SEARCHING"]))
            )
        )
        .order_by(BreakdownRequest.id.desc())
    )
    if limit is not None and limit > 0:
        query = query.limit(limit)
    return query.all()


def compute_outbox_checksum(
    client_outbox_id: str,
    vehicle_id: int,
    problem_type: str,
    latitude: float,
    longitude: float,
    client_created_at: str,
) -> str:
    """
    Compute canonical SHA-256 checksum matching the offline browser outbox queue.
    """
    canonical = (
        f"{client_outbox_id}|{vehicle_id}|{problem_type.strip().upper()}|"
        f"{latitude:.6f}|{longitude:.6f}|{client_created_at.strip()}"
    )
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def to_breakdown_detail(breakdown: BreakdownRequest) -> BreakdownDetailResponse:
    """
    Serialize a BreakdownRequest with customer, vehicle, and provider info.
    """

    return BreakdownDetailResponse(
        id=breakdown.id,
        user_id=breakdown.user_id,
        vehicle_id=breakdown.vehicle_id,
        provider_id=breakdown.provider_id,
        problem_type=breakdown.problem_type,
        description=breakdown.description,
        latitude=breakdown.latitude,
        longitude=breakdown.longitude,
        status=BreakdownStatus(breakdown.status.upper()),
        dispatch_score=breakdown.dispatch_score,
        dispatch_eta_minutes=breakdown.dispatch_eta_minutes,
        dispatch_trust_score=breakdown.dispatch_trust_score,
        dispatch_distance_km=breakdown.dispatch_distance_km,
        dispatch_latency_ms=breakdown.dispatch_latency_ms,
        dispatch_road_env=breakdown.dispatch_road_env,
        dispatch_weather=breakdown.dispatch_weather,
        arrival_distance_meters=breakdown.arrival_distance_meters,
        arrival_verified=bool(breakdown.arrival_verified),
        payment_status=breakdown.payment_status or "NONE",
        quoted_amount=breakdown.quoted_amount,
        quote_notes=breakdown.quote_notes,
        escrow_token=breakdown.escrow_token,
        dispute_reason=breakdown.dispute_reason,
        customer_rating=breakdown.customer_rating,
        customer_review=breakdown.customer_review,
        client_outbox_id=breakdown.client_outbox_id,
        created_at=breakdown.created_at,
        customer_name=breakdown.user.full_name if breakdown.user else None,
        customer_phone=breakdown.user.phone if breakdown.user else None,
        vehicle_make=breakdown.vehicle.make if breakdown.vehicle else None,
        vehicle_model=breakdown.vehicle.model if breakdown.vehicle else None,
        vehicle_registration=breakdown.vehicle.registration_number if breakdown.vehicle else None,
        provider_name=breakdown.provider.business_name if breakdown.provider else None,
        provider_phone=breakdown.provider.phone if breakdown.provider else None,
        provider_latitude=breakdown.provider.latitude if breakdown.provider else None,
        provider_longitude=breakdown.provider.longitude if breakdown.provider else None,
        provider_updated_at=breakdown.provider.updated_at if breakdown.provider else None,
    )


def update_breakdown_status(
    db: Session,
    breakdown: BreakdownRequest,
    new_status: str,
) -> BreakdownRequest:
    """
    Update breakdown status.
    """

    breakdown.status = new_status

    db.commit()
    db.refresh(breakdown)

    return breakdown


def delete_breakdown(
    db: Session,
    breakdown: BreakdownRequest,
) -> None:
    """
    Delete a breakdown request.
    """

    db.delete(breakdown)
    db.commit()
    
def find_nearby_providers_for_breakdown(
    db: Session,
    breakdown: BreakdownRequest,
    radius_km: float = 20.0,
    road_env: str = "auto",
    weather: str = "auto",
):
    service_type = get_required_service(breakdown.problem_type)

    if service_type is None:
        return [], 0.0, None

    return dispatch_and_rank_providers(
        db=db,
        latitude=breakdown.latitude,
        longitude=breakdown.longitude,
        radius_km=radius_km,
        service_type=service_type,
        road_env=road_env,
        weather=weather,
    )


def assign_best_provider(
    db: Session,
    breakdown: BreakdownRequest,
    radius_km: float = 20.0,
    provider_id: int | None = None,
    road_env: str = "auto",
    weather: str = "auto",
):
    if breakdown.status not in {"PENDING", "SEARCHING"}:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"Breakdown cannot be assigned "
                f"while status is {breakdown.status}"
            ),
        )

    if provider_id is not None:
        import time

        env_ctx = detect_environment(
            latitude=breakdown.latitude,
            longitude=breakdown.longitude,
            road_env_override=road_env,
            weather_override=weather,
        )
        t0 = time.perf_counter()
        provider = (
            db.query(Provider)
            .filter(Provider.id == provider_id)
            .first()
        )
        if provider is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Selected provider not found",
            )
        dist_m = haversine_meters(
            breakdown.latitude,
            breakdown.longitude,
            provider.latitude,
            provider.longitude,
        )
        evaluated = rank_providers(
            [(provider, dist_m)],
            target_latitude=breakdown.latitude,
            target_longitude=breakdown.longitude,
            radius_km=radius_km,
            road_env=env_ctx.road_env,
            weather=env_ctx.weather,
        )
        latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        winner = evaluated[0]

        breakdown.provider_id = provider.id
        breakdown.status = "PROVIDER_ASSIGNED"
        breakdown.dispatch_score = winner.utility_score
        breakdown.dispatch_eta_minutes = winner.eta_minutes
        breakdown.dispatch_trust_score = winner.bayesian_trust
        breakdown.dispatch_distance_km = round(winner.distance_meters / 1000.0, 3)
        breakdown.dispatch_latency_ms = latency_ms
        breakdown.dispatch_road_env = env_ctx.road_env
        breakdown.dispatch_weather = env_ctx.weather
        db.commit()
        db.refresh(breakdown)
        return breakdown, provider, winner.distance_meters, winner.utility_score

    service_type = get_required_service(breakdown.problem_type)

    if service_type is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"No provider service mapping found "
                f"for problem type: {breakdown.problem_type}"
            ),
        )

    ranked_providers, latency_ms, env_ctx = dispatch_and_rank_providers(
        db=db,
        latitude=breakdown.latitude,
        longitude=breakdown.longitude,
        radius_km=radius_km,
        service_type=service_type,
        road_env=road_env,
        weather=weather,
    )

    if not ranked_providers:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=(
                "No suitable available provider found "
                f"within {radius_km} km"
            ),
        )

    winner = ranked_providers[0]
    provider = winner.provider

    breakdown.provider_id = provider.id
    breakdown.status = "PROVIDER_ASSIGNED"
    breakdown.dispatch_score = winner.utility_score
    breakdown.dispatch_eta_minutes = winner.eta_minutes
    breakdown.dispatch_trust_score = winner.bayesian_trust
    breakdown.dispatch_distance_km = round(winner.distance_meters / 1000.0, 3)
    breakdown.dispatch_latency_ms = latency_ms
    breakdown.dispatch_road_env = env_ctx.road_env
    breakdown.dispatch_weather = env_ctx.weather

    db.commit()
    db.refresh(breakdown)

    return breakdown, provider, winner.distance_meters, winner.utility_score