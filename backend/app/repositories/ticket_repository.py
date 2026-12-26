import json
import threading
from pathlib import Path
from typing import Any
from app.schemas.ticket import Ticket

_TICKET_WRITE_LOCK = threading.Lock()


def _read_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


class JsonTicketRepository:
    def __init__(self, file_path: Path) -> None:
        self._file_path = file_path

    def list_all(self) -> list[Ticket]:
        if not self._file_path.exists():
            return []
        return [Ticket.model_validate(item) for item in _read_json(self._file_path)]

    def save_all(self, items: list[Ticket]) -> None:
        payload = [item.model_dump(mode="json") for item in items]
        serialized = json.dumps(payload, indent=2) + "\n"
        # Atomic sibling swap under a lock prevents half-written JSON files on concurrent edits.
        with _TICKET_WRITE_LOCK:
            self._file_path.parent.mkdir(parents=True, exist_ok=True)
            temp_path = self._file_path.with_suffix(".json.tmp")
            temp_path.write_text(serialized, encoding="utf-8")
            temp_path.replace(self._file_path)
