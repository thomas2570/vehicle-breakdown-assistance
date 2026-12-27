import logging
import os
import re
import socket
import threading
from urllib.parse import urlparse

from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.orm import sessionmaker

from app.config import settings

logger = logging.getLogger(__name__)

_DB_INIT_LOCK = threading.Lock()
_DB_INITIALIZED = False


def _normalize_postgres_url(url: str) -> str:
    cleaned = url.strip()
    if cleaned.startswith("postgres://"):
        cleaned = "postgresql://" + cleaned[len("postgres://"):]
    return cleaned


def _validate_schema_name(schema: str) -> str:
    candidate = schema.strip()
    if not candidate:
        return "public"
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", candidate):
        raise ValueError(f"Invalid PostgreSQL schema name: {candidate!r}")
    return candidate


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


def _detect_postgres_schema(pg_url: str, probe_engine) -> str:
    if settings.db_schema.strip():
        return _validate_schema_name(settings.db_schema)

    if "supabase." in pg_url.lower():
        return "roadside_api"

    try:
        with probe_engine.connect() as conn:
            data_type = conn.execute(
                text(
                    "SELECT data_type FROM information_schema.columns "
                    "WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'id'"
                )
            ).scalar()
            if data_type and data_type.lower() == "uuid":
                return "roadside_api"
    except Exception:
        pass

    return "public"


def _resolve_database_config() -> tuple[str | None, bool, str, str | None]:
    """
    Resolve active database URL, SQLite flag, PostgreSQL schema, and optional config error.
    """
    configured_url = _normalize_postgres_url(settings.database_url)

    if not configured_url:
        if settings.app_env == "development" or settings.allow_sqlite_fallback:
            logger.warning("DATABASE_URL not set; using local SQLite (./roadside_dev.db).")
            return "sqlite:///./roadside_dev.db", True, "public", None
        return (
            None,
            False,
            "roadside_api",
            "DATABASE_URL is not configured. Add your Supabase PostgreSQL Session Pooler URL to Vercel Environment Variables and redeploy.",
        )

    if configured_url.startswith("sqlite"):
        return configured_url, True, "public", None

    if settings.app_env == "development" and not _is_tcp_reachable(configured_url):
        logger.warning(
            "PostgreSQL is unreachable. Falling back fast to local SQLite (./roadside_dev.db)."
        )
        return "sqlite:///./roadside_dev.db", True, "public", None

    # Fast path when schema is explicitly configured or Supabase URL is used:
    # avoids spawning & disposing an extra probe connection on every cold start.
    if settings.db_schema.strip():
        return configured_url, False, _validate_schema_name(settings.db_schema), None
    if "supabase." in configured_url.lower():
        return configured_url, False, "roadside_api", None

    connect_args = {"connect_timeout": 3} if configured_url.startswith("postgresql") else {}
    probe_engine = create_engine(configured_url, connect_args=connect_args)
    try:
        with probe_engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        schema = _detect_postgres_schema(configured_url, probe_engine)
        return configured_url, False, schema, None
    except Exception as exc:
        if settings.app_env == "development" or settings.allow_sqlite_fallback:
            logger.warning(
                "PostgreSQL connection failed (%s). Falling back to local SQLite (./roadside_dev.db).",
                exc,
            )
            return "sqlite:///./roadside_dev.db", True, "public", None
        schema = _validate_schema_name(settings.db_schema or ("roadside_api" if "supabase." in configured_url.lower() else "public"))
        return configured_url, False, schema, None
    finally:
        probe_engine.dispose()


ACTIVE_DATABASE_URL, IS_SQLITE, ACTIVE_DB_SCHEMA, DATABASE_CONFIG_ERROR = (
    _resolve_database_config()
)

if ACTIVE_DATABASE_URL:
    engine_kwargs: dict = {}
    if IS_SQLITE:
        engine_kwargs["pool_pre_ping"] = True
        engine_kwargs["connect_args"] = {"check_same_thread": False}
    else:
        # Co-located pool tuned for Supabase Session Pooler: fast recycle & TCP keepalives
        # prevent silent dead-socket hangs and default 30s pool waits on serverless cold starts.
        is_vercel = os.getenv("VERCEL") == "1"
        engine_kwargs["pool_recycle"] = 120 if is_vercel else 300
        engine_kwargs["pool_pre_ping"] = not is_vercel
        engine_kwargs["pool_timeout"] = 10
        if is_vercel:
            engine_kwargs["pool_size"] = 2
            engine_kwargs["max_overflow"] = 4
        engine_kwargs["connect_args"] = {
            "connect_timeout": 5,
            "keepalives": 1,
            "keepalives_idle": 30,
            "keepalives_interval": 10,
            "keepalives_count": 5,
        }

    engine = create_engine(ACTIVE_DATABASE_URL, **engine_kwargs)

    if not IS_SQLITE:
        @event.listens_for(engine, "connect")
        def _set_postgres_search_path(dbapi_connection, _connection_record):
            cursor = dbapi_connection.cursor()
            try:
                if ACTIVE_DB_SCHEMA != "public":
                    cursor.execute(
                        f"SET search_path TO {ACTIVE_DB_SCHEMA}, public, extensions"
                    )
                else:
                    cursor.execute("SET search_path TO public, extensions")
            except Exception:
                pass
            finally:
                cursor.close()

    SessionLocal = sessionmaker(
        bind=engine,
        autocommit=False,
        autoflush=False,
    )
else:
    engine = None
    SessionLocal = None


def ensure_database_ready() -> None:
    """
    Idempotently initialize schema, PostGIS (if needed), tables, and lightweight
    column additions once per process (critical for cold-start serverless lambdas).
    """
    global _DB_INITIALIZED
    if _DB_INITIALIZED or engine is None:
        return

    # On Vercel production, schema is already provisioned; skip cold-start DDL &
    # admin bcrypt checks unless AUTO_INIT_DB=1 is explicitly enabled.
    if not IS_SQLITE and os.getenv("VERCEL") == "1" and os.getenv("AUTO_INIT_DB") != "1":
        _DB_INITIALIZED = True
        return

    with _DB_INIT_LOCK:
        if _DB_INITIALIZED or engine is None:
            return

        import app.models  # noqa: F401
        from app.database.base import Base

        with engine.begin() as conn:
            if not IS_SQLITE:
                if ACTIVE_DB_SCHEMA != "public":
                    conn.execute(
                        text(f"CREATE SCHEMA IF NOT EXISTS {ACTIVE_DB_SCHEMA}")
                    )
                    conn.execute(
                        text(
                            f"SET search_path TO {ACTIVE_DB_SCHEMA}, public, extensions"
                        )
                    )

                # Fast-path: if the latest schema column already exists, skip ~14 inspector/DDL checks
                try:
                    latest_col_present = conn.execute(
                        text(
                            "SELECT 1 FROM information_schema.columns "
                            "WHERE table_schema = :s "
                            "AND table_name = 'rate_limit_entries' "
                            "AND column_name = 'locked_until' "
                            "LIMIT 1"
                        ),
                        {"s": ACTIVE_DB_SCHEMA},
                    ).scalar()
                    if latest_col_present:
                        if not (settings.admin_email or "").strip():
                            _DB_INITIALIZED = True
                            return
                        conn_fast = True
                    else:
                        conn_fast = False
                except Exception:
                    conn_fast = False

                if conn_fast:
                    # Schema already initialized; only verify optional bootstrap admin below
                    pass
                else:
                    try:
                        has_geography = conn.execute(
                            text(
                                "SELECT 1 FROM pg_type t "
                                "JOIN pg_namespace n ON n.oid = t.typnamespace "
                                "WHERE t.typname = 'geography' "
                                "AND n.nspname IN ('public', 'extensions')"
                            )
                        ).scalar()
                        if not has_geography:
                            conn.execute(text("CREATE EXTENSION IF NOT EXISTS postgis"))
                    except Exception as exc:
                        logger.warning("Skipping CREATE EXTENSION postgis check: %s", exc)
            else:
                conn_fast = False

            if not conn_fast:
                Base.metadata.create_all(bind=conn)

            inspector = inspect(conn) if not conn_fast else None
            schema_arg = None if IS_SQLITE else ACTIVE_DB_SCHEMA

            if inspector is not None and inspector.has_table("users", schema=schema_arg):
                user_cols = {
                    col["name"]
                    for col in inspector.get_columns("users", schema=schema_arg)
                }
                if "role" not in user_cols:
                    conn.execute(
                        text(
                            "ALTER TABLE users ADD COLUMN role VARCHAR(20) NOT NULL DEFAULT 'customer'"
                        )
                    )
                    if inspector is not None and inspector.has_table("providers", schema=schema_arg):
                        conn.execute(
                            text(
                                "UPDATE users SET role = 'mechanic' "
                                "WHERE EXISTS (SELECT 1 FROM providers WHERE providers.phone = users.phone)"
                            )
                        )

            if inspector is not None and inspector.has_table("providers", schema=schema_arg):
                provider_cols = {
                    col["name"]
                    for col in inspector.get_columns("providers", schema=schema_arg)
                }
                if "user_id" not in provider_cols:
                    conn.execute(
                        text("ALTER TABLE providers ADD COLUMN user_id INTEGER NULL")
                    )
                if "geohash" not in provider_cols:
                    conn.execute(
                        text("ALTER TABLE providers ADD COLUMN geohash VARCHAR(12) NULL")
                    )
                if "completed_jobs" not in provider_cols:
                    conn.execute(
                        text("ALTER TABLE providers ADD COLUMN completed_jobs INTEGER NOT NULL DEFAULT 0")
                    )
                if "bayesian_weighted_sum" not in provider_cols:
                    conn.execute(
                        text("ALTER TABLE providers ADD COLUMN bayesian_weighted_sum FLOAT NOT NULL DEFAULT 0.0")
                    )
                if "bayesian_weight_total" not in provider_cols:
                    conn.execute(
                        text("ALTER TABLE providers ADD COLUMN bayesian_weight_total FLOAT NOT NULL DEFAULT 0.0")
                    )
                if "last_trust_decay_at" not in provider_cols:
                    conn.execute(
                        text("ALTER TABLE providers ADD COLUMN last_trust_decay_at TIMESTAMP NULL")
                    )

            if inspector is not None and inspector.has_table("breakdown_requests", schema=schema_arg):
                breakdown_cols = {
                    col["name"]
                    for col in inspector.get_columns("breakdown_requests", schema=schema_arg)
                }
                for col_name in (
                    "dispatch_score",
                    "dispatch_eta_minutes",
                    "dispatch_trust_score",
                    "dispatch_distance_km",
                    "dispatch_latency_ms",
                ):
                    if col_name not in breakdown_cols:
                        conn.execute(
                            text(f"ALTER TABLE breakdown_requests ADD COLUMN {col_name} FLOAT NULL")
                        )
                for env_col in ("dispatch_road_env", "dispatch_weather"):
                    if env_col not in breakdown_cols:
                        conn.execute(
                            text(f"ALTER TABLE breakdown_requests ADD COLUMN {env_col} VARCHAR(20) NULL")
                        )
                if "arrival_distance_meters" not in breakdown_cols:
                    conn.execute(
                        text("ALTER TABLE breakdown_requests ADD COLUMN arrival_distance_meters FLOAT NULL")
                    )
                if "arrival_verified" not in breakdown_cols:
                    conn.execute(
                        text("ALTER TABLE breakdown_requests ADD COLUMN arrival_verified BOOLEAN NOT NULL DEFAULT FALSE")
                    )
                if "payment_status" not in breakdown_cols:
                    conn.execute(
                        text("ALTER TABLE breakdown_requests ADD COLUMN payment_status VARCHAR(20) NOT NULL DEFAULT 'NONE'")
                    )
                if "quoted_amount" not in breakdown_cols:
                    conn.execute(
                        text("ALTER TABLE breakdown_requests ADD COLUMN quoted_amount FLOAT NULL")
                    )
                if "quote_notes" not in breakdown_cols:
                    conn.execute(
                        text("ALTER TABLE breakdown_requests ADD COLUMN quote_notes VARCHAR(300) NULL")
                    )
                if "escrow_token" not in breakdown_cols:
                    conn.execute(
                        text("ALTER TABLE breakdown_requests ADD COLUMN escrow_token VARCHAR(80) NULL")
                    )
                if "dispute_reason" not in breakdown_cols:
                    conn.execute(
                        text("ALTER TABLE breakdown_requests ADD COLUMN dispute_reason VARCHAR(300) NULL")
                    )
                if "customer_rating" not in breakdown_cols:
                    conn.execute(
                        text("ALTER TABLE breakdown_requests ADD COLUMN customer_rating INTEGER NULL")
                    )
                if "customer_review" not in breakdown_cols:
                    conn.execute(
                        text("ALTER TABLE breakdown_requests ADD COLUMN customer_review VARCHAR(400) NULL")
                    )
                if "client_outbox_id" not in breakdown_cols:
                    conn.execute(
                        text("ALTER TABLE breakdown_requests ADD COLUMN client_outbox_id VARCHAR(64) NULL")
                    )
                if "checksum_sha256" not in breakdown_cols:
                    conn.execute(
                        text("ALTER TABLE breakdown_requests ADD COLUMN checksum_sha256 VARCHAR(64) NULL")
                    )
                if "privacy_anonymized_at" not in breakdown_cols:
                    conn.execute(
                        text("ALTER TABLE breakdown_requests ADD COLUMN privacy_anonymized_at TIMESTAMP NULL")
                    )

        _ensure_bootstrap_admin()
        _DB_INITIALIZED = True


def _ensure_bootstrap_admin() -> None:
    """
    If ADMIN_EMAIL and ADMIN_PASSWORD are provided via environment variables,
    ensure that user exists with the admin role cleanly (never hardcoding credentials).
    """
    admin_email = (settings.admin_email or "").strip().lower()
    admin_pw = settings.admin_password or ""
    if not admin_email or len(admin_pw) < 8 or SessionLocal is None:
        return

    try:
        from sqlalchemy import func
        from app.models.user import User
        from app.security.password import hash_password, verify_password

        db = SessionLocal()
        try:
            user = db.query(User).filter(func.lower(User.email) == admin_email).first()
            if user is not None:
                changed = False
                if (user.role or "").lower() != "admin":
                    user.role = "admin"
                    changed = True
                if not verify_password(admin_pw, user.password_hash):
                    user.password_hash = hash_password(admin_pw)
                    changed = True
                if changed:
                    db.commit()
            else:
                phone = "9000000000"
                suffix = 0
                while db.query(User).filter(User.phone == phone).first() is not None:
                    suffix += 1
                    phone = f"900000{suffix:04d}"
                db.add(
                    User(
                        full_name="Platform Admin",
                        email=admin_email,
                        phone=phone,
                        password_hash=hash_password(admin_pw),
                        role="admin",
                    )
                )
                db.commit()
        finally:
            db.close()
    except Exception as exc:
        logger.warning("Skipping optional ADMIN_EMAIL bootstrap: %s", exc)
