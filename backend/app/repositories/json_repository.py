"""File-backed JSON repository implementations for Phase 1 local development."""

import json
import threading
from pathlib import Path
from app.schemas.profile import Profile
from app.schemas.project import Project
from app.schemas.roadmap import RoadmapItem

_ROADMAP_WRITE_LOCK = threading.Lock()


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


class JsonRoadmapRepository:
    """Reads and atomically persists Roadmap milestones in a JSON file."""

    def __init__(self, file_path: Path) -> None:
        self._file_path = file_path

    def list_all(self) -> list[RoadmapItem]:
        if not self._file_path.exists():
            return []
        raw_items = json.loads(self._file_path.read_text(encoding="utf-8"))
        return [RoadmapItem.model_validate(item) for item in raw_items]

    def save_all(self, items: list[RoadmapItem]) -> None:
        payload = [item.model_dump(mode="json") for item in items]
        serialized = json.dumps(payload, indent=2) + "\n"
        with _ROADMAP_WRITE_LOCK:
            self._file_path.parent.mkdir(parents=True, exist_ok=True)
            temp_path = self._file_path.with_suffix(".json.tmp")
            temp_path.write_text(serialized, encoding="utf-8")
            temp_path.replace(self._file_path)
