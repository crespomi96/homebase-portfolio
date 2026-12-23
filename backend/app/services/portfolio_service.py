"""Service layer encapsulating portfolio business rules and FastAPI DI providers."""

from fastapi import Depends
from app.core.config import Settings, get_settings
from app.repositories.base import ProfileRepository, ProjectRepository
from app.repositories.json_repository import JsonProfileRepository, JsonProjectRepository
from app.schemas.profile import Profile
from app.schemas.project import Project, ProjectListResponse, ProjectStatus


class PortfolioService:
    """Coordinates project querying, filtering, sorting, and profile retrieval."""

    def __init__(
        self,
        project_repo: ProjectRepository,
        profile_repo: ProfileRepository,
    ) -> None:
        self._project_repo = project_repo
        self._profile_repo = profile_repo

    def list_projects(
        self,
        status: ProjectStatus | None = None,
        search: str | None = None,
    ) -> ProjectListResponse:
        """Return filtered projects sorted with featured projects first."""
        all_projects = self._project_repo.list_all()
        available_statuses: list[ProjectStatus] = sorted(
            {project.status for project in all_projects},
            key=lambda s: ("live", "in_progress", "planned").index(s),
        )

        filtered = all_projects
        if status is not None:
            filtered = [p for p in filtered if p.status == status]

        if search:
            needle = search.strip().lower()
            if needle:
                filtered = [
                    p
                    for p in filtered
                    if needle in p.name.lower()
                    or needle in p.tagline.lower()
                    or needle in p.description.lower()
                    or needle in p.category.lower()
                    or any(needle in tag.lower() for tag in p.tech_stack)
                ]

        # Featured projects appear first, preserving stable order otherwise.
        ordered = sorted(filtered, key=lambda p: (not p.featured, p.name.lower()))
        return ProjectListResponse(
            items=ordered,
            total=len(ordered),
            available_statuses=available_statuses,
        )

    def get_project_by_slug(self, slug: str) -> Project | None:
        """Look up a single project by its URL slug."""
        return self._project_repo.get_by_slug(slug)

    def get_profile(self) -> Profile:
        """Retrieve the validated owner profile."""
        return self._profile_repo.get_profile()


def get_portfolio_service(
    settings: Settings = Depends(get_settings),
) -> PortfolioService:
    """FastAPI dependency provider assembling repositories into PortfolioService."""
    project_repo = JsonProjectRepository(settings.data_dir / "projects.json")
    profile_repo = JsonProfileRepository(settings.data_dir / "profile.json")
    return PortfolioService(project_repo=project_repo, profile_repo=profile_repo)
