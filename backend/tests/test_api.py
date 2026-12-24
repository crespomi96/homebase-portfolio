"""Integration tests for the Homebase Portfolio FastAPI endpoints."""

from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_health_endpoint() -> None:
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["service"] == "Homebase Portfolio API"


def test_list_projects_returns_initial_catalog() -> None:
    response = client.get("/api/v1/projects")
    assert response.status_code == 200
    payload = response.json()
    assert payload["total"] == 2
    slugs = {item["slug"] for item in payload["items"]}
    assert slugs == {"job-application-tracker", "gig-tracker"}
    assert payload["available_statuses"] == ["live"]


def test_list_projects_filters_by_status() -> None:
    response = client.get("/api/v1/projects", params={"status": "live"})
    assert response.status_code == 200
    payload = response.json()
    assert payload["total"] == 2
    slugs = {item["slug"] for item in payload["items"]}
    assert slugs == {"job-application-tracker", "gig-tracker"}


def test_list_projects_filters_by_search_keyword() -> None:
    response = client.get("/api/v1/projects", params={"search": "interview"})
    assert response.status_code == 200
    payload = response.json()
    assert payload["total"] == 1
    assert payload["items"][0]["slug"] == "job-application-tracker"


def test_get_project_by_slug_success_and_not_found() -> None:
    ok_response = client.get("/api/v1/projects/job-application-tracker")
    assert ok_response.status_code == 200
    assert ok_response.json()["name"] == "Job Application Tracker"

    missing_response = client.get("/api/v1/projects/non-existent-project")
    assert missing_response.status_code == 404


def test_get_profile_returns_about_metadata() -> None:
    response = client.get("/api/v1/profile")
    assert response.status_code == 200
    payload = response.json()
    assert payload["name"]
    assert len(payload["about_paragraphs"]) >= 2
    assert len(payload["learning_focus"]) >= 2
    assert len(payload["skill_groups"]) >= 2
