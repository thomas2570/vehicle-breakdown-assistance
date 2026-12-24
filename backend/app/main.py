from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import OperationalError, ProgrammingError

from app.api.v1.auth import router as auth_router
from app.api.v1.vehicles import router as vehicle_router
from app.api.v1.breakdowns import router as breakdown_router
from app.api.v1.providers import router as provider_router
from app.api.v1.location import router as location_router

from app.config.settings import get_settings
from app.database.base import Base
from app.database.database import IS_SQLITE, engine


settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if IS_SQLITE:
        import app.models  # noqa: F401
        Base.metadata.create_all(bind=engine)
        with engine.begin() as connection:
            cols = [
                row[1]
                for row in connection.execute(text("PRAGMA table_info(users)")).fetchall()
            ]
            if "role" not in cols:
                connection.execute(
                    text("ALTER TABLE users ADD COLUMN role VARCHAR(20) NOT NULL DEFAULT 'customer'")
                )
                connection.execute(
                    text(
                        "UPDATE users SET role = 'mechanic' "
                        "WHERE EXISTS (SELECT 1 FROM providers WHERE providers.phone = users.phone)"
                    )
                )
    yield


app = FastAPI(
    title=settings.app_name,
    description="Backend API for location-based roadside assistance",
    version=settings.app_version,
    debug=settings.debug,
    lifespan=lifespan,
)

cors_origins = [
    origin.strip()
    for origin in settings.cors_origins.split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


app.include_router(auth_router, prefix="/api/v1")
app.include_router(vehicle_router, prefix="/api/v1")
app.include_router(breakdown_router, prefix="/api/v1")
app.include_router(provider_router, prefix="/api/v1")
app.include_router(location_router, prefix="/api/v1")


@app.exception_handler(OperationalError)
async def sqlalchemy_operational_error_handler(request: Request, exc: OperationalError):
    return JSONResponse(
        status_code=503,
        content={
            "detail": "Database is not reachable (localhost:5433). Please start Docker Desktop and run 'docker compose up -d' in backend/."
        },
    )


@app.exception_handler(ProgrammingError)
async def sqlalchemy_programming_error_handler(request: Request, exc: ProgrammingError):
    return JSONResponse(
        status_code=500,
        content={
            "detail": "Database tables are missing or outdated. Please run 'alembic upgrade head' in backend/."
        },
    )


@app.get("/")
async def root():
    return {
        "status": "success",
        "message": "Geo-Intelligent Roadside Assistance API is running",
        "environment": settings.app_env,
        "version": settings.app_version,
    }



@app.get("/health/database")
async def database_health_check():
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))

        return {
            "status": "healthy",
            "database": "connected",
            "engine": "sqlite-fallback" if IS_SQLITE else "postgresql-postgis",
        }

    except Exception as exc:
        return {
            "status": "unhealthy",
            "database": "disconnected",
            "error": str(exc),
        }