from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    status,
)
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database.dependencies import get_db
from app.models.user import User
from app.schemas.provider import (
    ProviderAvailabilityUpdate,
    ProviderCreate,
    ProviderResponse,
    ProviderUpdate,
)
from app.security.dependencies import (
    assert_provider_access,
    require_roles,
)
from app.security.rate_limit import enforce_rate_limit
from app.services.payment_service import sync_geofence_for_provider
from app.services.provider_service import (
    create_provider,
    delete_provider,
    get_provider,
    get_provider_by_phone,
    get_provider_for_user,
    get_providers,
    update_provider,
)


router = APIRouter(
    prefix="/providers",
    tags=["Providers"],
)


@router.post(
    "",
    response_model=ProviderResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_provider_endpoint(
    provider_data: ProviderCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("mechanic", "admin")),
):
    """
    Create a roadside service provider.
    """
    enforce_rate_limit(
        db,
        scope="provider_create",
        identifier=str(current_user.id),
        max_requests=5,
        window_seconds=300,
        detail_prefix="Too many workshop creation attempts",
    )
    is_mechanic = (current_user.role or "").lower() == "mechanic"
    if is_mechanic and get_provider_for_user(db, current_user) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A provider profile is already linked to this mechanic account",
        )

    existing_provider = get_provider_by_phone(
        db,
        provider_data.phone,
    )

    if existing_provider:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Provider phone number already exists",
        )

    provider = create_provider(
        db=db,
        business_name=provider_data.business_name,
        contact_name=provider_data.contact_name,
        phone=provider_data.phone,
        service_type=provider_data.service_type.value,
        latitude=provider_data.latitude,
        longitude=provider_data.longitude,
        user_id=current_user.id if is_mechanic else None,
    )

    return provider


@router.get(
    "/me",
    response_model=ProviderResponse,
)
def get_my_provider(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("mechanic", "admin")),
):
    """
    Return the service provider profile belonging to the current mechanic.
    """
    provider = get_provider_for_user(db, current_user)
    if provider is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Provider profile not found for this user",
        )
    return provider


@router.get(
    "",
    response_model=list[ProviderResponse],
)
def list_providers(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("mechanic", "admin")),
):
    """
    Admins see all providers; mechanics see only their own provider profile.
    """
    if (current_user.role or "").lower() == "admin":
        return get_providers(db)

    own = get_provider_for_user(db, current_user)
    return [own] if own is not None else []


@router.get(
    "/{provider_id}",
    response_model=ProviderResponse,
)
def get_provider_endpoint(
    provider_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("mechanic", "admin")),
):
    """
    Get provider by ID (admin or owning mechanic).
    """
    provider = get_provider(
        db,
        provider_id,
    )

    if provider is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Provider not found",
        )

    return assert_provider_access(db, provider, current_user)


@router.patch(
    "/{provider_id}",
    response_model=ProviderResponse,
)
def update_provider_endpoint(
    provider_id: int,
    provider_data: ProviderUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("mechanic", "admin")),
):
    """
    Update provider information (admin or owning mechanic).
    """
    provider = get_provider(
        db,
        provider_id,
    )

    if provider is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Provider not found",
        )

    assert_provider_access(db, provider, current_user)

    update_data = provider_data.model_dump(
        exclude_unset=True
    )

    if not update_data:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No fields provided for update",
        )

    if "service_type" in update_data:
        update_data["service_type"] = (
            update_data["service_type"].value
        )

    if "phone" in update_data:
        existing_provider = get_provider_by_phone(
            db,
            update_data["phone"],
        )

        if (
            existing_provider
            and existing_provider.id != provider.id
        ):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Provider phone number already exists",
            )

    try:
        updated = update_provider(
            db=db,
            provider=provider,
            update_data=update_data,
        )
        if "latitude" in update_data or "longitude" in update_data:
            sync_geofence_for_provider(db, updated)
        return updated

    except IntegrityError:
        db.rollback()

        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Provider phone number already exists",
        )


@router.patch(
    "/{provider_id}/availability",
    response_model=ProviderResponse,
)
def update_availability(
    provider_id: int,
    availability_data: ProviderAvailabilityUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("mechanic", "admin")),
):
    """
    Change provider availability (admin or owning mechanic).
    """
    provider = get_provider(
        db,
        provider_id,
    )

    if provider is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Provider not found",
        )

    assert_provider_access(db, provider, current_user)

    return update_provider(
        db=db,
        provider=provider,
        update_data={
            "is_available": (
                availability_data.is_available
            )
        },
    )


@router.delete(
    "/{provider_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_provider_endpoint(
    provider_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("mechanic", "admin")),
):
    """
    Delete provider (admin or owning mechanic).
    """
    provider = get_provider(
        db,
        provider_id,
    )

    if provider is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Provider not found",
        )

    assert_provider_access(db, provider, current_user)

    delete_provider(
        db,
        provider,
    )

    return None
