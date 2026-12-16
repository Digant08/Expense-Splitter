from typing import Annotated

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.errors import ApiError
from app.db.session import get_db

router = APIRouter(tags=["health"])


class HealthStatus(BaseModel):
    """Service health response schema."""

    status: str
    service: str
    version: str
    environment: str
    supabase_configured: bool


class DbHealthStatus(BaseModel):
    """Database connectivity health response schema."""

    status: str
    database: str
    dialect: str


@router.get("/health", response_model=HealthStatus)
async def get_health(
    settings: Annotated[Settings, Depends(get_settings)],
) -> HealthStatus:
    """Return service liveness and configuration flags without exposing secrets."""
    return HealthStatus(
        status="ok",
        service="splitit-api",
        version=settings.APP_VERSION,
        environment=settings.APP_ENV,
        supabase_configured=settings.supabase_configured,
    )


@router.get("/health/db", response_model=DbHealthStatus)
async def get_db_health(
    db: Annotated[AsyncSession, Depends(get_db)],
) -> DbHealthStatus:
    """Verify database connectivity by executing a lightweight SELECT 1 probe."""
    try:
        result = await db.execute(text("SELECT 1"))
        val = result.scalar_one()
        if val != 1:
            raise ApiError(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                code="db_unavailable",
                message="Database health probe returned unexpected value",
            )
        dialect_name = db.bind.dialect.name if db.bind is not None else "unknown"
        return DbHealthStatus(
            status="ok",
            database="connected",
            dialect=dialect_name,
        )
    except ApiError:
        raise
    except Exception as exc:
        raise ApiError(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            code="db_unavailable",
            message="Database health check failed",
        ) from exc
