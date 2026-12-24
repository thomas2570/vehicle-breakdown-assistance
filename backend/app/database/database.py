import logging
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

from app.config import settings

logger = logging.getLogger(__name__)


def _resolve_database_url() -> tuple[str, bool]:
    """
    Use the configured PostgreSQL/PostGIS database when reachable.
    In development, fall back to a local SQLite database if PostgreSQL
    is not running yet so the app remains usable end-to-end.
    """
    configured_url = settings.database_url

    if configured_url.startswith("sqlite"):
        return configured_url, True

    connect_args = {"connect_timeout": 2} if configured_url.startswith("postgresql") else {}
    probe_engine = create_engine(configured_url, connect_args=connect_args)
    try:
        with probe_engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return configured_url, False
    except Exception as exc:
        if settings.app_env == "development":
            logger.warning(
                "PostgreSQL is unreachable (%s). Falling back to local SQLite (./roadside_dev.db).",
                exc,
            )
            return "sqlite:///./roadside_dev.db", True
        return configured_url, False
    finally:
        probe_engine.dispose()


ACTIVE_DATABASE_URL, IS_SQLITE = _resolve_database_url()

engine_kwargs: dict = {"pool_pre_ping": True}
if IS_SQLITE:
    engine_kwargs["connect_args"] = {"check_same_thread": False}

engine = create_engine(ACTIVE_DATABASE_URL, **engine_kwargs)

SessionLocal = sessionmaker(
    bind=engine,
    autocommit=False,
    autoflush=False,
)
