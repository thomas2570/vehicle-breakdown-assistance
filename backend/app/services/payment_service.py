"""
GISTALL Geofence Verification, 3-Sigma Quote Guard, and Tokenized Escrow Helpers.
"""

from __future__ import annotations

import statistics
import uuid

from sqlalchemy.orm import Session

from app.models.breakdown import BreakdownRequest
from app.models.provider import Provider
from app.services.gistall_engine import haversine_meters
from app.services.ml_predictor import predict_quote_anomaly_probability

GEOFENCE_RADIUS_METERS = 50.0

# Regional Indian baseline fee schedule (median_inr, std_dev_inr) per problem_type
_REGIONAL_BASE_RATES: dict[str, tuple[float, float]] = {
    "PUNCTURE": (300.0, 120.0),
    "FLAT_TYRE": (300.0, 120.0),
    "TYRE": (300.0, 120.0),
    "DEAD_BATTERY": (450.0, 150.0),
    "BATTERY": (450.0, 150.0),
    "OUT_OF_FUEL": (400.0, 120.0),
    "FUEL": (400.0, 120.0),
    "ELECTRICAL_ISSUE": (650.0, 220.0),
    "OVERHEATING": (700.0, 250.0),
    "BRAKE_FAILURE": (850.0, 300.0),
    "ENGINE_FAILURE": (950.0, 320.0),
    "ENGINE": (950.0, 320.0),
    "EV_BATTERY": (900.0, 300.0),
    "TOWING": (1800.0, 600.0),
    "ACCIDENT": (2200.0, 700.0),
}


def evaluate_quote_fairness(
    db: Session,
    problem_type: str,
    proposed_amount: float,
) -> tuple[bool, float, float]:
    """
    Validate quote against regional median + 3*sigma outlier ceiling (Section IV-D & IX-B).
    Returns (is_fair, regional_median, max_allowed_amount).
    """
    key = (problem_type or "").strip().upper()
    base_median, base_sigma = _REGIONAL_BASE_RATES.get(key, (800.0, 300.0))

    prior_quotes = [
        row[0]
        for row in db.query(BreakdownRequest.quoted_amount)
        .filter(
            BreakdownRequest.problem_type == key,
            BreakdownRequest.quoted_amount.isnot(None),
            BreakdownRequest.quoted_amount > 0,
            BreakdownRequest.payment_status != "DISPUTED",
        )
        .limit(200)
        .all()
        if row[0] is not None
    ]

    if len(prior_quotes) >= 5:
        median_val = float(statistics.median(prior_quotes))
        sigma_val = max(float(statistics.stdev(prior_quotes)), base_sigma * 0.5)
    else:
        median_val = base_median
        sigma_val = base_sigma

    max_allowed = round(median_val + 3.0 * sigma_val, 2)
    ml_anomaly_prob = predict_quote_anomaly_probability(
        proposed_amount=proposed_amount,
        regional_median=median_val,
        regional_sigma=sigma_val,
    )
    is_fair = (0 < proposed_amount <= max_allowed) and (ml_anomaly_prob < 0.85)
    return is_fair, round(median_val, 2), max_allowed


def run_geofence_and_quote_guard_benchmark() -> dict[str, float]:
    """
    Quantitatively evaluate Hypothesis H6:
    - 200 simulated service quotes (160 fair, 40 predatory > median + 3*sigma)
    - 100 simulated arrival attempts (50 inside <= 50 m geofence, 50 outside > 50 m)
    """
    import random

    rng = random.Random(77)
    faults = list(_REGIONAL_BASE_RATES.keys())
    predatory_caught = 0
    predatory_total = 40
    fair_accepted = 0
    fair_total = 160

    for i in range(fair_total + predatory_total):
        key = faults[i % len(faults)]
        med, sig = _REGIONAL_BASE_RATES[key]
        max_allowed = med + 3.0 * sig
        if i < fair_total:
            quote = max(100.0, rng.uniform(0.75 * med, 1.35 * med))
            ml_prob = predict_quote_anomaly_probability(quote, med, sig)
            if quote <= max_allowed and ml_prob < 0.85:
                fair_accepted += 1
        else:
            quote = rng.uniform(max_allowed + 120.0, max_allowed + 1500.0)
            ml_prob = predict_quote_anomaly_probability(quote, med, sig)
            if quote > max_allowed or ml_prob >= 0.85:
                predatory_caught += 1

    # Simulated 50 m geofence enforcement check
    origin_lat, origin_lng = 28.4652, 77.5085
    false_arrivals_blocked = 0
    valid_arrivals_verified = 0
    for j in range(100):
        # 1 deg lat ~ 111,111 m -> offset in meters
        if j < 50:
            offset_m = rng.uniform(2.0, 48.0)
        else:
            offset_m = rng.uniform(55.0, 450.0)
        d_lat = offset_m / 111_111.0
        dist_m = haversine_meters(origin_lat + d_lat, origin_lng, origin_lat, origin_lng)
        if j < 50 and dist_m <= GEOFENCE_RADIUS_METERS:
            valid_arrivals_verified += 1
        elif j >= 50 and dist_m > GEOFENCE_RADIUS_METERS:
            false_arrivals_blocked += 1

    residual_dispute_risk_pct = round(
        100.0 * ((predatory_total - predatory_caught) + (50 - false_arrivals_blocked)) / 250.0,
        2,
    )
    return {
        "predatory_quotes_caught_pct": round(100.0 * predatory_caught / predatory_total, 2),
        "fair_quotes_accepted_pct": round(100.0 * fair_accepted / fair_total, 2),
        "false_arrivals_blocked_pct": round(100.0 * false_arrivals_blocked / 50.0, 2),
        "valid_arrivals_verified_pct": round(100.0 * valid_arrivals_verified / 50.0, 2),
        "simulated_post_service_dispute_pct": residual_dispute_risk_pct,
    }


def issue_escrow_token() -> str:
    """Generate an opaque tokenized escrow authorization reference."""
    return f"esc_{uuid.uuid4().hex[:16]}"


def sync_geofence_for_breakdown(
    breakdown: BreakdownRequest,
    provider: Provider,
) -> float:
    """
    Compute live geodesic distance between assigned provider and breakdown pin.
    Marks arrival_verified=True once inside GEOFENCE_RADIUS_METERS (50 m).
    """
    dist_m = round(
        haversine_meters(
            provider.latitude,
            provider.longitude,
            breakdown.latitude,
            breakdown.longitude,
        ),
        1,
    )
    breakdown.arrival_distance_meters = dist_m
    if dist_m <= GEOFENCE_RADIUS_METERS:
        breakdown.arrival_verified = True
        if breakdown.payment_status == "AUTHORIZED":
            breakdown.payment_status = "ARRIVED"
    return dist_m


def sync_geofence_for_provider(db: Session, provider: Provider) -> None:
    """
    Re-evaluate 50 m geofence arrival for all active EN_ROUTE / ARRIVED jobs
    assigned to this provider whenever their GPS coordinates update.
    """
    active_jobs = (
        db.query(BreakdownRequest)
        .filter(
            BreakdownRequest.provider_id == provider.id,
            BreakdownRequest.status.in_(["PROVIDER_EN_ROUTE", "ARRIVED"]),
        )
        .all()
    )
    if not active_jobs:
        return

    changed = False
    for job in active_jobs:
        dist_m = sync_geofence_for_breakdown(job, provider)
        if dist_m <= GEOFENCE_RADIUS_METERS and job.status == "PROVIDER_EN_ROUTE":
            job.status = "ARRIVED"
        changed = True

    if changed:
        db.commit()
