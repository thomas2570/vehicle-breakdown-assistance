from datetime import datetime, timezone

from geoalchemy2.elements import WKTElement
from sqlalchemy.orm import Session

from app.database.database import IS_SQLITE
from app.models.provider import Provider
from app.services.gistall_engine import encode_geohash


def build_location(
    latitude: float,
    longitude: float,
) -> WKTElement | str:
    """
    Convert latitude/longitude into a PostGIS POINT (or WKT string in SQLite fallback).

    PostGIS expects:
        POINT(longitude latitude)
    """
    wkt = f"POINT({longitude} {latitude})"
    if IS_SQLITE:
        return wkt

    return WKTElement(
        wkt,
        srid=4326,
    )


def get_provider_by_phone(
    db: Session,
    phone: str,
) -> Provider | None:
    """
    Find provider using phone number.
    """

    return (
        db.query(Provider)
        .filter(Provider.phone == phone)
        .first()
    )


def create_provider(
    db: Session,
    business_name: str,
    contact_name: str,
    phone: str,
    service_type: str,
    latitude: float,
    longitude: float,
    user_id: int | None = None,
) -> Provider:
    """
    Create a provider with a PostGIS location.
    """

    provider = Provider(
        user_id=user_id,
        business_name=business_name,
        contact_name=contact_name,
        phone=phone,
        service_type=service_type,
        latitude=latitude,
        longitude=longitude,
        location=build_location(
            latitude=latitude,
            longitude=longitude,
        ),
        geohash=encode_geohash(latitude, longitude),
        rating=0.0,
        is_available=True,
    )

    db.add(provider)
    db.commit()
    db.refresh(provider)

    return provider


def get_provider_for_user(
    db: Session,
    user,
) -> Provider | None:
    """
    Find the Provider owned by a mechanic user (by user_id or legacy phone match).
    """
    from app.security.dependencies import normalize_phone

    by_user_id = (
        db.query(Provider)
        .filter(Provider.user_id == user.id)
        .order_by(Provider.id.desc())
        .first()
    )
    if by_user_id is not None:
        return by_user_id

    user_phone = normalize_phone(getattr(user, "phone", None))
    if not user_phone:
        return None

    for candidate in db.query(Provider).order_by(Provider.id.desc()).all():
        prov_phone = normalize_phone(candidate.phone)
        if prov_phone and (
            prov_phone == user_phone
            or (len(user_phone) >= 10 and len(prov_phone) >= 10 and user_phone[-10:] == prov_phone[-10:])
        ):
            if candidate.user_id is None:
                candidate.user_id = user.id
                db.commit()
                db.refresh(candidate)
            return candidate

    return None


def get_providers(
    db: Session,
) -> list[Provider]:
    """
    Return all providers.
    """

    return (
        db.query(Provider)
        .order_by(Provider.id.desc())
        .all()
    )


def get_provider(
    db: Session,
    provider_id: int,
) -> Provider | None:
    """
    Return provider by ID.
    """

    return (
        db.query(Provider)
        .filter(Provider.id == provider_id)
        .first()
    )


def update_provider(
    db: Session,
    provider: Provider,
    update_data: dict,
) -> Provider:
    """
    Update provider fields.

    If latitude or longitude changes,
    update the PostGIS location as well.
    """

    latitude = update_data.get(
        "latitude",
        provider.latitude,
    )

    longitude = update_data.get(
        "longitude",
        provider.longitude,
    )

    for field, value in update_data.items():
        setattr(provider, field, value)

    if (
        "latitude" in update_data
        or "longitude" in update_data
    ):
        provider.location = build_location(
            latitude=latitude,
            longitude=longitude,
        )
        provider.geohash = encode_geohash(latitude, longitude)

    provider.updated_at = datetime.now(timezone.utc).replace(tzinfo=None)
    db.commit()
    db.refresh(provider)

    return provider


def delete_provider(
    db: Session,
    provider: Provider,
) -> None:
    """
    Delete provider.
    """

    db.delete(provider)
    db.commit()