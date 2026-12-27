from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session

from app.database.dependencies import get_db
from app.schemas.location import (
    EkfFilterRequest,
    EkfFilterResponse,
    EnvironmentResponse,
    NearbyProviderResponse,
)
from app.security.dependencies import get_current_user
from app.security.rate_limit import enforce_rate_limit, get_client_ip
from app.services.ekf_locator import HybridEkfLocator, SensorReading
from app.services.environment_detector import detect_environment
from app.services.gistall_engine import (
    WEATHER_MULTIPLIERS,
    get_hourly_traffic_multiplier,
)
from app.services.location_service import (
    dispatch_and_rank_providers,
    find_offline_directory_providers,
    to_nearby_provider_responses,
)

router = APIRouter(
    prefix="/location",
    tags=["Location"],
)


@router.get(
    "/environment",
    response_model=EnvironmentResponse,
)
def detect_location_environment(
    request: Request,
    latitude: float = Query(..., ge=-90, le=90),
    longitude: float = Query(..., ge=-180, le=180),
    road_env: str = Query(
        default="auto",
        pattern="^(auto|urban|motorway|remote)$",
    ),
    weather: str = Query(
        default="auto",
        pattern="^(auto|clear|rain|fog)$",
    ),
    db: Session = Depends(get_db),
):
    """
    Auto-detect live road type (urban/motorway/remote) and weather (clear/rain/fog)
    for given GPS coordinates using free keyless Open-Meteo + OSM data with safe
    offline fallback.
    """
    enforce_rate_limit(
        db,
        scope="loc_ip",
        identifier=get_client_ip(request),
        max_requests=90,
        window_seconds=60,
        lockout_seconds=60,
        detail_prefix="Too many location lookup requests",
    )
    ctx = detect_environment(
        latitude=latitude,
        longitude=longitude,
        road_env_override=road_env,
        weather_override=weather,
    )
    return EnvironmentResponse(
        road_env=ctx.road_env,
        weather=ctx.weather,
        road_label=ctx.road_label,
        weather_label=ctx.weather_label,
        temperature_c=ctx.temperature_c,
        visibility_m=ctx.visibility_m,
        traffic_factor=round(get_hourly_traffic_multiplier(ctx.road_env), 2),
        weather_factor=WEATHER_MULTIPLIERS.get(ctx.weather, 1.0),
        source=ctx.source,
    )


@router.get(
    "/nearby-providers",
    response_model=list[NearbyProviderResponse],
)
def nearby_providers(
    request: Request,
    latitude: float = Query(
        ...,
        ge=-90,
        le=90,
    ),
    longitude: float = Query(
        ...,
        ge=-180,
        le=180,
    ),
    radius_km: float = Query(
        20.0,
        gt=0,
        le=100,
    ),
    service_type: str | None = Query(
        default=None,
    ),
    road_env: str = Query(
        default="auto",
        pattern="^(auto|urban|motorway|remote)$",
    ),
    weather: str = Query(
        default="auto",
        pattern="^(auto|clear|rain|fog)$",
    ),
    db: Session = Depends(get_db),
):
    """
    GISTALL 3-stage location search: Geohash-6 -> Haversine Top K=15 ->
    Time-aware A* ETA (with automatic weather & road sensing) + Bayesian S_i.
    """
    enforce_rate_limit(
        db,
        scope="loc_ip",
        identifier=get_client_ip(request),
        max_requests=90,
        window_seconds=60,
        lockout_seconds=60,
        detail_prefix="Too many nearby mechanic requests",
    )
    ranked, latency_ms, env_ctx = dispatch_and_rank_providers(
        db=db,
        latitude=latitude,
        longitude=longitude,
        radius_km=radius_km,
        service_type=service_type,
        road_env=road_env,
        weather=weather,
    )

    return to_nearby_provider_responses(
        ranked,
        latency_ms=latency_ms,
        env_ctx=env_ctx,
    )


@router.get(
    "/offline-directory",
    response_model=list[NearbyProviderResponse],
)
def offline_directory(
    request: Request,
    latitude: float = Query(..., ge=-90, le=90),
    longitude: float = Query(..., ge=-180, le=180),
    radius_km: float = Query(100.0, gt=0, le=100),
    limit: int = Query(100, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """
    Cacheable directory of ALL registered workshops (online + offline) within
    radius_km (default 100 km) so drivers retain full contact info in dead zones.
    """
    enforce_rate_limit(
        db,
        scope="loc_ip",
        identifier=get_client_ip(request),
        max_requests=90,
        window_seconds=60,
        lockout_seconds=60,
        detail_prefix="Too many directory requests",
    )
    return find_offline_directory_providers(
        db=db,
        latitude=latitude,
        longitude=longitude,
        radius_km=radius_km,
        limit=limit,
    )


@router.post(
    "/ekf-filter",
    response_model=EkfFilterResponse,
)
def filter_hybrid_location(
    request: Request,
    payload: EkfFilterRequest,
    db: Session = Depends(get_db),
):
    """
    Run discrete Extended Kalman Filter (Eq. 1-5) across sequential multi-sensor
    readings with automatic GNSS/WiFi/Cell/IMU switching and 3-sigma outlier gate.
    """
    enforce_rate_limit(
        db,
        scope="loc_ip",
        identifier=get_client_ip(request),
        max_requests=90,
        window_seconds=60,
        lockout_seconds=60,
        detail_prefix="Too many EKF filter requests",
    )
    ekf = HybridEkfLocator(payload.origin_lat, payload.origin_lng)
    rejected = 0
    last_out = None
    for item in payload.readings[:120]:
        out = ekf.step(
            SensorReading(
                dt=item.dt,
                satellites=item.satellites,
                pdop=item.pdop,
                hdop=item.hdop,
                gnss_lat=item.gnss_lat,
                gnss_lng=item.gnss_lng,
                wifi_lat=item.wifi_lat,
                wifi_lng=item.wifi_lng,
                wifi_rssi_std_m=item.wifi_rssi_std_m,
                imu_ax=item.imu_ax,
                imu_ay=item.imu_ay,
                signal_loss_seconds=item.signal_loss_seconds,
            )
        )
        if out.rejected_outlier:
            rejected += 1
        last_out = out

    if last_out is None:
        return EkfFilterResponse(
            latitude=payload.origin_lat,
            longitude=payload.origin_lng,
            velocity_mps=0.0,
            active_mode="Static_Guess",
            uncertainty_m=15.0,
            rejected_outliers=0,
            steps_processed=0,
        )

    return EkfFilterResponse(
        latitude=last_out.latitude,
        longitude=last_out.longitude,
        velocity_mps=last_out.velocity_mps,
        active_mode=last_out.active_mode,
        uncertainty_m=last_out.uncertainty_m,
        rejected_outliers=rejected,
        steps_processed=len(payload.readings[:120]),
    )
