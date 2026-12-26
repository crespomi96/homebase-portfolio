from fastapi.testclient import TestClient
from app.core.config import BACKEND_ROOT
from app.repositories.json_repository import (
    JsonProfileRepository,
    JsonProjectRepository,
    JsonRoadmapRepository,
)
from app.repositories.ticket_repository import JsonTicketRepository


def test_health_endpoint(api_client: TestClient) -> None:
    response = api_client.get("/api/v1/health")
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["service"] == "Homebase Portfolio API"


def test_list_projects_returns_sorted_catalog(api_client: TestClient) -> None:
    response = api_client.get("/api/v1/projects")
    assert response.status_code == 200
    payload = response.json()
    assert payload["total"] == 2
    assert [item["slug"] for item in payload["items"]] == ["alpha-tracker", "beta-ledger"]
    assert payload["available_statuses"] == ["live", "in_progress"]


def test_list_projects_filters_by_status(api_client: TestClient) -> None:
    response = api_client.get("/api/v1/projects", params={"status": "live"})
    assert response.status_code == 200
    payload = response.json()
    assert payload["total"] == 1
    assert payload["items"][0]["slug"] == "alpha-tracker"


def test_list_projects_filters_by_search_keyword(api_client: TestClient) -> None:
    response = api_client.get("/api/v1/projects", params={"search": "interview"})
    assert response.status_code == 200
    payload = response.json()
    assert payload["total"] == 1
    assert payload["items"][0]["slug"] == "alpha-tracker"


def test_get_project_by_slug_success_and_not_found(api_client: TestClient) -> None:
    ok_response = api_client.get("/api/v1/projects/alpha-tracker")
    assert ok_response.status_code == 200
    assert ok_response.json()["name"] == "Alpha Tracker"

    missing_response = api_client.get("/api/v1/projects/non-existent-project")
    assert missing_response.status_code == 404


def test_get_profile_returns_about_metadata(api_client: TestClient) -> None:
    response = api_client.get("/api/v1/profile")
    assert response.status_code == 200
    payload = response.json()
    assert payload["name"] == "Test Builder"
    assert len(payload["about_paragraphs"]) >= 2
    assert len(payload["learning_focus"]) >= 2
    assert len(payload["skill_groups"]) >= 2


def test_live_data_files_match_schemas() -> None:
    """Smoke-test the real backend/data/*.json files against the Pydantic schemas."""
    data_dir = BACKEND_ROOT / "data"
    profile = JsonProfileRepository(data_dir / "profile.json").get_profile()
    projects = JsonProjectRepository(data_dir / "projects.json").list_all()
    roadmap = JsonRoadmapRepository(data_dir / "roadmap.json").list_all()
    tickets = JsonTicketRepository(data_dir / "tickets.json").list_all()

    assert profile.name
    assert len(projects) >= 3
    assert any(project.slug == "ticketing-system" and project.status == "live" for project in projects)
    assert all(len(project.tech_stack) >= 1 for project in projects)
    assert len(roadmap) >= 1
    assert any(item.id == "rm-10" and item.stage == "shipped" for item in roadmap)
    assert [ticket.id for ticket in tickets] == ["INC-001", "INC-002", "INC-003", "INC-004", "INC-005"]
    by_id = {ticket.id: ticket for ticket in tickets}
    assert by_id["INC-001"].status == "resolved"
    assert by_id["INC-002"].status == "waiting_on_owner"
    assert by_id["INC-003"].status == "resolved"
    assert by_id["INC-004"].status == "resolved"
    assert by_id["INC-005"].status == "resolved"


def test_responses_include_security_headers(api_client: TestClient) -> None:
    response = api_client.get("/api/v1/health")
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["x-frame-options"] == "DENY"
    assert response.headers["referrer-policy"] == "strict-origin-when-cross-origin"


def test_link_schemas_reject_javascript_urls() -> None:
    import pytest
    from pydantic import ValidationError
    from app.schemas.profile import SocialLink
    from app.schemas.project import ProjectLink

    for bad_url in (
        "javascript:alert(1)",
        "data:text/html,<script>alert(1)</script>",
        "vbscript:msgbox(1)",
        "//evil.com/phish",
        "/\\evil.com/phish",
        "/bad path with spaces",
    ):
        with pytest.raises(ValidationError):
            ProjectLink(label="Bad", url=bad_url, kind="live")

    internal_link = ProjectLink(label="Open Service Desk", url="/tickets", kind="live")
    assert internal_link.url == "/tickets"

    external_link = ProjectLink(label="Docs", url="https://example.com/docs", kind="docs")
    assert external_link.url == "https://example.com/docs"

    with pytest.raises(ValidationError):
        SocialLink(label="Bad", url="javascript:alert(1)", handle="@bad")

    valid_mail = SocialLink(label="Email", url="mailto:test@example.com", handle="test@example.com")
    assert valid_mail.url.startswith("mailto:")
