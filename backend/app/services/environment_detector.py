"""
Zero-API-key Automatic Road & Weather Environment Detector for GISTALL.

Uses two free, unauthenticated public open-data endpoints in parallel with
strict timeouts and an in-memory per-cell cache (~1.1 km resolution):
- Open-Meteo Forecast API (weather_code, precipitation, visibility, temperature)
- OpenStreetMap Nominatim Reverse Geocode (road highway classification & urban/rural place type)

If network calls time out or fail (e.g. offline dead-zone), cleanly reverts to
deterministic offline heuristics so GISTALL dispatch never stalls (Section VI).
"""

from __future__ import annotations

import json
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import datetime, timezone

_ENV_CACHE: dict[tuple[float, float], tuple[dict, float]] = {}
_CACHE_TTL_SECONDS = 900  # 15 minutes
_HTTP_TIMEOUT_SECONDS = 1.6

_WMO_FOG_CODES = {45, 48}
_WMO_RAIN_CODES = {
    51, 53, 55, 56, 57,
    61, 63, 65, 66, 67,
    71, 73, 75, 77,
    80, 81, 82, 85, 86,
    95, 96, 99,
}

_MOTORWAY_TYPES = {"motorway", "motorway_link", "trunk", "trunk_link"}
_URBAN_TYPES = {
    "residential", "primary", "primary_link",
    "secondary", "secondary_link", "tertiary", "tertiary_link",
    "living_street", "service", "pedestrian",
}

_ROAD_LABELS = {
    "urban": "Urban Road",
    "motorway": "Motorway / Highway",
    "remote": "Remote / Rural Road",
}

_WEATHER_LABELS = {
    "clear": "Clear",
    "rain": "Rain / Wet Road",
    "fog": "Low-Visibility Fog",
}


@dataclass(frozen=True)
class EnvironmentContext:
    road_env: str
    weather: str
    road_label: str
    weather_label: str
    temperature_c: float | None
    visibility_m: float | None
    source: str


def _fetch_open_meteo(lat: float, lng: float) -> dict | None:
    query = urllib.parse.urlencode({
        "latitude": round(lat, 4),
        "longitude": round(lng, 4),
        "current": "temperature_2m,weather_code,precipitation,visibility",
    })
    url = f"https://api.open-meteo.com/v1/forecast?{query}"
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "GISTALL-Roadside-Assistance/1.0"},
    )
    try:
        with urllib.request.urlopen(req, timeout=_HTTP_TIMEOUT_SECONDS) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
            return payload.get("current")
    except Exception:
        return None


def _fetch_nominatim(lat: float, lng: float) -> dict | None:
    query = urllib.parse.urlencode({
        "format": "jsonv2",
        "lat": round(lat, 5),
        "lon": round(lng, 5),
        "zoom": 16,
        "addressdetails": 1,
    })
    url = f"https://nominatim.openstreetmap.org/reverse?{query}"
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "GISTALL-Roadside-Assistance/1.0"},
    )
    try:
        with urllib.request.urlopen(req, timeout=_HTTP_TIMEOUT_SECONDS) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except Exception:
        return None


def _classify_weather(current: dict | None, latitude: float) -> tuple[str, float | None, float | None, bool]:
    if current:
        code = current.get("weather_code")
        precip = current.get("precipitation")
        vis = current.get("visibility")
        temp = current.get("temperature_2m")

        if (code in _WMO_FOG_CODES) or (isinstance(vis, (int, float)) and vis < 1000.0):
            return "fog", temp, vis, True
        if (code in _WMO_RAIN_CODES) or (isinstance(precip, (int, float)) and precip > 0.2):
            return "rain", temp, vis, True
        return "clear", temp, vis, True

    # Offline deterministic climate fallback (northern plains early-morning winter fog heuristic)
    now = datetime.now(timezone.utc)
    ist_hour = (now.hour + (now.minute + 30) // 60 + 5) % 24
    if now.month in (12, 1) and latitude >= 23.5 and 4 <= ist_hour <= 8:
        return "fog", None, None, False
    return "clear", None, None, False


def _classify_osm_road(osm_data: dict | None) -> tuple[str, bool]:
    if not osm_data:
        return "urban", False

    osm_type = (osm_data.get("type") or "").lower()
    address = osm_data.get("address") or {}
    road_name = (address.get("road") or "").lower()

    if osm_type in _MOTORWAY_TYPES or any(
        kw in road_name for kw in ("expressway", "motorway", "highway", "nh-", "nh ")
    ):
        return "motorway", True

    if address.get("city") or address.get("town") or address.get("suburb") or osm_type in _URBAN_TYPES:
        return "urban", True

    if address.get("village") or address.get("hamlet") or osm_type in {"track", "unclassified", "path"}:
        return "remote", True

    return "urban", True


def detect_environment(
    latitude: float,
    longitude: float,
    road_env_override: str = "auto",
    weather_override: str = "auto",
    allow_network: bool = True,
) -> EnvironmentContext:
    """
    Resolve road_env ('urban'|'motorway'|'remote') and weather ('clear'|'rain'|'fog').
    Explicit overrides ('urban', 'rain', etc.) bypass automatic detection.
    """
    need_road = road_env_override == "auto"
    need_weather = weather_override == "auto"

    if not need_road and not need_weather:
        r_key = road_env_override if road_env_override in _ROAD_LABELS else "urban"
        w_key = weather_override if weather_override in _WEATHER_LABELS else "clear"
        return EnvironmentContext(
            road_env=r_key,
            weather=w_key,
            road_label=_ROAD_LABELS[r_key],
            weather_label=_WEATHER_LABELS[w_key],
            temperature_c=None,
            visibility_m=None,
            source="manual-override",
        )

    cache_key = (round(latitude, 2), round(longitude, 2))
    now_ts = time.time()
    cached_entry = _ENV_CACHE.get(cache_key)

    if cached_entry and (now_ts - cached_entry[1]) < _CACHE_TTL_SECONDS:
        raw = cached_entry[0]
        source = "cached"
    elif allow_network:
        weather_data = None
        osm_data = None
        with ThreadPoolExecutor(max_workers=2) as pool:
            f_weather = pool.submit(_fetch_open_meteo, latitude, longitude) if need_weather else None
            f_osm = pool.submit(_fetch_nominatim, latitude, longitude) if need_road else None
            if f_weather is not None:
                weather_data = f_weather.result()
            if f_osm is not None:
                osm_data = f_osm.result()

        w_det, temp_c, vis_m, w_live = _classify_weather(weather_data, latitude)
        r_det, r_live = _classify_osm_road(osm_data)
        raw = {
            "road_env": r_det,
            "weather": w_det,
            "temperature_c": temp_c,
            "visibility_m": vis_m,
            "w_live": w_live,
            "r_live": r_live,
        }
        # Only cache when at least one live source succeeded so transient blips self-heal quickly
        if w_live or r_live:
            _ENV_CACHE[cache_key] = (raw, now_ts)
        source = (
            "open-meteo+osm"
            if (w_live and r_live)
            else "open-meteo"
            if w_live
            else "osm-fallback"
            if r_live
            else "offline-fallback"
        )
    else:
        w_det, temp_c, vis_m, _ = _classify_weather(None, latitude)
        raw = {
            "road_env": "urban",
            "weather": w_det,
            "temperature_c": temp_c,
            "visibility_m": vis_m,
        }
        source = "offline-fallback"

    final_road = raw["road_env"] if need_road else road_env_override
    final_weather = raw["weather"] if need_weather else weather_override
    if final_road not in _ROAD_LABELS:
        final_road = "urban"
    if final_weather not in _WEATHER_LABELS:
        final_weather = "clear"

    temp_val = raw.get("temperature_c")
    weather_lbl = _WEATHER_LABELS[final_weather]
    if isinstance(temp_val, (int, float)):
        weather_lbl = f"{weather_lbl} ({round(temp_val)}°C)"

    if not need_road or not need_weather:
        source = f"{source}+override"

    return EnvironmentContext(
        road_env=final_road,
        weather=final_weather,
        road_label=_ROAD_LABELS[final_road],
        weather_label=weather_lbl,
        temperature_c=temp_val,
        visibility_m=raw.get("visibility_m"),
        source=source,
    )
