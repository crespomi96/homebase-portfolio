"""Abstract repository protocols (Dependency Inversion Principle).

The service layer depends only on these Protocol interfaces—not on JSON files—so
Phase 2 can swap in a Cloud Firestore or PostgreSQL repository without touching
any business logic or API routers.
"""

from typing import Protocol
from app.schemas.profile import Profile
from app.schemas.project import Project
from app.schemas.roadmap import RoadmapItem


class ProjectRepository(Protocol):
    """Contract for loading portfolio projects from any backing store."""

    def list_all(self) -> list[Project]:
        """Return all projects in the catalog."""
        ...

    def get_by_slug(self, slug: str) -> Project | None:
        """Return a single project matching the given slug, or None."""
        ...


class ProfileRepository(Protocol):
    """Contract for loading portfolio owner profile details."""

    def get_profile(self) -> Profile:
        """Return the owner profile."""
        ...


class RoadmapRepository(Protocol):
    """Contract for reading and persisting Roadmap milestones."""

    def list_all(self) -> list[RoadmapItem]:
        """Return all persisted roadmap items."""
        ...

    def save_all(self, items: list[RoadmapItem]) -> None:
        """Persist the full ordered list of roadmap items atomically."""
        ...
