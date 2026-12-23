"""Health check router for local monitoring and cloud readiness probes."""

from fastapi import APIRouter, Depends
from app.core.config import Settings, get_settings

router = APIRouter(tags=["health"])


@router.get("/health", summary="Check API health and readiness")
def health_check(settings: Settings = Depends(get_settings)) -> dict[str, str]:
    """Return lightweight service readiness metadata."""
    return {
        "status": "ok",
        "service": settings.app_name,
        "version": settings.app_version,
        "environment": settings.app_env,
    }
