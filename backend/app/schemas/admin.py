from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class AblationModelMetric(BaseModel):
    model_key: str
    model_name: str
    description: str
    avg_dispatch_ms: float
    p95_dispatch_ms: float
    astar_nodes: int
    dijkstra_nodes: int
    node_reduction_pct: float
    eta_mae_min: float
    offline_continuity_pct: float
    cold_start_score: float


class ScenarioComparisonMetric(BaseModel):
    scenario: str
    environment: str
    weather: str
    haversine_eta_min: float
    static_astar_eta_min: float
    gistall_eta_min: float
    astar_nodes: int
    dijkstra_nodes: int
    node_reduction_pct: float


class HypothesisStatus(BaseModel):
    code: str
    title: str
    target: str
    observed: str
    status: str


class PrivacyComplianceStatus(BaseModel):
    retention_days: int = 30
    eligible_for_cleanup: int
    already_anonymized: int
    last_anonymized_at: datetime | None = None


class PlatformRoleTelemetry(BaseModel):
    total_users: int
    customers_count: int
    mechanics_count: int
    admins_count: int
    total_providers: int
    online_providers: int
    verified_providers: int
    total_breakdowns: int
    active_breakdowns: int
    completed_breakdowns: int
    offline_synced_count: int
    geofence_verified_count: int
    disputed_count: int
    dispute_rate_pct: float
    live_avg_latency_ms: float | None = None
    live_p95_latency_ms: float | None = None


class AdminEvaluationResponse(BaseModel):
    telemetry: PlatformRoleTelemetry
    ablation_models: list[AblationModelMetric]
    scenario_comparisons: list[ScenarioComparisonMetric]
    hypotheses: list[HypothesisStatus]
    privacy: PrivacyComplianceStatus
    benchmark_sample_size: int
    measured_at: datetime


class PrivacyCleanupResponse(BaseModel):
    cleaned_count: int
    retained_active_count: int
    anonymized_at: datetime
    policy_note: str


class AdminUserRoleUpdate(BaseModel):
    role: Literal["customer", "mechanic"]


class AdminDisputeResolutionRequest(BaseModel):
    resolution: Literal["RELEASE_TO_MECHANIC", "REFUND_CUSTOMER"]
    admin_notes: str | None = Field(default=None, max_length=250)


class AdminRecentActivityItem(BaseModel):
    id: int
    problem_type: str
    status: str
    customer_name: str | None = None
    provider_name: str | None = None
    vehicle_registration: str | None = None
    quoted_amount: float | None = None
    payment_status: str = "NONE"
    created_at: datetime


class AdminOverviewResponse(BaseModel):
    total_users: int
    customers_count: int
    mechanics_count: int
    admins_count: int
    total_providers: int
    online_providers: int
    avg_fleet_rating: float | None = None
    active_jobs_count: int
    completed_jobs_count: int
    offline_synced_count: int
    disputed_count: int
    recent_requests: list[AdminRecentActivityItem]
