import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import OperationalError, ProgrammingError

from app.api.v1.admin import router as admin_router
from app.api.v1.auth import router as auth_router
from app.api.v1.breakdowns import router as breakdown_router
from app.api.v1.location import router as location_router
from app.api.v1.providers import router as provider_router
from app.api.v1.vehicles import router as vehicle_router
from app.config.settings import get_settings
from app.database.database import (
    ACTIVE_DB_SCHEMA,
    DATABASE_CONFIG_ERROR,
    IS_SQLITE,
    engine,
    ensure_database_ready,
)


settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Skip slow DDL/bootstrap checks on Vercel production cold starts once schema
    # is provisioned; /health/database still ensures readiness on demand.
    if IS_SQLITE or os.getenv("VERCEL") != "1" or os.getenv("AUTO_INIT_DB") == "1":
        ensure_database_ready()
    yield


app = FastAPI(
    title=settings.app_name,
    description="Backend API for location-based roadside assistance",
    version=settings.app_version,
    debug=settings.debug,
    lifespan=lifespan,
    redirect_slashes=False,
)

cors_origins = [
    origin.strip()
    for origin in settings.cors_origins.split(",")
    if origin.strip()
]

for vercel_host_var in ("VERCEL_PROJECT_PRODUCTION_URL", "VERCEL_URL"):
    host = (os.getenv(vercel_host_var) or "").strip()
    if host:
        origin = f"https://{host}"
        if origin not in cors_origins:
            cors_origins.append(origin)

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


app.include_router(auth_router, prefix="/api/v1")
app.include_router(admin_router, prefix="/api/v1")
app.include_router(vehicle_router, prefix="/api/v1")
app.include_router(breakdown_router, prefix="/api/v1")
app.include_router(provider_router, prefix="/api/v1")
app.include_router(location_router, prefix="/api/v1")


@app.exception_handler(OperationalError)
async def sqlalchemy_operational_error_handler(request: Request, exc: OperationalError):
    detail = (
        "Database is not reachable (localhost:5433). Start Docker Postgres or let SQLite dev fallback run."
        if settings.app_env == "development"
        else "Production PostgreSQL database is unreachable. Verify Supabase DATABASE_URL (Session Pooler) in Vercel Environment Variables."
    )
    return JSONResponse(status_code=503, content={"detail": detail})


@app.exception_handler(ProgrammingError)
async def sqlalchemy_programming_error_handler(request: Request, exc: ProgrammingError):
    detail = (
        "Database tables or extensions are missing. Run 'alembic upgrade head' or verify PostGIS is enabled."
        if settings.app_env == "development"
        else "Database tables/PostGIS are missing or mismatched. Verify PostGIS is enabled in Supabase and check schema initialization."
    )
    return JSONResponse(status_code=500, content={"detail": detail})


@app.get("/")
@app.get("/api/v1/health")
async def root():
    return {
        "status": "success",
        "message": "Geo-Intelligent Roadside Assistance API is running",
        "environment": settings.app_env,
        "version": settings.app_version,
    }


@app.get("/health/database")
@app.get("/api/v1/health/database")
async def database_health_check():
    if DATABASE_CONFIG_ERROR or engine is None:
        return JSONResponse(
            status_code=503,
            content={
                "status": "unhealthy",
                "database": "unconfigured",
                "error": DATABASE_CONFIG_ERROR or "DATABASE_URL is not configured.",
            },
        )

    try:
        ensure_database_ready()
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))

        return {
            "status": "healthy",
            "database": "connected",
            "engine": "sqlite-fallback" if IS_SQLITE else "postgresql-postgis",
            "schema": "main" if IS_SQLITE else ACTIVE_DB_SCHEMA,
        }

    except Exception as exc:
        return JSONResponse(
            status_code=503,
            content={
                "status": "unhealthy",
                "database": "disconnected",
                "error": str(exc),
            },
        )
