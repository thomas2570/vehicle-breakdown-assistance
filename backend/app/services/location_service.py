from __future__ import annotations

import time
from dataclasses import dataclass

from geoalchemy2 import Geography
from sqlalchemy import cast, func
from sqlalchemy.orm import Session

from app.database.database import IS_SQLITE
from app.models.provider import Provider
from app.schemas.location import NearbyProviderResponse
from app.services.environment_detector import EnvironmentContext, detect_environment
from app.services.gistall_engine import (
    TOP_K_CANDIDATES,
    compute_astar_road_eta,
    compute_bayesian_trust,
    compute_utility_score,
    encode_geohash,
    geohash_neighbors,
    haversine_meters,
)


@dataclass
class RankedProviderResult:
    provider: Provider
    distance_meters: float
    utility_score: float
    eta_minutes: float
    road_distance_km: float
    bayesian_trust: float
    traffic_factor: float
    weather_factor: float
    astar_nodes_explored: int
    dijkstra_nodes_explored: int
    geohash: str


def find_nearby_providers(
    db: Session,
    latitude: float,
    longitude: float,
    radius_km: float = 20.0,
    service_type: str | None = None,
    top_k: int = TOP_K_CANDIDATES,
) -> list[tuple[Provider, float]]:
    """
    GISTALL Stage 1 (Geohash-6 prefix check) + Stage 2 (Spherical Haversine /
    PostGIS ST_DWithin filtering up to r_max and capping at Top K = 15).
    """
    radius_meters = radius_km * 1000.0
    target_cells = geohash_neighbors(encode_geohash(latitude, longitude))

    if IS_SQLITE:
        query = db.query(Provider).filter(Provider.is_available.is_(True))
        if service_type:
            query = query.filter(Provider.service_type == service_type)
        # Tight radius (< 1.8 km): leverage Geohash-6 + neighbors directly for Stage 1 screening
        if radius_km <= 1.8:
            query = query.filter(
                Provider.geohash.in_(target_cells) | Provider.geohash.is_(None)
            )

        matches: list[tuple[Provider, float]] = []
        for provider in query.all():
            dist = haversine_meters(
                latitude,
                longitude,
                provider.latitude,
                provider.longitude,
            )
            if dist <= radius_meters:
                matches.append((provider, dist))
        matches.sort(key=lambda item: item[1])
        return matches[:top_k]

    user_location = cast(
        func.ST_SetSRID(
            func.ST_MakePoint(longitude, latitude),
            4326,
        ),
        Geography(geometry_type="POINT", srid=4326),
    )

    distance = func.ST_Distance(
        Provider.location,
        user_location,
    )

    query = (
        db.query(
            Provider,
            distance.label("distance_meters"),
        )
        .filter(Provider.is_available.is_(True))
        .filter(
            func.ST_DWithin(
                Provider.location,
                user_location,
                radius_meters,
            )
        )
    )

    if service_type:
        query = query.filter(Provider.service_type == service_type)

    rows = query.order_by(distance.asc()).limit(top_k).all()
    return [(provider, float(dist)) for provider, dist in rows]


def find_offline_directory_providers(
    db: Session,
    latitude: float,
    longitude: float,
    radius_km: float = 100.0,
    limit: int = 100,
) -> list[NearbyProviderResponse]:
    """
    Return ALL registered workshops (both online and offline) within radius_km
    so stranded drivers in dead zones can view phone numbers and place 1-tap calls.
    Online workshops appear first, then sorted by distance.
    """
    radius_meters = radius_km * 1000.0
    rows_with_dist: list[tuple[Provider, float]] = []

    if IS_SQLITE:
        for provider in db.query(Provider).all():
            dist = haversine_meters(
                latitude,
                longitude,
                provider.latitude,
                provider.longitude,
            )
            if dist <= radius_meters:
                rows_with_dist.append((provider, dist))
        rows_with_dist.sort(
            key=lambda item: (0 if item[0].is_available else 1, item[1])
        )
        rows_with_dist = rows_with_dist[:limit]
    else:
        user_location = cast(
            func.ST_SetSRID(
                func.ST_MakePoint(longitude, latitude),
                4326,
            ),
            Geography(geometry_type="POINT", srid=4326),
        )
        distance = func.ST_Distance(Provider.location, user_location)
        pg_rows = (
            db.query(Provider, distance.label("distance_meters"))
            .filter(func.ST_DWithin(Provider.location, user_location, radius_meters))
            .order_by(Provider.is_available.desc(), distance.asc())
            .limit(limit)
            .all()
        )
        rows_with_dist = [(provider, float(dist)) for provider, dist in pg_rows]

    responses: list[NearbyProviderResponse] = []
    for provider, dist_m in rows_with_dist:
        dist_km = dist_m / 1000.0
        trust = compute_bayesian_trust(
            completed_jobs=getattr(provider, "completed_jobs", 0) or 0,
            weighted_sum=getattr(provider, "bayesian_weighted_sum", 0.0) or 0.0,
            weight_total=getattr(provider, "bayesian_weight_total", 0.0) or 0.0,
            last_decay_at=getattr(provider, "last_trust_decay_at", None),
            legacy_rating=getattr(provider, "rating", 0.0) or 0.0,
        )
        gh = getattr(provider, "geohash", None) or encode_geohash(
            provider.latitude, provider.longitude
        )
        responses.append(
            NearbyProviderResponse(
                id=provider.id,
                business_name=provider.business_name,
                contact_name=provider.contact_name,
                phone=provider.phone,
                service_type=provider.service_type,
                latitude=provider.latitude,
                longitude=provider.longitude,
                rating=provider.rating,
                is_available=bool(provider.is_available),
                distance=(
                    f"{round(dist_km, 2)} km"
                    if dist_m >= 1000
                    else f"{round(dist_m)} m"
                ),
                geohash=gh,
                bayesian_trust=trust,
                completed_jobs=getattr(provider, "completed_jobs", 0) or 0,
            )
        )
    return responses


def rank_providers(
    providers_with_distance: list[tuple[Provider, float]],
    target_latitude: float | None = None,
    target_longitude: float | None = None,
    radius_km: float = 20.0,
    road_env: str = "urban",
    weather: str = "clear",
) -> list[RankedProviderResult]:
    """
    GISTALL Stage 3: Time-aware A* ETA + Laplace-smoothed Bayesian trust +
    Multi-criteria utility score ranking S_i = 0.50*(1-tau/tau_max) + 0.35*R + 0.15*(1-d/r_max).
    """
    if not providers_with_distance:
        return []

    evaluated = []
    for provider, distance_m in providers_with_distance:
        dist_m = float(distance_m)
        dist_km = dist_m / 1000.0
        goal_lat = target_latitude if target_latitude is not None else provider.latitude
        goal_lng = target_longitude if target_longitude is not None else provider.longitude

        route_info = compute_astar_road_eta(
            start_lat=provider.latitude,
            start_lng=provider.longitude,
            goal_lat=goal_lat,
            goal_lng=goal_lng,
            road_env=road_env,
            weather=weather,
        )
        trust = compute_bayesian_trust(
            completed_jobs=getattr(provider, "completed_jobs", 0) or 0,
            weighted_sum=getattr(provider, "bayesian_weighted_sum", 0.0) or 0.0,
            weight_total=getattr(provider, "bayesian_weight_total", 0.0) or 0.0,
            last_decay_at=getattr(provider, "last_trust_decay_at", None),
            legacy_rating=getattr(provider, "rating", 0.0) or 0.0,
        )
        gh = getattr(provider, "geohash", None) or encode_geohash(
            provider.latitude, provider.longitude
        )
        evaluated.append((provider, dist_m, dist_km, route_info, trust, gh))

    raw_max_eta = max(item[3].eta_minutes for item in evaluated)
    # Prevent single-candidate ETA term from collapsing to zero when len == 1
    tau_max = max(raw_max_eta * 1.25, 5.0) if len(evaluated) == 1 else max(raw_max_eta, 1.0)
    r_max_km = max(radius_km, 1.0)

    ranked: list[RankedProviderResult] = []
    for provider, dist_m, dist_km, route_info, trust, gh in evaluated:
        score = compute_utility_score(
            eta_minutes=route_info.eta_minutes,
            tau_max_minutes=tau_max,
            trust_score=trust,
            distance_km=dist_km,
            r_max_km=r_max_km,
        )
        ranked.append(
            RankedProviderResult(
                provider=provider,
                distance_meters=dist_m,
                utility_score=score,
                eta_minutes=route_info.eta_minutes,
                road_distance_km=route_info.road_distance_km,
                bayesian_trust=trust,
                traffic_factor=route_info.traffic_factor,
                weather_factor=route_info.weather_factor,
                astar_nodes_explored=route_info.astar_nodes_explored,
                dijkstra_nodes_explored=route_info.dijkstra_nodes_explored,
                geohash=gh,
            )
        )

    ranked.sort(key=lambda item: item.utility_score, reverse=True)
    return ranked


def dispatch_and_rank_providers(
    db: Session,
    latitude: float,
    longitude: float,
    radius_km: float = 20.0,
    service_type: str | None = None,
    road_env: str = "auto",
    weather: str = "auto",
    allow_env_network: bool = True,
) -> tuple[list[RankedProviderResult], float, EnvironmentContext]:
    """
    Resolve road/weather context (auto via Open-Meteo + OSM or manual override),
    then time the GISTALL 3-stage dispatch pipeline and return
    (ranked_candidates, execution_latency_ms, env_context).
    """
    env_ctx = detect_environment(
        latitude=latitude,
        longitude=longitude,
        road_env_override=road_env,
        weather_override=weather,
        allow_network=allow_env_network,
    )

    t0 = time.perf_counter()
    nearby = find_nearby_providers(
        db=db,
        latitude=latitude,
        longitude=longitude,
        radius_km=radius_km,
        service_type=service_type,
    )
    ranked = rank_providers(
        nearby,
        target_latitude=latitude,
        target_longitude=longitude,
        radius_km=radius_km,
        road_env=env_ctx.road_env,
        weather=env_ctx.weather,
    )
    latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    return ranked, latency_ms, env_ctx


def to_nearby_provider_responses(
    ranked: list[RankedProviderResult],
    latency_ms: float | None = None,
    env_ctx: EnvironmentContext | None = None,
) -> list[NearbyProviderResponse]:
    """Serialize ranked GISTALL provider results for API responses."""
    return [
        NearbyProviderResponse(
            id=item.provider.id,
            business_name=item.provider.business_name,
            contact_name=item.provider.contact_name,
            phone=item.provider.phone,
            service_type=item.provider.service_type,
            latitude=item.provider.latitude,
            longitude=item.provider.longitude,
            rating=item.provider.rating,
            is_available=item.provider.is_available,
            distance=(
                f"{round(item.distance_meters / 1000, 2)} km"
                if item.distance_meters >= 1000
                else f"{round(item.distance_meters)} m"
            ),
            geohash=item.geohash,
            bayesian_trust=item.bayesian_trust,
            completed_jobs=getattr(item.provider, "completed_jobs", 0) or 0,
            estimated_eta_minutes=item.eta_minutes,
            road_distance_km=item.road_distance_km,
            utility_score=item.utility_score,
            traffic_factor=item.traffic_factor,
            weather_factor=item.weather_factor,
            astar_nodes_explored=item.astar_nodes_explored,
            dijkstra_nodes_explored=item.dijkstra_nodes_explored,
            dispatch_latency_ms=latency_ms,
            detected_road_env=env_ctx.road_env if env_ctx else None,
            detected_weather=env_ctx.weather if env_ctx else None,
            road_label=env_ctx.road_label if env_ctx else None,
            weather_label=env_ctx.weather_label if env_ctx else None,
            temperature_c=env_ctx.temperature_c if env_ctx else None,
            environment_source=env_ctx.source if env_ctx else None,
        )
        for item in ranked
    ]
