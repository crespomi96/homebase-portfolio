"""Integration tests for the /api/v1/roadmap endpoints using isolated temp storage."""

from pathlib import Path
import shutil
import pytest
from fastapi.testclient import TestClient
from app.core.config import BACKEND_ROOT
from app.main import app
from app.repositories.json_repository import JsonProjectRepository, JsonRoadmapRepository
from app.services.roadmap_service import RoadmapService, get_roadmap_service


@pytest.fixture()
def roadmap_client(tmp_path: Path):
    """Provide a TestClient backed by an isolated copy of the JSON data files."""
    data_dir = BACKEND_ROOT / "data"
    projects_copy = tmp_path / "projects.json"
    roadmap_copy = tmp_path / "roadmap.json"
    shutil.copyfile(data_dir / "projects.json", projects_copy)
    shutil.copyfile(data_dir / "roadmap.json", roadmap_copy)

    def _override_service() -> RoadmapService:
        return RoadmapService(
            roadmap_repo=JsonRoadmapRepository(roadmap_copy),
            project_repo=JsonProjectRepository(projects_copy),
        )

    app.dependency_overrides[get_roadmap_service] = _override_service
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.pop(get_roadmap_service, None)


def test_get_roadmap_board_hydrates_items_and_project_rollups(roadmap_client: TestClient) -> None:
    response = roadmap_client.get("/api/v1/roadmap")
    assert response.status_code == 200
    payload = response.json()

    assert payload["stages"] == ["planned", "designing", "building", "shipped"]
    assert payload["total"] == len(payload["items"])
    assert payload["total"] >= 4

    project_slugs = {project["slug"] for project in payload["projects"]}
    assert {"job-application-tracker", "gig-tracker", "homebase-portfolio"}.issubset(project_slugs)

    gig_summary = next(p for p in payload["projects"] if p["slug"] == "gig-tracker")
    assert gig_summary["total_items"] >= 1
    assert 0 <= gig_summary["progress_percent"] <= 100


def test_filter_roadmap_by_project_and_search(roadmap_client: TestClient) -> None:
    by_project = roadmap_client.get("/api/v1/roadmap", params={"project_slug": "gig-tracker"})
    assert by_project.status_code == 200
    items = by_project.json()["items"]
    assert len(items) >= 1
    assert all(item["project_slug"] == "gig-tracker" for item in items)

    by_search = roadmap_client.get("/api/v1/roadmap", params={"search": "Firestore"})
    assert by_search.status_code == 200
    assert by_search.json()["total"] >= 1


def test_create_update_move_and_delete_roadmap_item(roadmap_client: TestClient) -> None:
    create_res = roadmap_client.post(
        "/api/v1/roadmap/items",
        json={
            "title": "Add keyboard quick-move hints",
            "summary": "Document shortcuts for power users.",
            "project_slug": "homebase-portfolio",
            "stage": "planned",
            "priority": "high",
            "tags": ["UX", "Angular"],
            "target_label": "Sprint 4",
        },
    )
    assert create_res.status_code == 201
    created = create_res.json()
    item_id = created["id"]
    assert created["stage"] == "planned"
    assert created["title"] == "Add keyboard quick-move hints"

    patch_res = roadmap_client.patch(
        f"/api/v1/roadmap/items/{item_id}",
        json={"title": "Polish keyboard quick-move hints", "priority": "medium"},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["title"] == "Polish keyboard quick-move hints"
    assert patch_res.json()["priority"] == "medium"

    move_res = roadmap_client.patch(
        f"/api/v1/roadmap/items/{item_id}/move",
        json={"stage": "shipped", "position": 0},
    )
    assert move_res.status_code == 200
    board = move_res.json()
    shipped_items = [item for item in board["items"] if item["stage"] == "shipped"]
    assert shipped_items[0]["id"] == item_id
    assert [item["position"] for item in shipped_items] == list(range(len(shipped_items)))

    delete_res = roadmap_client.delete(f"/api/v1/roadmap/items/{item_id}")
    assert delete_res.status_code == 204

    missing_res = roadmap_client.delete(f"/api/v1/roadmap/items/{item_id}")
    assert missing_res.status_code == 404
