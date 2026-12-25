import json
import threading
from pathlib import Path
from typing import Any
from app.schemas.profile import Profile
from app.schemas.project import Project
from app.schemas.roadmap import RoadmapItem

_ROADMAP_WRITE_LOCK = threading.Lock()


def _read_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


class JsonProjectRepository:
    def __init__(self, file_path: Path) -> None:
        self._file_path = file_path

    def list_all(self) -> list[Project]:
        return [Project.model_validate(item) for item in _read_json(self._file_path)]

    def get_by_slug(self, slug: str) -> Project | None:
        return next((p for p in self.list_all() if p.slug == slug), None)


class JsonProfileRepository:
    def __init__(self, file_path: Path) -> None:
        self._file_path = file_path

    def get_profile(self) -> Profile:
        return Profile.model_validate(_read_json(self._file_path))


class JsonRoadmapRepository:
    def __init__(self, file_path: Path) -> None:
        self._file_path = file_path

    def list_all(self) -> list[RoadmapItem]:
        if not self._file_path.exists():
            return []
        return [RoadmapItem.model_validate(item) for item in _read_json(self._file_path)]

    def save_all(self, items: list[RoadmapItem]) -> None:
        payload = [item.model_dump(mode="json") for item in items]
        serialized = json.dumps(payload, indent=2) + "\n"
        # Write to a sibling .tmp file and atomically swap it into place under a lock
        # so concurrent requests or a mid-write crash can't leave a half-written JSON file.
        with _ROADMAP_WRITE_LOCK:
            self._file_path.parent.mkdir(parents=True, exist_ok=True)
            temp_path = self._file_path.with_suffix(".json.tmp")
            temp_path.write_text(serialized, encoding="utf-8")
            temp_path.replace(self._file_path)
