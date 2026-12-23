"""File-backed JSON repository implementations for Phase 1 local development."""

import json
from pathlib import Path
from app.schemas.profile import Profile
from app.schemas.project import Project


class JsonProjectRepository:
    """Reads and validates portfolio projects from a JSON catalog file."""

    def __init__(self, file_path: Path) -> None:
        self._file_path = file_path

    def list_all(self) -> list[Project]:
        raw_items = json.loads(self._file_path.read_text(encoding="utf-8"))
        return [Project.model_validate(item) for item in raw_items]

    def get_by_slug(self, slug: str) -> Project | None:
        for project in self.list_all():
            if project.slug == slug:
                return project
        return None


class JsonProfileRepository:
    """Reads and validates the owner profile from a JSON file."""

    def __init__(self, file_path: Path) -> None:
        self._file_path = file_path

    def get_profile(self) -> Profile:
        raw_profile = json.loads(self._file_path.read_text(encoding="utf-8"))
        return Profile.model_validate(raw_profile)
