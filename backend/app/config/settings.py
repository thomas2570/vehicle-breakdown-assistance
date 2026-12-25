import os
from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

_BACKEND_ENV_FILE = Path(__file__).resolve().parent.parent.parent / ".env"
_IS_VERCEL = os.getenv("VERCEL") == "1"


class Settings(BaseSettings):
    """
    Application configuration loaded from environment variables
    and backend/.env.
    """

    app_name: str = "Geo-Intelligent Roadside Assistance API"
    app_version: str = "0.1.0"
    app_env: str = Field(
        default="production" if _IS_VERCEL else "development",
    )
    debug: bool = Field(default=not _IS_VERCEL)

    host: str = "127.0.0.1"
    port: int = 8000

    database_url: str = ""
    db_schema: str = ""
    allow_sqlite_fallback: bool = False

    jwt_secret_key: str = ""
    jwt_algorithm: str = "HS256"
    jwt_access_token_expire_minutes: int = 60
    sms_webhook_secret: str = ""
    admin_email: str = ""
    admin_password: str = ""
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    model_config = SettingsConfigDict(
        env_file=str(_BACKEND_ENV_FILE),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )


@lru_cache
def get_settings() -> Settings:
    """
    Return a cached Settings instance.

    Caching prevents repeatedly loading configuration
    during the lifetime of the application.
    """
    return Settings()
