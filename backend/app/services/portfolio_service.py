from fastapi import Depends
from app.core.config import Settings, get_settings
from app.repositories.base import ProfileRepository, ProjectRepository
from app.repositories.json_repository import JsonProfileRepository, JsonProjectRepository
from app.schemas.profile import Profile
from app.schemas.project import (
    PROJECT_STATUS_ORDER,
    Project,
    ProjectListResponse,
    ProjectStatus,
)


def _matches_search(project: Project, needle: str) -> bool:
    return (
        needle in project.name.lower()
        or needle in project.tagline.lower()
        or needle in project.description.lower()
        or needle in project.category.lower()
        or any(needle in tag.lower() for tag in project.tech_stack)
    )


class PortfolioService:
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
        all_projects = self._project_repo.list_all()
        available_statuses: list[ProjectStatus] = sorted(
            {project.status for project in all_projects},
            key=PROJECT_STATUS_ORDER.index,
        )

        filtered = all_projects
        if status is not None:
            filtered = [p for p in filtered if p.status == status]

        if search:
            needle = search.strip().lower()
            if needle:
                filtered = [p for p in filtered if _matches_search(p, needle)]

        # Featured projects appear first, then alphabetical by name.
        ordered = sorted(filtered, key=lambda p: (not p.featured, p.name.lower()))
        return ProjectListResponse(
            items=ordered,
            total=len(ordered),
            available_statuses=available_statuses,
        )

    def get_project_by_slug(self, slug: str) -> Project | None:
        return self._project_repo.get_by_slug(slug)

    def get_profile(self) -> Profile:
        return self._profile_repo.get_profile()


# FastAPI calls this via Depends() on each request, which also lets tests swap in temp data via dependency_overrides.
def get_portfolio_service(
    settings: Settings = Depends(get_settings),
) -> PortfolioService:
    project_repo = JsonProjectRepository(settings.data_dir / "projects.json")
    profile_repo = JsonProfileRepository(settings.data_dir / "profile.json")
    return PortfolioService(project_repo=project_repo, profile_repo=profile_repo)
