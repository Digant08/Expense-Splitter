from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables or .env."""

    APP_NAME: str = "SplitIt API"
    APP_VERSION: str = "0.1.0"
    APP_ENV: str = "development"
    FRONTEND_ORIGIN: str = "http://localhost:5173"
    DATABASE_URL: str = "sqlite+aiosqlite:///./splitit_dev.db"
    SUPABASE_URL: str = ""
    SUPABASE_JWT_AUDIENCE: str = "authenticated"
    SUPABASE_SERVICE_ROLE_KEY: str = ""
    JWKS_CACHE_TTL_SECONDS: int = 300
    AVATAR_MAX_BYTES: int = 5 * 1024 * 1024
    RECEIPT_MAX_BYTES: int = 5 * 1024 * 1024
    CRON_SECRET: str = ""
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USERNAME: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM: str = "no-reply@splitit.app"
    SMTP_USE_TLS: bool = True
    RESEND_API_KEY: str = ""
    RESEND_FROM: str = ""

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        extra="ignore",
    )

    @property
    def is_production(self) -> bool:
        return self.APP_ENV.lower() == "production"

    @property
    def supabase_configured(self) -> bool:
        return bool(self.SUPABASE_URL.strip())

    @property
    def cors_origins(self) -> list[str]:
        origins = [
            origin.strip().rstrip("/")
            for origin in self.FRONTEND_ORIGIN.split(",")
            if origin.strip()
        ]
        if not self.is_production:
            for dev_origin in ("http://localhost:5173", "http://127.0.0.1:4173"):
                if dev_origin not in origins:
                    origins.append(dev_origin)
        return origins


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings instance."""
    return Settings()
