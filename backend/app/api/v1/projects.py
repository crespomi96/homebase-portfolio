"""Projects REST router under /api/v1/projects."""

from fastapi import APIRouter, Depends, HTTPException, Query
from app.schemas.project import Project, ProjectListResponse, ProjectStatus
from app.services.portfolio_service import PortfolioService, get_portfolio_service

router = APIRouter(prefix="/projects", tags=["projects"])


@router.get(
    "",
    response_model=ProjectListResponse,
    summary="List portfolio projects with optional status and keyword filtering",
)
def list_projects(
    status: ProjectStatus | None = Query(
        default=None,
        description="Filter projects by lifecycle status (live, in_progress, planned).",
    ),
    search: str | None = Query(
        default=None,
        max_length=100,
        description="Case-insensitive keyword filter across title, tagline, category, and tech stack.",
    ),
    service: PortfolioService = Depends(get_portfolio_service),
) -> ProjectListResponse:
    """Return projects from the portfolio catalog."""
    return service.list_projects(status=status, search=search)


@router.get(
    "/{slug}",
    response_model=Project,
    summary="Fetch a single project by slug",
)
def get_project(
    slug: str,
    service: PortfolioService = Depends(get_portfolio_service),
) -> Project:
    """Return one project matching the provided slug or 404."""
    project = service.get_project_by_slug(slug)
    if project is None:
        raise HTTPException(
            status_code=404,
            detail=f"Project '{slug}' not found.",
        )
    return project
