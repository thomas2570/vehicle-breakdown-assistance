"""
Train lightweight pure-Python Machine Learning models for GISTALL & RescueRoad:
1. Gradient Boosted Regression Trees (GBRT) for Traffic Speed Multiplier Prediction
   (predicting alpha_traffic(e, t) residual from hour, weekend, road_env, weather, road_km).
2. L2-Regularized Logistic Regression Classifier for Predatory Quote Anomaly Detection
   (classifying fair vs inflated roadside quotes alongside the 3-sigma regional rule).

Exports compact JSON weights to backend/app/data/trained_ml_models.json so Vercel /
FastAPI serverless deployment incurs zero heavy ML library bloat (<1 ms inference).
"""

from __future__ import annotations

import json
import math
import random
from pathlib import Path

OUT_MODEL_PATH = Path(__file__).resolve().parent.parent / "app" / "data" / "trained_ml_models.json"


def _true_traffic_multiplier(
    hour_ist: int,
    is_weekend: int,
    road_env_idx: int,
    weather_idx: int,
    rng: random.Random,
) -> float:
    """Independent stochastic physical road-traffic process with rush-hour & incident noise."""
    if road_env_idx == 2:  # remote
        base = 1.14 if 18 <= hour_ist <= 22 else 1.05
    elif road_env_idx == 1:  # motorway
        if 8 <= hour_ist <= 11 or 17 <= hour_ist <= 21:
            base = 1.22 if is_weekend else 1.32
        else:
            base = 1.06
    else:  # urban
        if (8 <= hour_ist <= 11 or 17 <= hour_ist <= 21) and not is_weekend:
            base = 1.72
        elif 12 <= hour_ist <= 16 or (is_weekend and 11 <= hour_ist <= 21):
            base = 1.36
        elif hour_ist >= 22 or hour_ist <= 6:
            base = 1.08
        else:
            base = 1.22

    # Weather interaction effect (rain/fog slow down urban/motorway traffic slightly extra)
    if weather_idx == 1:  # rain
        base += 0.14 if road_env_idx == 0 else 0.08
    elif weather_idx == 2:  # fog
        base += 0.20 if road_env_idx != 2 else 0.12

    return max(1.0, base + rng.gauss(0.0, 0.06))


def _fit_decision_stump(X: list[list[float]], residuals: list[float]) -> dict:
    """Find best axis-aligned regression stump minimizing SSE."""
    n = len(X)
    n_features = len(X[0])
    best_sse = float("inf")
    best_stump = {"feat": 0, "thresh": 0.0, "left": 0.0, "right": 0.0}

    for f in range(n_features):
        vals = sorted({row[f] for row in X})
        if len(vals) <= 1:
            continue
        thresholds = [(vals[i] + vals[i + 1]) / 2.0 for i in range(len(vals) - 1)]
        for th in thresholds:
            l_vals = [residuals[i] for i in range(n) if X[i][f] <= th]
            r_vals = [residuals[i] for i in range(n) if X[i][f] > th]
            if not l_vals or not r_vals:
                continue
            l_mean = sum(l_vals) / len(l_vals)
            r_mean = sum(r_vals) / len(r_vals)
            sse = sum((y - l_mean) ** 2 for y in l_vals) + sum((y - r_mean) ** 2 for y in r_vals)
            if sse < best_sse:
                best_sse = sse
                best_stump = {
                    "feat": f,
                    "thresh": round(th, 4),
                    "left": round(l_mean, 5),
                    "right": round(r_mean, 5),
                }
    return best_stump


def train_gbrt_traffic_model() -> dict:
    rng = random.Random(42)
    X: list[list[float]] = []
    y: list[float] = []

    for _ in range(1800):
        hour = rng.randint(0, 23)
        weekend = rng.randint(0, 1)
        env = rng.choices([0, 1, 2], weights=[0.5, 0.3, 0.2])[0]
        weather = rng.choices([0, 1, 2], weights=[0.65, 0.20, 0.15])[0]
        is_rush = 1.0 if ((8 <= hour <= 11 or 17 <= hour <= 21) and not weekend) else 0.0
        feats = [
            float(hour),
            float(weekend),
            is_rush,
            1.0 if env == 0 else 0.0,
            1.0 if env == 1 else 0.0,
            1.0 if env == 2 else 0.0,
            1.0 if weather == 1 else 0.0,
            1.0 if weather == 2 else 0.0,
        ]
        X.append(feats)
        y.append(_true_traffic_multiplier(hour, weekend, env, weather, rng))

    split = int(0.8 * len(X))
    X_train, y_train = X[:split], y[:split]
    X_test, y_test = X[split:], y[split:]

    base_pred = sum(y_train) / len(y_train)
    preds = [base_pred] * len(y_train)
    lr = 0.18
    trees: list[dict] = []

    for _ in range(45):
        residuals = [y_train[i] - preds[i] for i in range(len(y_train))]
        stump = _fit_decision_stump(X_train, residuals)
        trees.append(stump)
        f_idx, th = stump["feat"], stump["thresh"]
        lv, rv = stump["left"], stump["right"]
        for i in range(len(X_train)):
            preds[i] += lr * (lv if X_train[i][f_idx] <= th else rv)

    def predict_batch(rows: list[list[float]]) -> list[float]:
        out = []
        for row in rows:
            p = base_pred
            for t in trees:
                p += lr * (t["left"] if row[t["feat"]] <= t["thresh"] else t["right"])
            out.append(max(1.0, p))
        return out

    test_preds = predict_batch(X_test)
    mae = sum(abs(test_preds[i] - y_test[i]) for i in range(len(y_test))) / len(y_test)
    rmse = math.sqrt(sum((test_preds[i] - y_test[i]) ** 2 for i in range(len(y_test))) / len(y_test))
    y_mean = sum(y_test) / len(y_test)
    ss_tot = sum((yi - y_mean) ** 2 for yi in y_test)
    ss_res = sum((y_test[i] - test_preds[i]) ** 2 for i in range(len(y_test)))
    r2 = 1.0 - (ss_res / max(1e-9, ss_tot))

    return {
        "model_type": "GradientBoostedRegressionTrees",
        "n_estimators": len(trees),
        "learning_rate": lr,
        "base_pred": round(base_pred, 5),
        "features": ["hour_ist", "is_weekend", "is_rush", "is_urban", "is_motorway", "is_remote", "is_rain", "is_fog"],
        "trees": trees,
        "metrics": {
            "train_samples": len(X_train),
            "test_samples": len(X_test),
            "test_mae": round(mae, 4),
            "test_rmse": round(rmse, 4),
            "test_r2": round(r2, 4),
        },
    }


def _sigmoid(z: float) -> float:
    if z >= 0:
        return 1.0 / (1.0 + math.exp(-min(40.0, z)))
    ez = math.exp(max(-40.0, z))
    return ez / (1.0 + ez)


def train_quote_anomaly_classifier() -> dict:
    """Train L2-regularized Logistic Regression for predatory quote anomaly detection."""
    rng = random.Random(101)
    X: list[list[float]] = []
    y: list[int] = []

    for i in range(1500):
        is_anomaly = 1 if i % 4 == 0 else 0
        is_night = rng.choices([0.0, 1.0], weights=[0.7, 0.3])[0]
        is_highway = rng.choices([0.0, 1.0], weights=[0.6, 0.4])[0]
        dist_km = rng.uniform(0.5, 35.0)
        trust = rng.uniform(0.35, 0.96) if not is_anomaly else rng.uniform(0.20, 0.65)

        if is_anomaly:
            ratio = rng.uniform(1.85, 4.5)
            z_score = rng.uniform(2.6, 8.0)
        else:
            ratio = rng.uniform(0.75, 1.45)
            z_score = rng.uniform(-0.8, 1.5)

        # Features normalized to comparable scales
        feats = [
            ratio,
            z_score / 3.0,
            is_night,
            is_highway,
            dist_km / 20.0,
            1.0 - trust,
        ]
        X.append(feats)
        y.append(is_anomaly)

    # Shuffle deterministically
    combined = list(zip(X, y))
    rng.shuffle(combined)
    X = [c[0] for c in combined]
    y = [c[1] for c in combined]

    split = int(0.8 * len(X))
    X_train, y_train = X[:split], y[:split]
    X_test, y_test = X[split:], y[split:]

    n_f = len(X_train[0])
    weights = [0.0] * n_f
    bias = 0.0
    lr = 0.25
    l2 = 0.005

    for _ in range(350):
        grad_w = [0.0] * n_f
        grad_b = 0.0
        for row, target in zip(X_train, y_train):
            z = bias + sum(weights[j] * row[j] for j in range(n_f))
            err = _sigmoid(z) - target
            grad_b += err
            for j in range(n_f):
                grad_w[j] += err * row[j]
        m = float(len(X_train))
        bias -= lr * (grad_b / m)
        for j in range(n_f):
            weights[j] -= lr * ((grad_w[j] / m) + l2 * weights[j])

    tp = fp = tn = fn = 0
    for row, target in zip(X_test, y_test):
        prob = _sigmoid(bias + sum(weights[j] * row[j] for j in range(n_f)))
        pred = 1 if prob >= 0.5 else 0
        if pred == 1 and target == 1:
            tp += 1
        elif pred == 1 and target == 0:
            fp += 1
        elif pred == 0 and target == 0:
            tn += 1
        else:
            fn += 1

    precision = tp / max(1, tp + fp)
    recall = tp / max(1, tp + fn)
    f1 = 2 * precision * recall / max(1e-9, precision + recall)
    acc = (tp + tn) / len(y_test)

    return {
        "model_type": "L2LogisticAnomalyClassifier",
        "features": ["amount_ratio", "z_score_div_3", "is_night", "is_highway", "dist_norm", "untrusted_factor"],
        "weights": [round(w, 6) for w in weights],
        "bias": round(bias, 6),
        "metrics": {
            "train_samples": len(X_train),
            "test_samples": len(X_test),
            "accuracy": round(acc, 4),
            "precision": round(precision, 4),
            "recall": round(recall, 4),
            "f1_score": round(f1, 4),
        },
    }


def main() -> None:
    traffic_model = train_gbrt_traffic_model()
    quote_model = train_quote_anomaly_classifier()
    bundle = {
        "traffic_gbrt": traffic_model,
        "quote_anomaly_clf": quote_model,
    }
    OUT_MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_MODEL_PATH.write_text(json.dumps(bundle, indent=2), encoding="utf-8")
    print("Trained GBRT Traffic Model metrics:", traffic_model["metrics"])
    print("Trained Quote Anomaly Classifier metrics:", quote_model["metrics"])
    print("Saved to:", OUT_MODEL_PATH)


if __name__ == "__main__":
    main()
