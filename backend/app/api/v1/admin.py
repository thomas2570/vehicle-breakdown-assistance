from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app.database.dependencies import get_db
from app.models.breakdown import BreakdownRequest
from app.models.provider import Provider
from app.models.user import User
from app.schemas.admin import (
    AdminDisputeResolutionRequest,
    AdminEvaluationResponse,
    AdminOverviewResponse,
    AdminRecentActivityItem,
    AdminUserRoleUpdate,
    PrivacyCleanupResponse,
)
from app.schemas.auth import UserResponse
from app.schemas.breakdown import BreakdownDetailResponse
from app.security.dependencies import invalidate_user_cache, require_roles
from app.services.breakdown_service import to_breakdown_detail
from app.services.evaluation_service import (
    build_admin_evaluation,
    execute_dpdp_privacy_cleanup,
)

router = APIRouter(
    prefix="/admin",
    tags=["Admin Evaluation"],
)


@router.get(
    "/overview",
    response_model=AdminOverviewResponse,
)
def get_admin_overview(
    db: Session = Depends(get_db),
    current_user=Depends(require_roles("admin")),
):
    """
    Single lightweight aggregated query powering Admin Headquarters overview.
    Replaces 3 full-table fetches to minimize DB roundtrips.
    """
    role_rows = (
        db.query(func.lower(User.role), func.count(User.id))
        .group_by(func.lower(User.role))
        .all()
    )
    role_counts = {r or "customer": int(c) for r, c in role_rows}
    customers_count = role_counts.get("customer", 0)
    mechanics_count = role_counts.get("mechanic", 0)
    admins_count = role_counts.get("admin", 0)
    total_users = sum(role_counts.values())

    total_providers = db.query(func.count(Provider.id)).scalar() or 0
    online_providers = (
        db.query(func.count(Provider.id))
        .filter(Provider.is_available.is_(True))
        .scalar()
        or 0
    )
    avg_rating_raw = (
        db.query(func.avg(Provider.rating))
        .filter(Provider.rating > 0)
        .scalar()
    )
    avg_fleet_rating = round(float(avg_rating_raw), 1) if avg_rating_raw else None

    active_statuses = (
        "PENDING",
        "SEARCHING",
        "PROVIDER_ASSIGNED",
        "PROVIDER_EN_ROUTE",
        "ARRIVED",
        "IN_PROGRESS",
    )
    active_jobs_count = (
        db.query(func.count(BreakdownRequest.id))
        .filter(func.upper(BreakdownRequest.status).in_(active_statuses))
        .scalar()
        or 0
    )
    completed_jobs_count = (
        db.query(func.count(BreakdownRequest.id))
        .filter(func.upper(BreakdownRequest.status) == "COMPLETED")
        .scalar()
        or 0
    )
    offline_synced_count = (
        db.query(func.count(BreakdownRequest.id))
        .filter(BreakdownRequest.client_outbox_id.isnot(None))
        .scalar()
        or 0
    )
    disputed_count = (
        db.query(func.count(BreakdownRequest.id))
        .filter(func.upper(BreakdownRequest.payment_status) == "DISPUTED")
        .scalar()
        or 0
    )

    recent_rows = (
        db.query(BreakdownRequest)
        .options(
            joinedload(BreakdownRequest.user),
            joinedload(BreakdownRequest.vehicle),
            joinedload(BreakdownRequest.provider),
        )
        .order_by(BreakdownRequest.id.desc())
        .limit(6)
        .all()
    )

    recent_requests = [
        AdminRecentActivityItem(
            id=r.id,
            problem_type=r.problem_type,
            status=(r.status or "PENDING").upper(),
            customer_name=r.user.full_name if r.user else None,
            provider_name=r.provider.business_name if r.provider else None,
            vehicle_registration=r.vehicle.registration_number if r.vehicle else None,
            quoted_amount=r.quoted_amount,
            payment_status=r.payment_status or "NONE",
            created_at=r.created_at,
        )
        for r in recent_rows
    ]

    return AdminOverviewResponse(
        total_users=total_users,
        customers_count=customers_count,
        mechanics_count=mechanics_count,
        admins_count=admins_count,
        total_providers=int(total_providers),
        online_providers=int(online_providers),
        avg_fleet_rating=avg_fleet_rating,
        active_jobs_count=int(active_jobs_count),
        completed_jobs_count=int(completed_jobs_count),
        offline_synced_count=int(offline_synced_count),
        disputed_count=int(disputed_count),
        recent_requests=recent_requests,
    )


@router.get(
    "/evaluation",
    response_model=AdminEvaluationResponse,
)
def get_admin_evaluation(
    sample_size: int = Query(default=250, ge=50, le=2000),
    db: Session = Depends(get_db),
    current_user=Depends(require_roles("admin")),
):
    """
    Return live platform role telemetry, Model A/B/C/D ablation benchmarks,
    hypothesis status, and DPDP Act 2023 retention status for Admins.
    """
    return build_admin_evaluation(db=db, sample_size=sample_size)


@router.post(
    "/dpdp-cleanup",
    response_model=PrivacyCleanupResponse,
)
def run_dpdp_privacy_cleanup(
    db: Session = Depends(get_db),
    current_user=Depends(require_roles("admin")),
):
    """
    Trigger 30-day route/description anonymization on closed breakdown requests.
    """
    return execute_dpdp_privacy_cleanup(db=db)


@router.patch(
    "/users/{user_id}/role",
    response_model=UserResponse,
)
def update_user_role_admin(
    user_id: int,
    payload: AdminUserRoleUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    """Update a non-admin user's role cleanly between customer and mechanic."""
    target = db.query(User).filter(User.id == user_id).first()
    if target is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )
    if target.id == current_user.id or (target.role or "").lower() == "admin":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Admin privileges are strictly locked to the configured Admin account.",
        )
    target.role = payload.role
    db.commit()
    db.refresh(target)
    invalidate_user_cache(target.id)
    return target


@router.delete(
    "/users/{user_id}",
    status_code=status.HTTP_200_OK,
)
def delete_user_admin(
    user_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    """Delete a user account (excluding active admin self)."""
    if user_id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot delete your own currently logged-in admin account.",
        )
    target = db.query(User).filter(User.id == user_id).first()
    if target is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )
    if (target.role or "").lower() == "admin":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Admin accounts cannot be deleted.",
        )
    db.query(Provider).filter(Provider.user_id == target.id).update({"user_id": None})
    db.delete(target)
    db.commit()
    invalidate_user_cache(user_id)
    return {"status": "deleted", "user_id": user_id}


@router.post(
    "/breakdowns/{breakdown_id}/resolve-dispute",
    response_model=BreakdownDetailResponse,
)
def resolve_dispute_admin(
    breakdown_id: int,
    payload: AdminDisputeResolutionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    """Resolve a DISPUTED escrow job by releasing payment or refunding the customer."""
    req = db.query(BreakdownRequest).filter(BreakdownRequest.id == breakdown_id).first()
    if req is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Breakdown request not found",
        )
    if (req.payment_status or "").upper() != "DISPUTED":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only DISPUTED jobs can be resolved here.",
        )

    note = (payload.admin_notes or "").strip()
    if payload.resolution == "RELEASE_TO_MECHANIC":
        req.payment_status = "CAPTURED"
        if req.status != "COMPLETED":
            req.status = "COMPLETED"
        suffix = f"[Admin Released Payment]{': ' + note if note else ''}"
    else:
        req.payment_status = "REFUNDED"
        suffix = f"[Admin Refunded Customer]{': ' + note if note else ''}"

    req.dispute_reason = (
        f"{req.dispute_reason} — {suffix}" if req.dispute_reason else suffix
    )[:300]
    db.commit()
    db.refresh(req)
    return to_breakdown_detail(req)


@router.post(
    "/breakdowns/{breakdown_id}/cancel",
    response_model=BreakdownDetailResponse,
)
def cancel_breakdown_admin(
    breakdown_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    """Allow Admin to cancel an active or stuck breakdown request."""
    req = db.query(BreakdownRequest).filter(BreakdownRequest.id == breakdown_id).first()
    if req is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Breakdown request not found",
        )
    if (req.status or "").upper() == "COMPLETED":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Completed breakdowns cannot be cancelled.",
        )
    req.status = "CANCELLED"
    db.commit()
    db.refresh(req)
    return to_breakdown_detail(req)
