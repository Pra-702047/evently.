from functools import lru_cache
from typing import Literal

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

DEFAULT_DEV_JWT_SECRET = "local-development-secret-change-before-deploy"  # noqa: S105
INSECURE_JWT_PLACEHOLDERS = {
    DEFAULT_DEV_JWT_SECRET,
    "replace-with-a-long-random-secret",
    "secret",
    "changeme",
}


class Settings(BaseSettings):
    """Application settings loaded from environment variables and optional .env files."""

    environment: Literal["development", "test", "production"] = "development"
    database_url: str = "sqlite:///./event_booking.db"
    jwt_secret_key: str = DEFAULT_DEV_JWT_SECRET
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    auto_create_tables: bool = True

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @model_validator(mode="after")
    def validate_production_settings(self) -> "Settings":
        if self.environment == "production":
            if (
                self.jwt_secret_key in INSECURE_JWT_PLACEHOLDERS
                or len(self.jwt_secret_key.strip()) < 32
            ):
                raise ValueError(
                    "JWT_SECRET_KEY must be set to a strong random secret "
                    "(at least 32 chars) in production"
                )
            if self.database_url.startswith("sqlite"):
                raise ValueError("DATABASE_URL must point to PostgreSQL in production, not SQLite")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
