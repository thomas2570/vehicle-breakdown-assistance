"""
GISTALL Discrete Extended Kalman Filter (EKF) Hybrid Localization Engine.

Implements IEEE Paper Section IV-B Equations (1)-(5) and Fig. 2 multi-sensor switching:
  x_{k|k-1} = A * x_{k-1|k-1} + B * u_k                 (1)
  P_{k|k-1} = A * P_{k-1|k-1} * A^T + Q                  (2)
  K_k       = P_{k|k-1} * H^T * (H * P_{k|k-1} * H^T + R_k)^-1   (3)
  x_{k|k}   = x_{k|k-1} + K_k * (z_k - h(x_{k|k-1}))     (4)
  P_{k|k}   = (I - K_k * H) * P_{k|k-1}                  (5)

- State x = [px, py, vx, vy]^T in local East-North meters around anchor (lat0, lng0).
- Supports linear GNSS / WiFi-fingerprint measurements AND nonlinear cell-tower
  range trilateration using analytical Jacobian H.
- Automatically switches active mode when satellites < 6 or PDOP > 3.0 (Fig. 2).
- Dynamically scales measurement noise R_k by HDOP / RSSI variance and rejects >3*sigma
  Mahalanobis outlier multipath/spoofing jumps (d^2 > 9.0).
"""

from __future__ import annotations

import math
import random
from dataclasses import dataclass


@dataclass(frozen=True)
class SensorReading:
    dt: float
    satellites: int
    pdop: float
    hdop: float
    gnss_lat: float | None = None
    gnss_lng: float | None = None
    wifi_lat: float | None = None
    wifi_lng: float | None = None
    wifi_rssi_std_m: float = 9.0
    cell_towers: tuple[tuple[float, float, float], ...] = ()  # (tower_lat, tower_lng, range_m)
    cell_std_m: float = 28.0
    imu_ax: float = 0.0
    imu_ay: float = 0.0
    signal_loss_seconds: float = 0.0


@dataclass(frozen=True)
class EkfOutput:
    latitude: float
    longitude: float
    velocity_mps: float
    active_mode: str
    uncertainty_m: float
    rejected_outlier: bool


def _latlng_to_meters(lat: float, lng: float, origin_lat: float, origin_lng: float) -> tuple[float, float]:
    r_earth = 6_371_000.0
    x = math.radians(lng - origin_lng) * r_earth * math.cos(math.radians(origin_lat))
    y = math.radians(lat - origin_lat) * r_earth
    return x, y


def _meters_to_latlng(x: float, y: float, origin_lat: float, origin_lng: float) -> tuple[float, float]:
    r_earth = 6_371_000.0
    lat = origin_lat + math.degrees(y / r_earth)
    lng = origin_lng + math.degrees(x / (r_earth * max(1e-6, math.cos(math.radians(origin_lat)))))
    return round(lat, 6), round(lng, 6)


def _mat_mul(a: list[list[float]], b: list[list[float]]) -> list[list[float]]:
    rows, inner, cols = len(a), len(b), len(b[0])
    out = [[0.0] * cols for _ in range(rows)]
    for i in range(rows):
        for k in range(inner):
            aik = a[i][k]
            if aik == 0.0:
                continue
            for j in range(cols):
                out[i][j] += aik * b[k][j]
    return out


def _transpose(m: list[list[float]]) -> list[list[float]]:
    return [[m[r][c] for r in range(len(m))] for c in range(len(m[0]))]


def _mat_add(a: list[list[float]], b: list[list[float]]) -> list[list[float]]:
    return [[a[i][j] + b[i][j] for j in range(len(a[0]))] for i in range(len(a))]


def _mat_sub(a: list[list[float]], b: list[list[float]]) -> list[list[float]]:
    return [[a[i][j] - b[i][j] for j in range(len(a[0]))] for i in range(len(a))]


def _inv_2x2(m: list[list[float]]) -> list[list[float]]:
    det = m[0][0] * m[1][1] - m[0][1] * m[1][0]
    if abs(det) < 1e-12:
        det = 1e-12
    inv_d = 1.0 / det
    return [
        [m[1][1] * inv_d, -m[0][1] * inv_d],
        [-m[1][0] * inv_d, m[0][0] * inv_d],
    ]


class HybridEkfLocator:
    """4-state discrete Extended Kalman Filter [px, py, vx, vy]^T."""

    def __init__(self, init_lat: float, init_lng: float, init_std_m: float = 20.0) -> None:
        self.origin_lat = init_lat
        self.origin_lng = init_lng
        self.x = [0.0, 0.0, 0.0, 0.0]
        v = init_std_m ** 2
        self.P = [
            [v, 0.0, 0.0, 0.0],
            [0.0, v, 0.0, 0.0],
            [0.0, 0.0, 144.0, 0.0],
            [0.0, 0.0, 0.0, 144.0],
        ]
        self.last_mode = "GPS_Active"
        self._consecutive_rejects = 0

    def select_mode(self, reading: SensorReading) -> str:
        """Fig. 2 Multi-sensor switching decision logic."""
        if reading.satellites >= 6 and reading.pdop < 3.0 and reading.gnss_lat is not None:
            return "GPS_Active"
        if reading.wifi_lat is not None and reading.wifi_lng is not None:
            return "WiFi_Fallback"
        if len(reading.cell_towers) >= 2:
            return "Cellular_Fallback"
        if reading.signal_loss_seconds <= 300.0:
            return "Dead_Reckoning"
        return "Static_Guess"

    def step(self, reading: SensorReading) -> EkfOutput:
        dt = max(0.1, min(10.0, reading.dt))
        mode = self.select_mode(reading)
        self.last_mode = mode

        if mode == "Static_Guess":
            lat, lng = _meters_to_latlng(self.x[0], self.x[1], self.origin_lat, self.origin_lng)
            unc = math.sqrt(max(0.0, self.P[0][0] + self.P[1][1]))
            return EkfOutput(lat, lng, 0.0, mode, round(unc, 2), False)

        # Eq. (1): State prediction x_{k|k-1} = A x_{k-1|k-1} + B u_k
        A = [
            [1.0, 0.0, dt, 0.0],
            [0.0, 1.0, 0.0, dt],
            [0.0, 0.0, 0.96, 0.0],
            [0.0, 0.0, 0.0, 0.96],
        ]
        ax, ay = reading.imu_ax, reading.imu_ay
        if mode == "Dead_Reckoning":
            # Dampen velocity without external absolute fixes over prolonged tunnel outage
            ax *= 0.85
            ay *= 0.85
        bu = [0.5 * ax * dt * dt, 0.5 * ay * dt * dt, ax * dt, ay * dt]
        x_pred = [
            sum(A[i][j] * self.x[j] for j in range(4)) + bu[i]
            for i in range(4)
        ]

        # Eq. (2): Covariance prediction P_{k|k-1} = A P A^T + Q
        q_scale = 2.2 if mode in ("Cellular_Fallback", "Dead_Reckoning") else 1.0
        q_pos = 1.2 * q_scale * dt * dt
        q_vel = 1.6 * q_scale * dt
        Q = [
            [q_pos, 0.0, 0.0, 0.0],
            [0.0, q_pos, 0.0, 0.0],
            [0.0, 0.0, q_vel, 0.0],
            [0.0, 0.0, 0.0, q_vel],
        ]
        P_pred = _mat_add(_mat_mul(_mat_mul(A, self.P), _transpose(A)), Q)

        rejected = False
        if mode in ("GPS_Active", "WiFi_Fallback"):
            if mode == "GPS_Active":
                mx, my = _latlng_to_meters(
                    reading.gnss_lat, reading.gnss_lng, self.origin_lat, self.origin_lng
                )
                sigma_m = max(3.5, 4.0 * max(0.8, reading.hdop))
            else:
                mx, my = _latlng_to_meters(
                    reading.wifi_lat, reading.wifi_lng, self.origin_lat, self.origin_lng
                )
                sigma_m = max(4.5, reading.wifi_rssi_std_m)

            H = [
                [1.0, 0.0, 0.0, 0.0],
                [0.0, 1.0, 0.0, 0.0],
            ]
            R = [[sigma_m ** 2, 0.0], [0.0, sigma_m ** 2]]
            innov = [mx - x_pred[0], my - x_pred[1]]
            S = _mat_add(_mat_mul(_mat_mul(H, P_pred), _transpose(H)), R)
            S_inv = _inv_2x2(S)
            # 3-sigma Mahalanobis outlier jump gate (chi^2_2 > 9.0)
            mahal_sq = (
                innov[0] * (S_inv[0][0] * innov[0] + S_inv[0][1] * innov[1])
                + innov[1] * (S_inv[1][0] * innov[0] + S_inv[1][1] * innov[1])
            )
            # Allow clean re-acquisition if mode switched back to strong GPS after consecutive rejects
            allow_reacquire = self._consecutive_rejects >= 2 and mode == "GPS_Active"
            if mahal_sq > 9.0 and not allow_reacquire:
                rejected = True
                self._consecutive_rejects += 1
                self.x = x_pred
                self.P = P_pred
            else:
                self._consecutive_rejects = 0
                # Eq. (3)-(5): Kalman Gain, State Update, Joseph-form Covariance Update
                K = _mat_mul(_mat_mul(P_pred, _transpose(H)), S_inv)
                self.x = [
                    x_pred[i] + K[i][0] * innov[0] + K[i][1] * innov[1]
                    for i in range(4)
                ]
                I4 = [[1.0 if i == j else 0.0 for j in range(4)] for i in range(4)]
                I_KH = _mat_sub(I4, _mat_mul(K, H))
                self.P = _mat_add(
                    _mat_mul(_mat_mul(I_KH, P_pred), _transpose(I_KH)),
                    _mat_mul(_mat_mul(K, R), _transpose(K)),
                )

        elif mode == "Cellular_Fallback":
            # Sequential nonlinear EKF scalar updates with analytical range Jacobian H
            self.x = x_pred
            self.P = P_pred
            r_var = max(16.0, reading.cell_std_m ** 2)
            for t_lat, t_lng, meas_range in reading.cell_towers:
                tx, ty = _latlng_to_meters(t_lat, t_lng, self.origin_lat, self.origin_lng)
                dx = self.x[0] - tx
                dy = self.x[1] - ty
                pred_r = max(1.0, math.hypot(dx, dy))
                innov_r = meas_range - pred_r
                H_row = [dx / pred_r, dy / pred_r, 0.0, 0.0]
                s_scalar = sum(
                    H_row[i] * sum(self.P[i][j] * H_row[j] for j in range(4))
                    for i in range(4)
                ) + r_var
                if (innov_r * innov_r) / max(1e-6, s_scalar) > 9.0:
                    rejected = True
                    continue
                k_vec = [
                    sum(self.P[i][j] * H_row[j] for j in range(4)) / s_scalar
                    for i in range(4)
                ]
                self.x = [self.x[i] + k_vec[i] * innov_r for i in range(4)]
                I4 = [[1.0 if i == j else 0.0 for j in range(4)] for i in range(4)]
                KH = [[k_vec[i] * H_row[j] for j in range(4)] for i in range(4)]
                self.P = _mat_mul(_mat_sub(I4, KH), self.P)
        else:
            # Dead_Reckoning pure prediction step
            self.x = x_pred
            self.P = P_pred

        lat, lng = _meters_to_latlng(self.x[0], self.x[1], self.origin_lat, self.origin_lng)
        vel = math.hypot(self.x[2], self.x[3])
        unc = math.sqrt(max(0.0, self.P[0][0] + self.P[1][1]))
        return EkfOutput(lat, lng, round(vel, 2), mode, round(unc, 2), rejected)


def run_ekf_urban_canyon_benchmark(trials: int = 10, steps_per_trial: int = 60) -> dict[str, float]:
    """
    Evaluate Hypothesis H5 across simulated urban canyon GNSS multipath degradation:
    compares GPS-only RMSE (>30 m) vs Multi-Sensor EKF RMSE (<15 m) + outlier rejection.
    """
    rng = random.Random(2026)
    origin_lat, origin_lng = 28.6139, 77.2090
    gps_sq_errors: list[float] = []
    ekf_sq_errors: list[float] = []
    outliers_injected = 0
    outliers_rejected = 0

    towers_xy = [(450.0, 320.0), (-380.0, 410.0), (200.0, -440.0)]
    towers_ll = [_meters_to_latlng(tx, ty, origin_lat, origin_lng) for tx, ty in towers_xy]

    for _ in range(trials):
        ekf = HybridEkfLocator(origin_lat, origin_lng)
        true_x, true_y = 0.0, 0.0
        vx, vy = 8.5, 4.2  # ~34 km/h urban arterial motion

        for t_idx in range(steps_per_trial):
            dt = 1.0
            ax = rng.gauss(0.0, 0.25)
            ay = rng.gauss(0.0, 0.25)
            vx = max(1.0, vx + ax * dt)
            vy = max(0.5, vy + ay * dt)
            true_x += vx * dt
            true_y += vy * dt

            # Urban canyon segment: steps 20..44 drop satellite count < 6 & PDOP > 3.0
            in_canyon = 20 <= t_idx <= 44
            sats = rng.randint(3, 5) if in_canyon else rng.randint(7, 11)
            pdop = rng.uniform(3.4, 6.2) if in_canyon else rng.uniform(1.2, 2.2)
            hdop = rng.uniform(2.5, 5.0) if in_canyon else rng.uniform(0.9, 1.5)

            # Raw GPS degrades sharply in urban canyons (>30 m multipath + occasional spikes)
            gps_sigma = 42.0 if in_canyon else 5.5
            is_spike = in_canyon and (t_idx in (26, 35))
            gps_err_x = rng.gauss(0.0, gps_sigma) + (115.0 if is_spike else 0.0)
            gps_err_y = rng.gauss(0.0, gps_sigma) + (-95.0 if is_spike else 0.0)
            gps_lat, gps_lng = _meters_to_latlng(true_x + gps_err_x, true_y + gps_err_y, origin_lat, origin_lng)
            gps_sq_errors.append(gps_err_x ** 2 + gps_err_y ** 2)

            wifi_lat, wifi_lng = None, None
            if in_canyon and t_idx <= 36:
                wifi_lat, wifi_lng = _meters_to_latlng(
                    true_x + rng.gauss(0.0, 8.0),
                    true_y + rng.gauss(0.0, 8.0),
                    origin_lat,
                    origin_lng,
                )

            # Cell tower ranges available during deep canyon steps 37..44
            cell_obs = tuple(
                (t_ll[0], t_ll[1], math.hypot(true_x - t_xy[0], true_y - t_xy[1]) + rng.gauss(0.0, 20.0))
                for t_xy, t_ll in zip(towers_xy, towers_ll)
            )

            # Inject a 180m spoofed/multipath outlier in clear sky to test 3-sigma gate
            if not in_canyon and t_idx == 52:
                outliers_injected += 1
                gps_lat, gps_lng = _meters_to_latlng(true_x + 180.0, true_y - 160.0, origin_lat, origin_lng)

            reading = SensorReading(
                dt=dt,
                satellites=sats,
                pdop=pdop,
                hdop=hdop,
                gnss_lat=gps_lat,
                gnss_lng=gps_lng,
                wifi_lat=wifi_lat,
                wifi_lng=wifi_lng,
                wifi_rssi_std_m=8.0,
                cell_towers=cell_obs if in_canyon and t_idx > 36 else (),
                cell_std_m=20.0,
                imu_ax=ax + rng.gauss(0.0, 0.12),
                imu_ay=ay + rng.gauss(0.0, 0.12),
            )
            out = ekf.step(reading)
            if not in_canyon and t_idx == 52 and out.rejected_outlier:
                outliers_rejected += 1

            ex, ey = _latlng_to_meters(out.latitude, out.longitude, origin_lat, origin_lng)
            ekf_sq_errors.append((ex - true_x) ** 2 + (ey - true_y) ** 2)

    gps_rmse = round(math.sqrt(sum(gps_sq_errors) / len(gps_sq_errors)), 2)
    ekf_rmse = round(math.sqrt(sum(ekf_sq_errors) / len(ekf_sq_errors)), 2)
    return {
        "gps_only_rmse_m": gps_rmse,
        "ekf_fused_rmse_m": ekf_rmse,
        "rmse_reduction_pct": round(100.0 * (1.0 - ekf_rmse / max(0.01, gps_rmse)), 1),
        "outliers_injected": outliers_injected,
        "outliers_rejected": outliers_rejected,
    }
