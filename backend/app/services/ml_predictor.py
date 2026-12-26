"""
Pure-Python ML Inference Service loading trained artifacts from
backend/app/data/trained_ml_models.json (zero external runtime ML bloat).
"""

from __future__ import annotations

import json
import math
from datetime import datetime, timezone
from functools import lru_cache
from pathlib import Path

_MODEL_PATH = Path(__file__).resolve().parent.parent / "data" / "trained_ml_models.json"


@lru_cache(maxsize=1)
def _load_bundle() -> dict | None:
    if not _MODEL_PATH.exists():
        return None
    try:
        return json.loads(_MODEL_PATH.read_text(encoding="utf-8"))
    except Exception:
        return None


def get_ml_model_metrics() -> dict:
    bundle = _load_bundle()
    if not bundle:
        return {}
    return {
        "traffic_gbrt": bundle.get("traffic_gbrt", {}).get("metrics", {}),
        "quote_anomaly_clf": bundle.get("quote_anomaly_clf", {}).get("metrics", {}),
    }


def predict_ml_traffic_multiplier(
    road_env: str = "urban",
    weather: str = "clear",
    current_time: datetime | None = None,
) -> float | None:
    """Predict hourly congestion factor alpha_traffic(e, t) using trained GBRT."""
    bundle = _load_bundle()
    if not bundle or "traffic_gbrt" not in bundle:
        return None
    model = bundle["traffic_gbrt"]
    now = current_time or datetime.now(timezone.utc)
    ist_hour = (now.hour + (now.minute + 30) // 60 + 5) % 24
    is_weekend = 1.0 if now.weekday() >= 5 else 0.0
    is_rush = 1.0 if ((8 <= ist_hour <= 11 or 17 <= ist_hour <= 21) and not is_weekend) else 0.0

    row = [
        float(ist_hour),
        is_weekend,
        is_rush,
        1.0 if road_env == "urban" else 0.0,
        1.0 if road_env == "motorway" else 0.0,
        1.0 if road_env == "remote" else 0.0,
        1.0 if weather == "rain" else 0.0,
        1.0 if weather == "fog" else 0.0,
    ]
    pred = float(model["base_pred"])
    lr = float(model["learning_rate"])
    for t in model["trees"]:
        pred += lr * (t["left"] if row[t["feat"]] <= t["thresh"] else t["right"])
    return round(max(1.0, pred), 3)


def predict_quote_anomaly_probability(
    proposed_amount: float,
    regional_median: float,
    regional_sigma: float,
    road_env: str = "urban",
    distance_km: float = 5.0,
    provider_trust: float = 0.5,
    current_time: datetime | None = None,
) -> float:
    """Return probability in [0, 1] that a service quote is predatory/anomalous."""
    bundle = _load_bundle()
    if not bundle or "quote_anomaly_clf" not in bundle:
        return 0.0
    clf = bundle["quote_anomaly_clf"]
    now = current_time or datetime.now(timezone.utc)
    ist_hour = (now.hour + (now.minute + 30) // 60 + 5) % 24
    is_night = 1.0 if (ist_hour >= 21 or ist_hour <= 5) else 0.0
    is_highway = 1.0 if road_env in ("motorway", "remote") else 0.0

    ratio = proposed_amount / max(1.0, regional_median)
    z_score = (proposed_amount - regional_median) / max(1.0, regional_sigma)
    row = [
        ratio,
        z_score / 3.0,
        is_night,
        is_highway,
        distance_km / 20.0,
        1.0 - max(0.0, min(1.0, provider_trust)),
    ]
    z = float(clf["bias"]) + sum(w * x for w, x in zip(clf["weights"], row))
    if z >= 0:
        prob = 1.0 / (1.0 + math.exp(-min(40.0, z)))
    else:
        ez = math.exp(max(-40.0, z))
        prob = ez / (1.0 + ez)
    return round(prob, 4)
