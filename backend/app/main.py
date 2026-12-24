"""FastAPI application factory for the Homebase Portfolio backend."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api.v1 import health, profile, projects, roadmap
from app.core.config import get_settings


def create_app() -> FastAPI:
    """Assemble and configure the FastAPI application instance."""
    settings = get_settings()

    application = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description=(
            "Layered Python FastAPI backend powering the Homebase Portfolio. "
            "Serves the dynamic project catalog, About Me profile, and Roadmap flow hub."
        ),
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["*"],
    )

    application.include_router(health.router, prefix=settings.api_v1_prefix)
    application.include_router(projects.router, prefix=settings.api_v1_prefix)
    application.include_router(profile.router, prefix=settings.api_v1_prefix)
    application.include_router(roadmap.router, prefix=settings.api_v1_prefix)

    return application


app = create_app()
