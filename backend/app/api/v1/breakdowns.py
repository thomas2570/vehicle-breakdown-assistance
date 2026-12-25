import hmac

from fastapi import (
    APIRouter,
    Depends,
    Header,
    HTTPException,
    Query,
    status,
)
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.config import settings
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
from app.services.breakdown_service import (
    ALLOWED_STATUS_TRANSITIONS,
    assign_best_provider,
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
    payload: SmsDispatchRequest,
    x_sms_webhook_secret: str | None = Header(default=None),
    db: Session = Depends(get_db),
):
    """
    Internal endpoint invoked by the Next.js /api/sms/webhook route to create
    and auto-assign a breakdown request sent via offline SMS.
    """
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
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Return all breakdown requests belonging to
    the authenticated user.
    """

    breakdowns = get_user_breakdowns(
        db=db,
        user_id=current_user.id,
    )
    return [to_breakdown_detail(item) for item in breakdowns]


@router.get(
    "/all",
    response_model=list[BreakdownDetailResponse],
)
def list_all_breakdowns(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    """
    Return all breakdown requests across the platform (admin only).
    """

    return [to_breakdown_detail(item) for item in get_all_breakdowns(db)]


@router.get(
    "/provider/{provider_id}",
    response_model=list[BreakdownDetailResponse],
)
def list_provider_breakdowns(
    provider_id: int,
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
        for item in get_provider_breakdowns(db=db, provider_id=provider_id)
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
    (assigned mechanic owner or admin only).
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

    updated = update_breakdown_status(
        db=db,
        breakdown=breakdown,
        new_status=new_status.value,
    )
    if new_status == BreakdownStatus.COMPLETED:
        apply_verified_job_rating(assigned_provider, normalized_rating=1.0)
        db.commit()
        db.refresh(assigned_provider)

    return updated
