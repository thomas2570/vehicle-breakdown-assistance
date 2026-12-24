import logging
import socket
from urllib.parse import urlparse

from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

from app.config import settings

logger = logging.getLogger(__name__)


def _is_tcp_reachable(url: str, timeout: float = 0.25) -> bool:
    try:
        parsed = urlparse(url.replace("postgresql+psycopg2://", "postgresql://"))
        host = parsed.hostname or "127.0.0.1"
        port = parsed.port or 5432
        target_host = "127.0.0.1" if host == "localhost" else host
        with socket.create_connection((target_host, port), timeout=timeout):
            return True
    except OSError:
        return False


def _resolve_database_url() -> tuple[str, bool]:
    """
    Use the configured PostgreSQL/PostGIS database when reachable.
    In development, fall back fast to local SQLite if PostgreSQL is offline.
    """
    configured_url = settings.database_url

    if configured_url.startswith("sqlite"):
        return configured_url, True

    if settings.app_env == "development" and not _is_tcp_reachable(configured_url):
        logger.warning(
            "PostgreSQL is unreachable. Falling back fast to local SQLite (./roadside_dev.db)."
        )
        return "sqlite:///./roadside_dev.db", True

    connect_args = {"connect_timeout": 2} if configured_url.startswith("postgresql") else {}
    probe_engine = create_engine(configured_url, connect_args=connect_args)
    try:
        with probe_engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return configured_url, False
    except Exception as exc:
        if settings.app_env == "development":
            logger.warning(
                "PostgreSQL connection failed (%s). Falling back to local SQLite (./roadside_dev.db).",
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
