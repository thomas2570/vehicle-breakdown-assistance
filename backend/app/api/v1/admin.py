from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database.dependencies import get_db
from app.schemas.admin import AdminEvaluationResponse, PrivacyCleanupResponse
from app.security.dependencies import require_roles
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
