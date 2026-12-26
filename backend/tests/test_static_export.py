import json
from pathlib import Path
from app.core.config import BACKEND_ROOT
from scripts.export_static_api import export_static_api


def test_export_static_api_matches_api_contracts(tmp_path: Path) -> None:
    written = export_static_api(data_dir=BACKEND_ROOT / "data", out_dir=tmp_path)
    assert {path.name for path in written} == {
        "profile.json",
        "projects.json",
        "roadmap.json",
        "tickets.json",
    }

    profile = json.loads((tmp_path / "profile.json").read_text(encoding="utf-8"))
    projects = json.loads((tmp_path / "projects.json").read_text(encoding="utf-8"))
    roadmap = json.loads((tmp_path / "roadmap.json").read_text(encoding="utf-8"))
    tickets = json.loads((tmp_path / "tickets.json").read_text(encoding="utf-8"))

    assert profile["location"] == "Raleigh, NC"
    assert len(profile["learning_focus"]) == 4
    assert projects["total"] == len(projects["items"])
    assert "available_statuses" in projects
    assert roadmap["stages"] == ["planned", "designing", "building", "shipped"]
    assert roadmap["total"] == len(roadmap["items"])
    assert any(p["slug"] == "ticketing-system" for p in roadmap["projects"])
    assert tickets["total"] == len(tickets["items"]) == 5
    assert tickets["waiting_on_owner_count"] == 1
    assert tickets["resolved_count"] == 4
