from pydantic import BaseModel


class EnvironmentResponse(BaseModel):
    road_env: str
    weather: str
    road_label: str
    weather_label: str
    temperature_c: float | None = None
    visibility_m: float | None = None
    traffic_factor: float
    weather_factor: float
    source: str


class NearbyProviderResponse(BaseModel):
    id: int
    business_name: str
    contact_name: str
    phone: str
    service_type: str
    latitude: float
    longitude: float
    rating: float
    is_available: bool
    distance: str
    geohash: str | None = None
    bayesian_trust: float = 0.5
    completed_jobs: int = 0
    estimated_eta_minutes: float | None = None
    road_distance_km: float | None = None
    utility_score: float | None = None
    traffic_factor: float = 1.0
    weather_factor: float = 1.0
    astar_nodes_explored: int | None = None
    dijkstra_nodes_explored: int | None = None
    dispatch_latency_ms: float | None = None
    detected_road_env: str | None = None
    detected_weather: str | None = None
    road_label: str | None = None
    weather_label: str | None = None
    temperature_c: float | None = None
    environment_source: str | None = None


class EkfReadingInput(BaseModel):
    dt: float = 1.0
    satellites: int = 8
    pdop: float = 1.5
    hdop: float = 1.2
    gnss_lat: float | None = None
    gnss_lng: float | None = None
    wifi_lat: float | None = None
    wifi_lng: float | None = None
    wifi_rssi_std_m: float = 9.0
    imu_ax: float = 0.0
    imu_ay: float = 0.0
    signal_loss_seconds: float = 0.0


class EkfFilterRequest(BaseModel):
    origin_lat: float
    origin_lng: float
    readings: list[EkfReadingInput]


class EkfFilterResponse(BaseModel):
    latitude: float
    longitude: float
    velocity_mps: float
    active_mode: str
    uncertainty_m: float
    rejected_outliers: int
    steps_processed: int
