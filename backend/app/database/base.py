from sqlalchemy import MetaData
from sqlalchemy.orm import DeclarativeBase

from app.database.database import ACTIVE_DB_SCHEMA, IS_SQLITE


class Base(DeclarativeBase):
    """
    Base class for all SQLAlchemy ORM models.
    Uses a dedicated schema (e.g. 'roadside_api') on PostgreSQL when configured
    or auto-isolated from existing template schemas like Supabase's public.users.
    """

    metadata = MetaData(
        schema=None
        if (IS_SQLITE or ACTIVE_DB_SCHEMA == "public")
        else ACTIVE_DB_SCHEMA
    )
