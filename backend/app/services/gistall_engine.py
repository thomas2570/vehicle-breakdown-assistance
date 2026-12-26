"""
GISTALL Core Spatial, Routing, and Bayesian Trust Engine.

Implements the mathematical pipeline specified in:
"GISTALL: Location-Based and Hybrid Roadside Breakdown Support"
- Stage 1: Geohash-6 spatial prefix cells (~1.2 km x 0.6 km)
- Stage 2: Spherical Haversine distance filtering (r_max = 20-50 km, Top K = 15)
- Stage 3: Time-dependent road travel cost tau(e,t) with admissible A* search
- Multi-criteria ranking: Laplace-smoothed time-decayed Bayesian trust R_i(t)
  and explainable utility score S_i = 0.50*T + 0.35*R + 0.15*D
"""

from __future__ import annotations

import heapq
import math
from dataclasses import dataclass
from datetime import datetime, timezone

_BASE32 = "0123456789bcdefghjkmnpqrstuvwxyz"
_BASE32_MAP = {ch: idx for idx, ch in enumerate(_BASE32)}

# Paper Table VII recommended parameters
GEOHASH_PRECISION = 6
TOP_K_CANDIDATES = 15
DEFAULT_PRIOR_ALPHA = 2.0
DEFAULT_PRIOR_BETA = 2.0
DEFAULT_DECAY_LAMBDA_PER_DAY = 0.005
WEIGHT_TIME = 0.50
WEIGHT_TRUST = 0.35
WEIGHT_DISTANCE = 0.15

# Road environment base speed & max admissible speed (km/h) for Table V & Eq. (9)
ROAD_ENV_PROFILES: dict[str, dict[str, float]] = {
    "urban": {"v_base_kmh": 28.0, "v_max_kmh": 60.0, "detour_factor": 1.32},
    "motorway": {"v_base_kmh": 68.0, "v_max_kmh": 110.0, "detour_factor": 1.18},
    "remote": {"v_base_kmh": 34.0, "v_max_kmh": 70.0, "detour_factor": 1.42},
}

WEATHER_MULTIPLIERS: dict[str, float] = {
    "clear": 1.00,
    "rain": 1.18,
    "fog": 1.28,
}


@dataclass(frozen=True)
class AStarRouteResult:
    eta_minutes: float
    road_distance_km: float
    traffic_factor: float
    weather_factor: float
    astar_nodes_explored: int
    dijkstra_nodes_explored: int
    used_real_osm: bool = False


def encode_geohash(
    latitude: float,
    longitude: float,
    precision: int = GEOHASH_PRECISION,
) -> str:
    """Encode WGS84 lat/lng coordinates into a Geohash string (default 6 chars)."""
    lat_min, lat_max = -90.0, 90.0
    lon_min, lon_max = -180.0, 180.0
    geohash: list[str] = []
    bit = 0
    ch = 0
    is_even = True

    while len(geohash) < precision:
        if is_even:
            mid = (lon_min + lon_max) / 2.0
            if longitude >= mid:
                ch |= 1 << (4 - bit)
                lon_min = mid
            else:
                lon_max = mid
        else:
            mid = (lat_min + lat_max) / 2.0
            if latitude >= mid:
                ch |= 1 << (4 - bit)
                lat_min = mid
            else:
                lat_max = mid

        is_even = not is_even
        if bit < 4:
            bit += 1
        else:
            geohash.append(_BASE32[ch])
            bit = 0
            ch = 0

    return "".join(geohash)


def decode_geohash_bbox(geohash: str) -> tuple[float, float, float, float]:
    """Return (lat_min, lat_max, lon_min, lon_max) for a geohash string."""
    lat_min, lat_max = -90.0, 90.0
    lon_min, lon_max = -180.0, 180.0
    is_even = True

    for char in geohash.lower():
        cd = _BASE32_MAP.get(char, 0)
        for mask in (16, 8, 4, 2, 1):
            if is_even:
                mid = (lon_min + lon_max) / 2.0
                if cd & mask:
                    lon_min = mid
                else:
                    lon_max = mid
            else:
                mid = (lat_min + lat_max) / 2.0
                if cd & mask:
                    lat_min = mid
                else:
                    lat_max = mid
            is_even = not is_even

    return lat_min, lat_max, lon_min, lon_max


def geohash_neighbors(geohash: str) -> set[str]:
    """Return the center geohash and its 8 adjacent neighbor cells."""
    if not geohash:
        return set()
    lat_min, lat_max, lon_min, lon_max = decode_geohash_bbox(geohash)
    lat_center = (lat_min + lat_max) / 2.0
    lon_center = (lon_min + lon_max) / 2.0
    lat_step = lat_max - lat_min
    lon_step = lon_max - lon_min
    precision = len(geohash)

    cells: set[str] = {geohash}
    for d_lat in (-lat_step, 0.0, lat_step):
        for d_lon in (-lon_step, 0.0, lon_step):
            c_lat = max(-89.999, min(89.999, lat_center + d_lat))
            c_lon = ((lon_center + d_lon + 180.0) % 360.0) - 180.0
            cells.add(encode_geohash(c_lat, c_lon, precision))
    return cells


def haversine_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Spherical Haversine great-circle distance in metres (R_E = 6371 km)."""
    earth_radius_m = 6_371_000.0
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)
    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    )
    return 2.0 * earth_radius_m * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))


def get_hourly_traffic_multiplier(
    road_env: str = "urban",
    current_time: datetime | None = None,
    weather: str = "clear",
    use_ml: bool = True,
) -> float:
    """
    Pre-computed 24x7 hourly congestion factor alpha_traffic(e, t) >= 1.0
    blended with trained Gradient Boosted Regression Trees (GBRT) residual
    prediction when enabled (Section VI).
    """
    now = current_time or datetime.now(timezone.utc)
    # Approximate IST (+05:30) local hour for Indian traffic peak windows
    ist_hour = (now.hour + (now.minute + 30) // 60 + 5) % 24
    is_weekend = now.weekday() >= 5
    env = road_env if road_env in ROAD_ENV_PROFILES else "urban"

    if env == "remote":
        rule_alpha = 1.12 if 18 <= ist_hour <= 22 else 1.05
    elif env == "motorway":
        if 8 <= ist_hour <= 11 or 17 <= ist_hour <= 21:
            rule_alpha = 1.18 if is_weekend else 1.25
        else:
            rule_alpha = 1.05
    else:
        if (8 <= ist_hour <= 11 or 17 <= ist_hour <= 21) and not is_weekend:
            rule_alpha = 1.65
        elif 12 <= ist_hour <= 16 or (is_weekend and 11 <= ist_hour <= 21):
            rule_alpha = 1.32
        elif 22 <= ist_hour or ist_hour <= 6:
            rule_alpha = 1.08
        else:
            rule_alpha = 1.20

    if use_ml:
        try:
            from app.services.ml_predictor import predict_ml_traffic_multiplier

            ml_alpha = predict_ml_traffic_multiplier(env, weather, now)
            if ml_alpha is not None:
                return round(0.60 * rule_alpha + 0.40 * ml_alpha, 3)
        except Exception:
            pass
    return rule_alpha


def compute_astar_road_eta(
    start_lat: float,
    start_lng: float,
    goal_lat: float,
    goal_lng: float,
    road_env: str = "urban",
    weather: str = "clear",
    current_time: datetime | None = None,
    use_osm_graph: bool = True,
) -> AStarRouteResult:
    """
    Execute admissible time-aware A* over the real Greater Noida directed OSM
    street network (when coordinates lie inside its bounds) or fallback corridor
    graph using Eq. (8)-(9), and measure explored nodes vs Dijkstra for Eq. (13).
    """
    env = road_env if road_env in ROAD_ENV_PROFILES else "urban"
    profile = ROAD_ENV_PROFILES[env]
    alpha_traffic = get_hourly_traffic_multiplier(env, current_time, weather=weather)
    beta_weather = WEATHER_MULTIPLIERS.get(weather.lower(), 1.00)

    straight_km = haversine_meters(start_lat, start_lng, goal_lat, goal_lng) / 1000.0
    if straight_km < 0.02:
        return AStarRouteResult(
            eta_minutes=1.0,
            road_distance_km=round(straight_km, 3),
            traffic_factor=round(alpha_traffic, 2),
            weather_factor=round(beta_weather, 2),
            astar_nodes_explored=1,
            dijkstra_nodes_explored=1,
            used_real_osm=False,
        )

    if use_osm_graph:
        try:
            from app.services.osm_graph import get_osm_graph

            osm = get_osm_graph()
            if osm is not None and osm.contains(start_lat, start_lng) and osm.contains(goal_lat, goal_lng):
                t_mults = {
                    "urban": get_hourly_traffic_multiplier("urban", current_time, weather=weather),
                    "motorway": get_hourly_traffic_multiplier("motorway", current_time, weather=weather),
                    "remote": get_hourly_traffic_multiplier("remote", current_time, weather=weather),
                }
                osm_res = osm.route(
                    start_lat,
                    start_lng,
                    goal_lat,
                    goal_lng,
                    traffic_multipliers=t_mults,
                    weather_factor=beta_weather,
                    static_mode=False,
                    measure_dijkstra=True,
                )
                if osm_res is not None:
                    return AStarRouteResult(
                        eta_minutes=round(max(1.0, osm_res.eta_minutes), 1),
                        road_distance_km=round(osm_res.road_distance_km, 2),
                        traffic_factor=round(alpha_traffic, 2),
                        weather_factor=round(beta_weather, 2),
                        astar_nodes_explored=osm_res.astar_nodes_explored,
                        dijkstra_nodes_explored=osm_res.dijkstra_nodes_explored,
                        used_real_osm=True,
                    )
        except Exception:
            pass

    v_base = profile["v_base_kmh"]
    v_max = profile["v_max_kmh"]
    detour = profile["detour_factor"]

    # Build a directed urban/corridor network: forward arterials (0..5) plus
    # backward/lateral junctions (6..14) so Dijkstra's concentric wave expands
    # off-axis intersections while admissible A* prunes backward rings.
    dlat = goal_lat - start_lat
    dlng = goal_lng - start_lng
    perp_lat, perp_lng = -dlng * 0.30, dlat * 0.30

    nodes: dict[int, tuple[float, float]] = {
        0: (start_lat, start_lng),
        1: (start_lat + dlat * 0.33, start_lng + dlng * 0.33),
        2: (start_lat + dlat * 0.67, start_lng + dlng * 0.67),
        3: (goal_lat, goal_lng),
        4: (start_lat + dlat * 0.30 + perp_lat, start_lng + dlng * 0.30 + perp_lng),
        5: (start_lat + dlat * 0.70 + perp_lat, start_lng + dlng * 0.70 + perp_lng),
        6: (start_lat - dlat * 0.12, start_lng - dlng * 0.12),
        7: (start_lat - dlat * 0.08 + perp_lat * 0.45, start_lng - dlng * 0.08 + perp_lng * 0.45),
        8: (start_lat - dlat * 0.08 - perp_lat * 0.45, start_lng - dlng * 0.08 - perp_lng * 0.45),
        9: (start_lat - dlat * 0.32, start_lng - dlng * 0.32),
        10: (start_lat - dlat * 0.25 + perp_lat * 0.9, start_lng - dlng * 0.25 + perp_lng * 0.9),
        11: (start_lat - dlat * 0.25 - perp_lat * 0.9, start_lng - dlng * 0.25 - perp_lng * 0.9),
        12: (start_lat - dlat * 0.55, start_lng - dlng * 0.55),
        13: (start_lat - dlat * 0.48 + perp_lat * 1.2, start_lng - dlng * 0.48 + perp_lng * 1.2),
        14: (start_lat - dlat * 0.48 - perp_lat * 1.2, start_lng - dlng * 0.48 - perp_lng * 1.2),
    }

    # Directed edges (u, v, local_speed_ratio)
    raw_edges = [
        (0, 1, 1.00),
        (1, 2, 0.98),
        (2, 3, 1.00),
        (0, 4, 1.08),
        (4, 5, 1.12),
        (5, 3, 1.08),
        (1, 4, 0.92),
        (4, 2, 0.95),
        (0, 6, 0.90),
        (0, 7, 0.90),
        (0, 8, 0.90),
        (6, 9, 0.90),
        (7, 10, 0.90),
        (8, 11, 0.90),
        (9, 12, 0.90),
        (10, 13, 0.90),
        (11, 14, 0.90),
        (7, 4, 0.85),
    ]

    adj: dict[int, list[tuple[int, float, float]]] = {i: [] for i in nodes}
    for u, v, speed_ratio in raw_edges:
        u_lat, u_lng = nodes[u]
        v_lat, v_lng = nodes[v]
        seg_km = (haversine_meters(u_lat, u_lng, v_lat, v_lng) / 1000.0) * detour
        edge_speed = max(12.0, v_base * speed_ratio)
        # Eq. (8): tau(e,t) = (Length(e)/v_base(e)) * alpha_traffic * beta_weather (hours -> min)
        tau_min = (seg_km / edge_speed) * 60.0 * alpha_traffic * beta_weather
        adj[u].append((v, tau_min, seg_km))

    def heuristic_min(node_idx: int) -> float:
        n_lat, n_lng = nodes[node_idx]
        dist_km = haversine_meters(n_lat, n_lng, goal_lat, goal_lng) / 1000.0
        # Eq. (9): h(n) = d_H(n, v_g) / v_max -> always admissible lower bound
        return (dist_km / v_max) * 60.0

    def run_search(use_heuristic: bool) -> tuple[float, float, int]:
        g_cost = {0: 0.0}
        dist_acc = {0: 0.0}
        pq: list[tuple[float, int]] = [(heuristic_min(0) if use_heuristic else 0.0, 0)]
        visited: set[int] = set()
        while pq:
            _f, u = heapq.heappop(pq)
            if u in visited:
                continue
            visited.add(u)
            if u == 3:
                return g_cost[u], dist_acc[u], len(visited)
            for v, edge_tau, edge_km in adj[u]:
                cand_g = g_cost[u] + edge_tau
                if v not in g_cost or cand_g < g_cost[v]:
                    g_cost[v] = cand_g
                    dist_acc[v] = dist_acc[u] + edge_km
                    f_score = cand_g + (heuristic_min(v) if use_heuristic else 0.0)
                    heapq.heappush(pq, (f_score, v))
        fallback_tau = ((straight_km * detour) / v_base) * 60.0 * alpha_traffic * beta_weather
        return fallback_tau, straight_km * detour, len(visited)

    eta_min, road_km, astar_explored = run_search(use_heuristic=True)
    _, _, dijkstra_explored = run_search(use_heuristic=False)

    return AStarRouteResult(
        eta_minutes=round(max(1.0, eta_min), 1),
        road_distance_km=round(road_km, 2),
        traffic_factor=round(alpha_traffic, 2),
        weather_factor=round(beta_weather, 2),
        astar_nodes_explored=astar_explored,
        dijkstra_nodes_explored=dijkstra_explored,
    )


def compute_bayesian_trust(
    completed_jobs: int = 0,
    weighted_sum: float = 0.0,
    weight_total: float = 0.0,
    last_decay_at: datetime | None = None,
    legacy_rating: float = 0.0,
    now: datetime | None = None,
    alpha: float = DEFAULT_PRIOR_ALPHA,
    beta: float = DEFAULT_PRIOR_BETA,
    decay_lambda: float = DEFAULT_DECAY_LAMBDA_PER_DAY,
) -> float:
    """
    Laplace-smoothed time-decayed Bayesian reputation R_i(t) from Eq. (10):
      R_i(t) = (alpha + sum r_k * e^(-lambda*(t - t_k))) / (alpha + beta + sum e^(-lambda*(t - t_k)))
    Brand-new repairers start at 0.500 (preventing cold-start starvation).
    """
    if completed_jobs == 0 and weight_total <= 0.0:
        if legacy_rating and legacy_rating > 0.0:
            norm = max(0.0, min(1.0, legacy_rating / 5.0))
            return round((alpha + norm) / (alpha + beta + 1.0), 4)
        return round(alpha / (alpha + beta), 4)

    ref_now = (now or datetime.now(timezone.utc)).replace(tzinfo=None)
    decay_factor = 1.0
    if last_decay_at is not None:
        elapsed_days = max(0.0, (ref_now - last_decay_at.replace(tzinfo=None)).total_seconds() / 86400.0)
        decay_factor = math.exp(-decay_lambda * elapsed_days)

    decayed_sum = max(0.0, weighted_sum) * decay_factor
    decayed_weight = max(0.0, weight_total) * decay_factor
    trust = (alpha + decayed_sum) / (alpha + beta + decayed_weight)
    return round(max(0.0, min(1.0, trust)), 4)


def apply_verified_job_rating(
    provider,
    normalized_rating: float,
    now: datetime | None = None,
    decay_lambda: float = DEFAULT_DECAY_LAMBDA_PER_DAY,
) -> float:
    """Apply a verified service rating r_k in [0, 1] to a Provider using O(1) exponential decay."""
    ref_now = (now or datetime.now(timezone.utc)).replace(tzinfo=None)
    r_k = max(0.0, min(1.0, normalized_rating))

    decay_factor = 1.0
    if provider.last_trust_decay_at is not None:
        elapsed_days = max(
            0.0,
            (ref_now - provider.last_trust_decay_at.replace(tzinfo=None)).total_seconds() / 86400.0,
        )
        decay_factor = math.exp(-decay_lambda * elapsed_days)

    provider.bayesian_weighted_sum = (provider.bayesian_weighted_sum or 0.0) * decay_factor + r_k
    provider.bayesian_weight_total = (provider.bayesian_weight_total or 0.0) * decay_factor + 1.0
    provider.completed_jobs = (provider.completed_jobs or 0) + 1
    provider.last_trust_decay_at = ref_now

    new_trust = compute_bayesian_trust(
        completed_jobs=provider.completed_jobs,
        weighted_sum=provider.bayesian_weighted_sum,
        weight_total=provider.bayesian_weight_total,
        last_decay_at=provider.last_trust_decay_at,
        now=ref_now,
    )
    provider.rating = round(new_trust * 5.0, 2)
    return new_trust


def compute_utility_score(
    eta_minutes: float,
    tau_max_minutes: float,
    trust_score: float,
    distance_km: float,
    r_max_km: float,
    wt: float = WEIGHT_TIME,
    wr: float = WEIGHT_TRUST,
    wd: float = WEIGHT_DISTANCE,
) -> float:
    """
    Explainable multi-criteria utility score S_i from Eq. (11):
      S_i = w_t*(1 - tau_i/tau_max) + w_r*R_i(t) + w_d*(1 - d_H,i/r_max)
    """
    safe_tau_max = max(tau_max_minutes, 1e-6)
    safe_r_max = max(r_max_km, 1e-6)

    time_term = max(0.0, min(1.0, 1.0 - (eta_minutes / safe_tau_max)))
    trust_term = max(0.0, min(1.0, trust_score))
    dist_term = max(0.0, min(1.0, 1.0 - (distance_km / safe_r_max)))

    score = (wt * time_term) + (wr * trust_term) + (wd * dist_term)
    return round(max(0.0, min(1.0, score)), 4)
