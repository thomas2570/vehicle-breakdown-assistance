import asyncio
import hmac
import json
from datetime import datetime, timedelta

from fastapi import (
    APIRouter,
    Depends,
    Header,
    HTTPException,
    Query,
    Request,
    status,
)
from fastapi.responses import StreamingResponse
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.config import settings
from app.database.database import SessionLocal
from app.database.dependencies import get_db
from app.models.breakdown import BreakdownRequest
from app.models.user import User
from app.models.vehicle import Vehicle
from app.schemas.assignment import AssignmentAction, AssignmentActionRequest
from app.schemas.breakdown import (
    BreakdownCreate,
    BreakdownDetailResponse,
    BreakdownResponse,
    BreakdownStatus,
    BreakdownStatusUpdate,
    DisputeCreateRequest,
    OfflineSyncRequest,
    QuoteCreateRequest,
    ServiceRatingRequest,
    SmsDispatchRequest,
    SmsDispatchResponse,
)
from app.schemas.location import NearbyProviderResponse
from app.security.dependencies import (
    assert_provider_access,
    get_current_user,
    is_provider_owned_by_user,
    normalize_phone,
    require_roles,
)
from app.security.rate_limit import enforce_rate_limit, get_client_ip
from app.services.breakdown_service import (
    ALLOWED_STATUS_TRANSITIONS,
    assign_best_provider,
    compute_outbox_checksum,
    create_breakdown,
    delete_breakdown,
    find_nearby_providers_for_breakdown,
    get_all_breakdowns,
    get_breakdown_by_id,
    get_provider_breakdowns,
    get_user_breakdowns,
    to_breakdown_detail,
    update_breakdown_status,
)
from app.services.gistall_engine import apply_verified_job_rating
from app.services.location_service import to_nearby_provider_responses
from app.services.payment_service import (
    GEOFENCE_RADIUS_METERS,
    evaluate_quote_fairness,
    issue_escrow_token,
    sync_geofence_for_breakdown,
)
from app.services.provider_service import get_provider, get_provider_for_user
from app.services.vehicle_service import get_user_vehicle

router = APIRouter(
    prefix="/breakdowns",
    tags=["Breakdowns"],
)


def _get_customer_or_admin_breakdown(
    db: Session,
    breakdown_id: int,
    current_user: User,
) -> BreakdownRequest:
    breakdown = get_breakdown_by_id(db=db, breakdown_id=breakdown_id)
    if breakdown is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Breakdown request not found",
        )
    if (
        (current_user.role or "").lower() != "admin"
        and breakdown.user_id != current_user.id
    ):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Breakdown request not found",
        )
    return breakdown


def _find_active_duplicate_breakdown(
    db: Session,
    user_id: int,
    vehicle_id: int,
    problem_type: str,
    max_age_minutes: int | None = None,
) -> BreakdownRequest | None:
    """Return an existing open breakdown for the same user, vehicle, and issue."""
    query = db.query(BreakdownRequest).filter(
        BreakdownRequest.user_id == user_id,
        BreakdownRequest.vehicle_id == vehicle_id,
        BreakdownRequest.problem_type == problem_type.strip().upper(),
        BreakdownRequest.status.in_(("PENDING", "SEARCHING", "PROVIDER_ASSIGNED")),
    )
    if max_age_minutes is not None:
        cutoff = datetime.utcnow() - timedelta(minutes=max_age_minutes)
        query = query.filter(BreakdownRequest.created_at >= cutoff)
    return query.order_by(BreakdownRequest.id.desc()).first()


def _auto_close_duplicate_breakdowns(
    db: Session,
    accepted: BreakdownRequest,
) -> int:
    """
    Auto-cancel stale duplicate open requests for the same customer & vehicle
    whenever a mechanic accepts one job so ghost requests disappear from every
    mechanic's Active/New Requests feed immediately.
    """
    recent_cutoff = datetime.utcnow() - timedelta(hours=2)
    siblings = (
        db.query(BreakdownRequest)
        .filter(
            BreakdownRequest.id != accepted.id,
            BreakdownRequest.user_id == accepted.user_id,
            BreakdownRequest.vehicle_id == accepted.vehicle_id,
            BreakdownRequest.status.in_(("PENDING", "SEARCHING", "PROVIDER_ASSIGNED")),
            (
                (BreakdownRequest.problem_type == accepted.problem_type)
                | (BreakdownRequest.created_at >= recent_cutoff)
            ),
        )
        .all()
    )
    if not siblings:
        return 0

    note = f"[Auto-closed: duplicate superseded by accepted request #{accepted.id}]"
    for dup in siblings:
        dup.status = "CANCELLED"
        dup.provider_id = None
        if not dup.description or note not in dup.description:
            dup.description = f"{dup.description} {note}".strip() if dup.description else note
    return len(siblings)


@router.post(
    "/offline-sync",
    response_model=BreakdownDetailResponse,
    status_code=status.HTTP_200_OK,
)
def sync_offline_outbox_breakdown(
    payload: OfflineSyncRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Re-synchronize a queued offline dead-zone breakdown request in FIFO order.
    Verifies the SHA-256 payload checksum, enforces idempotency by client_outbox_id,
    and deduplicates repeated offline taps for the same active vehicle + problem.
    """
    enforce_rate_limit(
        db,
        scope="sos_sync",
        identifier=str(current_user.id),
        max_requests=10,
        window_seconds=300,
        lockout_seconds=300,
        detail_prefix="Too many offline sync requests",
    )
    expected_digest = compute_outbox_checksum(
        client_outbox_id=payload.client_outbox_id,
        vehicle_id=payload.vehicle_id,
        problem_type=payload.problem_type,
        latitude=payload.latitude,
        longitude=payload.longitude,
        client_created_at=payload.client_created_at,
    )
    if not hmac.compare_digest(payload.checksum_sha256.lower(), expected_digest):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Offline outbox checksum verification failed.",
        )

    existing = (
        db.query(BreakdownRequest)
        .filter(
            BreakdownRequest.user_id == current_user.id,
            BreakdownRequest.client_outbox_id == payload.client_outbox_id,
        )
        .first()
    )
    if existing is not None:
        return to_breakdown_detail(existing)

    # Deduplicate multiple offline taps for the exact same vehicle + active issue
    active_dup = _find_active_duplicate_breakdown(
        db=db,
        user_id=current_user.id,
        vehicle_id=payload.vehicle_id,
        problem_type=payload.problem_type,
    )
    if active_dup is not None:
        hydrated_dup = get_breakdown_by_id(db=db, breakdown_id=active_dup.id) or active_dup
        return to_breakdown_detail(hydrated_dup)

    vehicle = get_user_vehicle(
        db=db,
        user_id=current_user.id,
        vehicle_id=payload.vehicle_id,
    )
    if vehicle is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Vehicle not found",
        )

    note_prefix = f"[Queued Offline at {payload.client_created_at}]"
    merged_desc = (
        f"{payload.description.strip()} {note_prefix}"
        if payload.description and payload.description.strip()
        else note_prefix
    )

    breakdown = BreakdownRequest(
        user_id=current_user.id,
        vehicle_id=payload.vehicle_id,
        problem_type=payload.problem_type.strip().upper(),
        description=merged_desc,
        latitude=payload.latitude,
        longitude=payload.longitude,
        status="SEARCHING",
        client_outbox_id=payload.client_outbox_id,
        checksum_sha256=expected_digest,
    )
    db.add(breakdown)
    db.commit()
    db.refresh(breakdown)

    # If the user chose a workshop from the offline directory that is currently
    # unavailable/offline, fall back to broadcasting/auto-assigning an online mechanic.
    preferred_provider_id = payload.target_provider_id
    if preferred_provider_id is not None:
        picked = get_provider(db, preferred_provider_id)
        if picked is None or not picked.is_available:
            preferred_provider_id = None

    try:
        assign_best_provider(
            db=db,
            breakdown=breakdown,
            radius_km=100.0,
            provider_id=preferred_provider_id,
            road_env=payload.road_env,
            weather=payload.weather,
        )
    except HTTPException:
        # Leave in SEARCHING cleanly so all online mechanics see it immediately
        pass

    hydrated = get_breakdown_by_id(db=db, breakdown_id=breakdown.id) or breakdown
    return to_breakdown_detail(hydrated)


@router.post(
    "",
    response_model=BreakdownResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_breakdown_endpoint(
    breakdown_data: BreakdownCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Create a breakdown request for one of the
    authenticated user's vehicles.
    """
    enforce_rate_limit(
        db,
        scope="sos_create",
        identifier=str(current_user.id),
        max_requests=8,
        window_seconds=300,
        lockout_seconds=300,
        detail_prefix="Too many emergency requests in a short period",
    )

    vehicle = get_user_vehicle(
        db=db,
        user_id=current_user.id,
        vehicle_id=breakdown_data.vehicle_id,
    )

    if vehicle is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Vehicle not found",
        )

    dup_active = _find_active_duplicate_breakdown(
        db=db,
        user_id=current_user.id,
        vehicle_id=breakdown_data.vehicle_id,
        problem_type=breakdown_data.problem_type,
        max_age_minutes=5,
    )
    if dup_active is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"An active breakdown request (#{dup_active.id}) for this vehicle and issue is already open. Please check your dashboard.",
        )

    breakdown = create_breakdown(
        db=db,
        user_id=current_user.id,
        vehicle_id=breakdown_data.vehicle_id,
        problem_type=breakdown_data.problem_type,
        description=breakdown_data.description,
        latitude=breakdown_data.latitude,
        longitude=breakdown_data.longitude,
    )

    return breakdown


@router.post(
    "/sms-dispatch",
    response_model=SmsDispatchResponse,
)
def sms_emergency_dispatch(
    request: Request,
    payload: SmsDispatchRequest,
    x_sms_webhook_secret: str | None = Header(default=None),
    db: Session = Depends(get_db),
):
    """
    Internal endpoint invoked by the Next.js /api/sms/webhook route to create
    and auto-assign a breakdown request sent via offline SMS.
    """
    enforce_rate_limit(
        db,
        scope="sms_webhook",
        identifier=get_client_ip(request),
        max_requests=20,
        window_seconds=300,
        lockout_seconds=300,
        detail_prefix="Too many SMS webhook dispatches",
    )
    expected_secret = (
        settings.sms_webhook_secret or settings.jwt_secret_key or ""
    ).strip()
    if not expected_secret:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Webhook secret is not configured on the server.",
        )

    if not x_sms_webhook_secret or not hmac.compare_digest(
        x_sms_webhook_secret.strip(), expected_secret
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid webhook secret",
        )

    norm_from = normalize_phone(payload.from_phone)
    user = None
    for candidate in db.query(User).all():
        cand_phone = normalize_phone(candidate.phone)
        if cand_phone and (
            cand_phone == norm_from
            or (
                len(cand_phone) >= 10
                and len(norm_from) >= 10
                and cand_phone[-10:] == norm_from[-10:]
            )
        ):
            user = candidate
            break

    if user is None:
        return SmsDispatchResponse(
            success=False,
            reason="unregistered_number",
            message="Unregistered number. Please register on RescueRoad first to use Offline SMS Dispatch.",
        )

    reg_clean = payload.registration_number.strip().upper()
    vehicle = (
        db.query(Vehicle)
        .filter(
            Vehicle.user_id == user.id,
            func.upper(Vehicle.registration_number) == reg_clean,
        )
        .first()
    )

    if vehicle is None:
        return SmsDispatchResponse(
            success=False,
            reason="vehicle_not_found",
            customer_name=user.full_name,
            message=f"Vehicle {reg_clean} was not found in your registered garage.",
        )

    breakdown = create_breakdown(
        db=db,
        user_id=user.id,
        vehicle_id=vehicle.id,
        problem_type=payload.problem_type.strip().upper(),
        description="Created via Offline SMS Emergency Gateway",
        latitude=payload.latitude,
        longitude=payload.longitude,
    )
    breakdown = update_breakdown_status(db=db, breakdown=breakdown, new_status="SEARCHING")

    assigned_provider_name = None
    assigned_provider_phone = None
    try:
        breakdown, provider, _dist, _score = assign_best_provider(
            db=db,
            breakdown=breakdown,
            radius_km=50.0,
        )
        assigned_provider_name = provider.business_name
        assigned_provider_phone = provider.phone
        msg = (
            f"RescueRoad Alert: Request #{breakdown.id} created via Offline SMS. "
            f"Assigned to {provider.business_name} ({provider.phone})."
        )
    except HTTPException:
        msg = (
            f"RescueRoad Alert: Request #{breakdown.id} received via Offline SMS. "
            f"Searching for the nearest available mechanic now."
        )

    return SmsDispatchResponse(
        success=True,
        breakdown_id=breakdown.id,
        status=BreakdownStatus(breakdown.status.upper()),
        customer_name=user.full_name,
        assigned_provider_name=assigned_provider_name,
        assigned_provider_phone=assigned_provider_phone,
        message=msg,
    )


@router.get(
    "",
    response_model=list[BreakdownDetailResponse],
)
def get_my_breakdowns(
    limit: int | None = Query(default=None, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Return breakdown requests belonging to the authenticated user.
    """

    breakdowns = get_user_breakdowns(
        db=db,
        user_id=current_user.id,
        limit=limit,
    )
    return [to_breakdown_detail(item) for item in breakdowns]


@router.get(
    "/all",
    response_model=list[BreakdownDetailResponse],
)
def list_all_breakdowns(
    limit: int | None = Query(default=None, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    """
    Return breakdown requests across the platform (admin only).
    """

    return [to_breakdown_detail(item) for item in get_all_breakdowns(db, limit=limit)]


@router.get(
    "/provider/{provider_id}",
    response_model=list[BreakdownDetailResponse],
)
def list_provider_breakdowns(
    provider_id: int,
    limit: int | None = Query(default=None, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("mechanic", "admin")),
):
    """
    Return breakdowns assigned to a provider plus open pending/searching requests
    (admin or owning mechanic only).
    """
    provider = get_provider(db, provider_id)
    if provider is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Provider not found",
        )
    assert_provider_access(db, provider, current_user)

    return [
        to_breakdown_detail(item)
        for item in get_provider_breakdowns(db=db, provider_id=provider_id, limit=limit)
    ]


@router.get(
    "/{breakdown_id}",
    response_model=BreakdownDetailResponse,
)
def get_breakdown(
    breakdown_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Get one breakdown belonging to the authenticated customer, assigned mechanic, or admin.
    """
    breakdown = get_breakdown_by_id(db=db, breakdown_id=breakdown_id)
    if breakdown is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Breakdown request not found",
        )

    role = (current_user.role or "customer").lower()
    is_owner = breakdown.user_id == current_user.id
    is_assigned_mechanic = (
        role == "mechanic"
        and breakdown.provider is not None
        and is_provider_owned_by_user(db, breakdown.provider, current_user)
    )

    if role != "admin" and not is_owner and not is_assigned_mechanic:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Breakdown request not found",
        )

    return to_breakdown_detail(breakdown)


@router.patch(
    "/{breakdown_id}/status",
    response_model=BreakdownResponse,
)
def update_status(
    breakdown_id: int,
    status_data: BreakdownStatusUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Update the status of a breakdown request (customer owner or admin).
    """

    breakdown = _get_customer_or_admin_breakdown(
        db=db,
        breakdown_id=breakdown_id,
        current_user=current_user,
    )

    current_status = BreakdownStatus(
        breakdown.status.upper()
    )

    new_status = status_data.status

    allowed_next_statuses = (
        ALLOWED_STATUS_TRANSITIONS.get(
            current_status,
            set(),
        )
    )

    if new_status not in allowed_next_statuses:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "message": "Invalid status transition",
                "current_status": current_status.value,
                "allowed_next_statuses": [
                    item.value
                    for item in allowed_next_statuses
                ],
            },
        )

    return update_breakdown_status(
        db=db,
        breakdown=breakdown,
        new_status=new_status.value,
    )


@router.delete(
    "/{breakdown_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def cancel_breakdown(
    breakdown_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Cancel/delete a breakdown request (customer owner or admin).
    """

    breakdown = _get_customer_or_admin_breakdown(
        db=db,
        breakdown_id=breakdown_id,
        current_user=current_user,
    )

    if BreakdownStatus.CANCELLED not in ALLOWED_STATUS_TRANSITIONS.get(
        BreakdownStatus(breakdown.status.upper()),
        set(),
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Breakdown cannot be cancelled "
                f"from status '{breakdown.status}'"
            ),
        )

    delete_breakdown(
        db=db,
        breakdown=breakdown,
    )

    return None


@router.get(
    "/{breakdown_id}/nearby-providers",
    response_model=list[NearbyProviderResponse],
)
def nearby_providers_for_breakdown(
    breakdown_id: int,
    radius_km: float = Query(
        default=20.0,
        gt=0,
        le=100,
    ),
    road_env: str = Query(
        default="auto",
        pattern="^(auto|urban|motorway|remote)$",
    ),
    weather: str = Query(
        default="auto",
        pattern="^(auto|clear|rain|fog)$",
    ),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    breakdown = _get_customer_or_admin_breakdown(
        db=db,
        breakdown_id=breakdown_id,
        current_user=current_user,
    )

    ranked, latency_ms, env_ctx = find_nearby_providers_for_breakdown(
        db=db,
        breakdown=breakdown,
        radius_km=radius_km,
        road_env=road_env,
        weather=weather,
    )

    return to_nearby_provider_responses(
        ranked,
        latency_ms=latency_ms,
        env_ctx=env_ctx,
    )


@router.post(
    "/{breakdown_id}/assign-provider",
    response_model=BreakdownResponse,
)
def assign_provider(
    breakdown_id: int,
    radius_km: float = Query(
        default=20.0,
        gt=0,
        le=100,
    ),
    provider_id: int | None = Query(default=None),
    road_env: str = Query(
        default="auto",
        pattern="^(auto|urban|motorway|remote)$",
    ),
    weather: str = Query(
        default="auto",
        pattern="^(auto|clear|rain|fog)$",
    ),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    breakdown = _get_customer_or_admin_breakdown(
        db=db,
        breakdown_id=breakdown_id,
        current_user=current_user,
    )

    breakdown, provider, distance, score = assign_best_provider(
        db=db,
        breakdown=breakdown,
        radius_km=radius_km,
        provider_id=provider_id,
        road_env=road_env,
        weather=weather,
    )

    return breakdown


@router.patch(
    "/{breakdown_id}/provider-response",
    response_model=BreakdownResponse,
)
def provider_response(
    breakdown_id: int,
    data: AssignmentActionRequest,
    provider_id: int | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("mechanic", "admin")),
):
    """
    Allow a verified mechanic (owning the target/assigned provider) or admin
    to accept or decline a breakdown request.
    """
    breakdown = (
        db.query(BreakdownRequest)
        .filter(BreakdownRequest.id == breakdown_id)
        .first()
    )

    if breakdown is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Breakdown not found",
        )

    role = (current_user.role or "").lower()
    acting_provider_id = provider_id

    if role == "mechanic":
        my_provider = get_provider_for_user(db, current_user)
        if my_provider is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Create a service provider profile before accepting jobs.",
            )
        if acting_provider_id is not None and acting_provider_id != my_provider.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Cannot act on behalf of another mechanic provider.",
            )
        acting_provider_id = my_provider.id

    if data.action == AssignmentAction.ACCEPT:
        if breakdown.status in {"PENDING", "SEARCHING"}:
            if acting_provider_id is None:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="provider_id is required to accept an unassigned request",
                )
            breakdown.provider_id = acting_provider_id
            breakdown.status = "PROVIDER_EN_ROUTE"
        elif breakdown.status == "PROVIDER_ASSIGNED" and breakdown.provider_id is not None:
            if role == "mechanic" and breakdown.provider_id != acting_provider_id:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="This request is assigned to another mechanic.",
                )
            breakdown.status = "PROVIDER_EN_ROUTE"
        else:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Provider cannot accept this breakdown",
            )

        if breakdown.provider_id is not None:
            prov_obj = get_provider(db, breakdown.provider_id)
            if prov_obj is not None:
                sync_geofence_for_breakdown(breakdown, prov_obj)

        _auto_close_duplicate_breakdowns(db, breakdown)

    elif data.action == AssignmentAction.REJECT:
        if breakdown.status != "PROVIDER_ASSIGNED":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Provider cannot reject this breakdown",
            )
        if role == "mechanic" and breakdown.provider_id != acting_provider_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="This request is assigned to another mechanic.",
            )

        breakdown.provider_id = None
        breakdown.status = "SEARCHING"

    db.commit()
    db.refresh(breakdown)

    return breakdown


@router.patch(
    "/{breakdown_id}/provider-status",
    response_model=BreakdownResponse,
)
def update_provider_breakdown_status(
    breakdown_id: int,
    status_data: BreakdownStatusUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("mechanic", "admin")),
):
    """
    Update the status of an assigned breakdown from the provider dashboard
    (assigned mechanic owner or admin only). Enforces 50 m geofence on ARRIVED.
    """

    breakdown = (
        db.query(BreakdownRequest)
        .filter(
            BreakdownRequest.id == breakdown_id,
            BreakdownRequest.provider_id.isnot(None),
        )
        .first()
    )

    if breakdown is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Assigned breakdown not found",
        )

    assigned_provider = get_provider(db, breakdown.provider_id)
    if assigned_provider is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Assigned provider not found",
        )

    assert_provider_access(db, assigned_provider, current_user)

    current_status = BreakdownStatus(breakdown.status.upper())
    new_status = status_data.status
    allowed_next = ALLOWED_STATUS_TRANSITIONS.get(current_status, set())

    if new_status not in allowed_next:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "message": "Invalid status transition",
                "current_status": current_status.value,
                "allowed_next_statuses": [item.value for item in allowed_next],
            },
        )

    if new_status == BreakdownStatus.ARRIVED:
        dist_m = sync_geofence_for_breakdown(breakdown, assigned_provider)
        if dist_m > GEOFENCE_RADIUS_METERS and (current_user.role or "").lower() != "admin":
            db.commit()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    f"Arrival verification requires being within {int(GEOFENCE_RADIUS_METERS)} m "
                    f"of the breakdown location (currently {round(dist_m)} m away). "
                    "Move closer or use 'Simulate Drive Step Closer'."
                ),
            )
        breakdown.arrival_verified = True
        if breakdown.payment_status == "AUTHORIZED":
            breakdown.payment_status = "ARRIVED"

    updated = update_breakdown_status(
        db=db,
        breakdown=breakdown,
        new_status=new_status.value,
    )
    return updated


@router.post(
    "/{breakdown_id}/quote",
    response_model=BreakdownDetailResponse,
)
def submit_service_quote(
    breakdown_id: int,
    payload: QuoteCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("mechanic", "admin")),
):
    """
    Mechanic submits an upfront service quote guarded by 3-sigma regional outlier
    price protection (GISTALL Section IV-D & IX-B).
    """
    breakdown = get_breakdown_by_id(db=db, breakdown_id=breakdown_id)
    if breakdown is None or breakdown.provider is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Assigned breakdown not found",
        )

    assert_provider_access(db, breakdown.provider, current_user)

    if breakdown.status in {"COMPLETED", "CANCELLED"}:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot submit a quote for a closed request.",
        )

    if breakdown.payment_status not in {"NONE", "QUOTED"}:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Quote cannot be modified once payment is {breakdown.payment_status}.",
        )

    is_fair, _median, max_allowed = evaluate_quote_fairness(
        db=db,
        problem_type=breakdown.problem_type,
        proposed_amount=payload.amount,
    )
    if not is_fair:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=(
                f"Quoted amount ₹{round(payload.amount)} exceeds the fair regional ceiling "
                f"of ₹{round(max_allowed)} for this service. Please enter an approved transparent rate."
            ),
        )

    breakdown.quoted_amount = round(payload.amount, 2)
    breakdown.quote_notes = payload.notes.strip() if payload.notes else None
    breakdown.payment_status = "QUOTED"
    db.commit()
    db.refresh(breakdown)
    return to_breakdown_detail(breakdown)


@router.post(
    "/{breakdown_id}/authorize-payment",
    response_model=BreakdownDetailResponse,
)
def authorize_escrow_payment(
    breakdown_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Customer authorizes a protected escrow hold for the mechanic's quote.
    Funds stay locked until geofenced arrival AND confirmed repair completion.
    """
    breakdown = _get_customer_or_admin_breakdown(
        db=db,
        breakdown_id=breakdown_id,
        current_user=current_user,
    )

    if breakdown.payment_status != "QUOTED" or breakdown.quoted_amount is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="No active quote is waiting for authorization.",
        )

    breakdown.escrow_token = issue_escrow_token()
    breakdown.payment_status = "ARRIVED" if breakdown.arrival_verified else "AUTHORIZED"
    db.commit()
    db.refresh(breakdown)
    return to_breakdown_detail(breakdown)


@router.post(
    "/{breakdown_id}/capture-payment",
    response_model=BreakdownDetailResponse,
)
def capture_escrow_payment(
    breakdown_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Customer confirms repair completion and releases locked escrow funds.
    Requires both COMPLETED job status and verified 50 m geofence arrival.
    """
    breakdown = _get_customer_or_admin_breakdown(
        db=db,
        breakdown_id=breakdown_id,
        current_user=current_user,
    )

    if breakdown.status != "COMPLETED":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Payment can only be released after the mechanic marks the repair completed.",
        )

    if not breakdown.arrival_verified:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot release payment without verified mechanic arrival within 50 m.",
        )

    if breakdown.payment_status not in {"AUTHORIZED", "ARRIVED"}:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Payment cannot be captured from state '{breakdown.payment_status}'.",
        )

    breakdown.payment_status = "CAPTURED"
    db.commit()
    db.refresh(breakdown)
    return to_breakdown_detail(breakdown)


@router.post(
    "/{breakdown_id}/dispute-payment",
    response_model=BreakdownDetailResponse,
)
def dispute_payment(
    breakdown_id: int,
    payload: DisputeCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Customer opens a protected billing or service dispute, freezing escrow release.
    """
    breakdown = _get_customer_or_admin_breakdown(
        db=db,
        breakdown_id=breakdown_id,
        current_user=current_user,
    )

    if breakdown.payment_status not in {"QUOTED", "AUTHORIZED", "ARRIVED", "CAPTURED"}:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="There is no active quote or payment to dispute.",
        )

    breakdown.payment_status = "DISPUTED"
    breakdown.dispute_reason = payload.reason.strip()
    db.commit()
    db.refresh(breakdown)
    return to_breakdown_detail(breakdown)


@router.post(
    "/{breakdown_id}/rate",
    response_model=BreakdownDetailResponse,
)
def rate_completed_service(
    breakdown_id: int,
    payload: ServiceRatingRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Customer submits a verified post-service star rating (1-5), updating the
    mechanic's time-decayed Laplace-smoothed Bayesian reliability score.
    """
    breakdown = _get_customer_or_admin_breakdown(
        db=db,
        breakdown_id=breakdown_id,
        current_user=current_user,
    )

    if breakdown.status != "COMPLETED" or breakdown.provider is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Service can only be rated once completed by an assigned mechanic.",
        )

    if breakdown.customer_rating is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You have already rated this service.",
        )

    breakdown.customer_rating = payload.stars
    breakdown.customer_review = payload.review.strip() if payload.review else None

    apply_verified_job_rating(
        breakdown.provider,
        normalized_rating=payload.stars / 5.0,
    )

    db.commit()
    db.refresh(breakdown)
    return to_breakdown_detail(breakdown)


@router.get("/{breakdown_id}/stream")
async def stream_breakdown_updates(
    breakdown_id: int,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Real-time Server-Sent Events (SSE) stream pushing live mechanic coordinates,
    50 m geofence arrival state, and escrow/status transitions cleanly.
    """
    breakdown = get_breakdown_by_id(db=db, breakdown_id=breakdown_id)
    if breakdown is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Breakdown request not found",
        )
    role = (current_user.role or "customer").lower()
    is_owner = breakdown.user_id == current_user.id
    is_assigned_mechanic = (
        role == "mechanic"
        and breakdown.provider is not None
        and is_provider_owned_by_user(db, breakdown.provider, current_user)
    )
    if role != "admin" and not is_owner and not is_assigned_mechanic:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Breakdown request not found",
        )

    async def event_generator():
        last_signature: str | None = None
        for _tick in range(8):
            if await request.is_disconnected():
                break
            if SessionLocal is None:
                break
            tick_db = SessionLocal()
            try:
                item = get_breakdown_by_id(db=tick_db, breakdown_id=breakdown_id)
                if item is None:
                    break
                payload = to_breakdown_detail(item).model_dump(mode="json")
                sig = json.dumps(payload, sort_keys=True)
                if sig != last_signature:
                    last_signature = sig
                    yield f"data: {sig}\n\n"
                if (item.status or "").upper() in ("COMPLETED", "CANCELLED"):
                    break
            finally:
                tick_db.close()
            await asyncio.sleep(2.0)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
