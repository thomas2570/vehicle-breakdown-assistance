import math

from geoalchemy2 import Geography
from sqlalchemy import cast, func
from sqlalchemy.orm import Session

from app.database.database import IS_SQLITE
from app.models.provider import Provider


def _haversine_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    earth_radius_m = 6_371_000.0
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)
    a = (
        math.sin(d_phi / 2) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2) ** 2
    )
    return 2 * earth_radius_m * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def find_nearby_providers(
    db: Session,
    latitude: float,
    longitude: float,
    radius_km: float = 10.0,
    service_type: str | None = None,
):
    radius_meters = radius_km * 1000

    if IS_SQLITE:
        query = db.query(Provider).filter(Provider.is_available.is_(True))
        if service_type:
            query = query.filter(Provider.service_type == service_type)
        matches = []
        for provider in query.all():
            dist = _haversine_meters(
                latitude,
                longitude,
                provider.latitude,
                provider.longitude,
            )
            if dist <= radius_meters:
                matches.append((provider, dist))
        return sorted(matches, key=lambda item: item[1])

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
        query = query.filter(
            Provider.service_type == service_type
        )

    return query.order_by(
        distance.asc()
    ).all()
    
    
def rank_providers(
    providers_with_distance: list,
) -> list:
    if not providers_with_distance:
        return []

    max_distance = max(
        float(distance)
        for _, distance in providers_with_distance
    )

    ranked = []

    for provider, distance in providers_with_distance:
        distance = float(distance)

        # 1.0 = closest, 0.0 = farthest
        if max_distance == 0:
            distance_score = 1.0
        else:
            distance_score = 1 - (distance / max_distance)

        # Rating is 0-5
        rating_score = provider.rating / 5.0

        final_score = (
            0.60 * distance_score
            + 0.40 * rating_score
        )

        ranked.append(
            (
                provider,
                distance,
                round(final_score, 4),
            )
        )

    return sorted(
        ranked,
        key=lambda item: item[2],
        reverse=True,
    )