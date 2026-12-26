from fastapi.testclient import TestClient
from app.core.config import Settings, get_settings
from app.main import app


def test_get_roadmap_board_hydrates_items_and_project_rollups(api_client: TestClient) -> None:
    response = api_client.get("/api/v1/roadmap")
    assert response.status_code == 200
    payload = response.json()

    assert payload["stages"] == ["planned", "designing", "building", "shipped"]
    assert payload["total"] == 4
    assert payload["shipped_count"] == 1
    assert payload["active_count"] == 2

    project_slugs = {project["slug"] for project in payload["projects"]}
    assert project_slugs == {"alpha-tracker", "beta-ledger", "homebase-portfolio"}

    beta_summary = next(p for p in payload["projects"] if p["slug"] == "beta-ledger")
    assert beta_summary["total_items"] == 2
    assert beta_summary["shipped_items"] == 1
    assert beta_summary["progress_percent"] == 50


def test_filter_roadmap_by_project_and_search(api_client: TestClient) -> None:
    by_project = api_client.get("/api/v1/roadmap", params={"project_slug": "beta-ledger"})
    assert by_project.status_code == 200
    items = by_project.json()["items"]
    assert len(items) == 2
    assert all(item["project_slug"] == "beta-ledger" for item in items)

    by_search = api_client.get("/api/v1/roadmap", params={"search": "Firestore"})
    assert by_search.status_code == 200
    assert by_search.json()["total"] == 1
    assert by_search.json()["items"][0]["id"] == "rm-03"


def test_create_update_move_and_delete_roadmap_item(api_client: TestClient) -> None:
    create_res = api_client.post(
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

    patch_res = api_client.patch(
        f"/api/v1/roadmap/items/{item_id}",
        json={"title": "Polish keyboard quick-move hints", "priority": "medium"},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["title"] == "Polish keyboard quick-move hints"
    assert patch_res.json()["priority"] == "medium"

    move_res = api_client.patch(
        f"/api/v1/roadmap/items/{item_id}/move",
        json={"stage": "shipped", "position": 0},
    )
    assert move_res.status_code == 200
    board = move_res.json()
    shipped_items = [item for item in board["items"] if item["stage"] == "shipped"]
    assert shipped_items[0]["id"] == item_id
    assert [item["position"] for item in shipped_items] == list(range(len(shipped_items)))

    delete_res = api_client.delete(f"/api/v1/roadmap/items/{item_id}")
    assert delete_res.status_code == 204

    missing_res = api_client.delete(f"/api/v1/roadmap/items/{item_id}")
    assert missing_res.status_code == 404


def test_production_mode_blocks_roadmap_writes_but_allows_reads(api_client: TestClient) -> None:
    prod_settings = Settings(app_env="production")
    assert prod_settings.is_roadmap_writable is False
    assert Settings(app_env=" PRODUCTION ").is_roadmap_writable is False

    app.dependency_overrides[get_settings] = lambda: prod_settings
    try:
        get_res = api_client.get("/api/v1/roadmap")
        assert get_res.status_code == 200
        initial_total = get_res.json()["total"]

        post_res = api_client.post(
            "/api/v1/roadmap/items",
            json={
                "title": "Blocked in prod",
                "summary": "Should not be created.",
                "project_slug": "homebase-portfolio",
                "stage": "planned",
                "priority": "medium",
                "tags": ["Prod"],
                "target_label": "Blocked",
            },
        )
        assert post_res.status_code == 403
        assert post_res.json()["detail"] == "Roadmap edits are disabled in production read-only mode."

        patch_res = api_client.patch(
            "/api/v1/roadmap/items/rm-01",
            json={"title": "Attempted edit"},
        )
        assert patch_res.status_code == 403

        move_res = api_client.patch(
            "/api/v1/roadmap/items/rm-01/move",
            json={"stage": "planned", "position": 0},
        )
        assert move_res.status_code == 403

        delete_res = api_client.delete("/api/v1/roadmap/items/rm-01")
        assert delete_res.status_code == 403

        verify_res = api_client.get("/api/v1/roadmap")
        assert verify_res.status_code == 200
        assert verify_res.json()["total"] == initial_total
    finally:
        app.dependency_overrides.pop(get_settings, None)


def test_roadmap_writes_enabled_override_controls_write_access(api_client: TestClient) -> None:
    enabled_in_prod = Settings(app_env="production", roadmap_writes_enabled=True)
    assert enabled_in_prod.is_roadmap_writable is True

    app.dependency_overrides[get_settings] = lambda: enabled_in_prod
    try:
        create_res = api_client.post(
            "/api/v1/roadmap/items",
            json={
                "title": "Explicit override item",
                "summary": "Allowed when ROADMAP_WRITES_ENABLED=true.",
                "project_slug": "homebase-portfolio",
                "stage": "planned",
                "priority": "low",
                "tags": ["Ops"],
                "target_label": "Override",
            },
        )
        assert create_res.status_code == 201
        item_id = create_res.json()["id"]

        patch_res = api_client.patch(
            f"/api/v1/roadmap/items/{item_id}",
            json={"priority": "high"},
        )
        assert patch_res.status_code == 200

        move_res = api_client.patch(
            f"/api/v1/roadmap/items/{item_id}/move",
            json={"stage": "building", "position": 0},
        )
        assert move_res.status_code == 200

        delete_res = api_client.delete(f"/api/v1/roadmap/items/{item_id}")
        assert delete_res.status_code == 204
    finally:
        app.dependency_overrides.pop(get_settings, None)

    disabled_in_dev = Settings(app_env="development", roadmap_writes_enabled=False)
    assert disabled_in_dev.is_roadmap_writable is False

    app.dependency_overrides[get_settings] = lambda: disabled_in_dev
    try:
        assert api_client.get("/api/v1/roadmap").status_code == 200
        blocked_res = api_client.patch(
            "/api/v1/roadmap/items/rm-01",
            json={"title": "Blocked in dev"},
        )
        assert blocked_res.status_code == 403
    finally:
        app.dependency_overrides.pop(get_settings, None)
