from fastapi.testclient import TestClient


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
