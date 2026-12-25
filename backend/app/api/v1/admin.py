from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database.dependencies import get_db
from app.models.breakdown import BreakdownRequest
from app.models.provider import Provider
from app.models.user import User
from app.schemas.admin import (
    AdminDisputeResolutionRequest,
    AdminEvaluationResponse,
    AdminUserRoleUpdate,
    PrivacyCleanupResponse,
)
from app.schemas.auth import UserResponse
from app.schemas.breakdown import BreakdownDetailResponse
from app.security.dependencies import require_roles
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
