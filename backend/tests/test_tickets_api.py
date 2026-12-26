import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from app.core.config import Settings, get_settings
from app.main import app
from app.schemas.ticket import Submission, Ticket, UserProfile
from app.services.ticket_routing import normalize_routing_text, route_ticket


def test_list_and_filter_tickets(api_client: TestClient) -> None:
    res = api_client.get("/api/v1/tickets")
    assert res.status_code == 200
    payload = res.json()
    assert payload["total"] == 3
    assert payload["open_count"] == 1
    assert payload["waiting_on_owner_count"] == 1
    assert payload["resolved_count"] == 1
    assert [item["id"] for item in payload["items"]] == ["INC-001", "INC-002", "INC-003"]

    by_status = api_client.get("/api/v1/tickets", params={"status": "waiting_on_owner"})
    assert by_status.status_code == 200
    assert [item["id"] for item in by_status.json()["items"]] == ["INC-002"]

    by_role = api_client.get("/api/v1/tickets", params={"assigned_role": "homebase-dev"})
    assert by_role.status_code == 200
    assert [item["id"] for item in by_role.json()["items"]] == ["INC-003"]

    by_priority = api_client.get("/api/v1/tickets", params={"priority": "P4"})
    assert by_priority.status_code == 200
    assert [item["id"] for item in by_priority.json()["items"]] == ["INC-001"]

    by_search = api_client.get("/api/v1/tickets", params={"search": "linkedin"})
    assert by_search.status_code == 200
    assert [item["id"] for item in by_search.json()["items"]] == ["INC-002"]


def test_get_ticket_success_and_404(api_client: TestClient) -> None:
    ok_res = api_client.get("/api/v1/tickets/INC-001")
    assert ok_res.status_code == 200
    assert ok_res.json()["id"] == "INC-001"

    missing = api_client.get("/api/v1/tickets/INC-999")
    assert missing.status_code == 404


def test_create_update_note_and_delete_ticket(api_client: TestClient) -> None:
    create_res = api_client.post(
        "/api/v1/tickets",
        json={
            "title": "Fix CORS header configuration on staging",
            "description": "Allow the preview origin safely without opening wildcard credentials.",
            "category": "bug",
            "affected_area": "backend",
            "priority": "P2",
        },
    )
    assert create_res.status_code == 201
    created = create_res.json()
    assert created["id"] == "INC-004"
    assert created["assigned_role"] == "homebase-security"
    assert "homebase-ops" in created["handoff_roles"]
    assert "homebase-dev" in created["handoff_roles"]
    assert created["source_submission_id"] is None

    note_res = api_client.post(
        "/api/v1/tickets/INC-004/notes",
        json={
            "author": "Cybersecurity",
            "author_role": "homebase-security",
            "body": "Confirmed CORS origin list should stay explicit.",
        },
    )
    assert note_res.status_code == 200
    assert len(note_res.json()["work_notes"]) == 1

    patch_res = api_client.patch(
        "/api/v1/tickets/INC-004",
        json={
            "status": "resolved",
            "resolution_summary": "Locked staging CORS allowlist to exact HTTPS origin.",
        },
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["status"] == "resolved"
    assert patch_res.json()["resolution_summary"].startswith("Locked staging CORS")

    del_res = api_client.delete("/api/v1/tickets/INC-004")
    assert del_res.status_code == 204
    assert api_client.delete("/api/v1/tickets/INC-004").status_code == 404


def test_manual_role_override_excludes_self_from_handoffs(api_client: TestClient) -> None:
    res = api_client.post(
        "/api/v1/tickets",
        json={
            "title": "Adjust deployment docs wording",
            "description": "Update wording for release steps in README documentation.",
            "category": "docs",
            "affected_area": "docs",
            "assigned_role": "homebase-ops",
            "handoff_roles": ["homebase-ops", "homebase-tech-writer", "homebase-tech-writer"],
        },
    )
    assert res.status_code == 201
    data = res.json()
    assert data["assigned_role"] == "homebase-ops"
    assert data["handoff_roles"] == ["homebase-tech-writer"]


def test_production_mode_blocks_ticket_writes_but_allows_reads_and_preview(
    api_client: TestClient,
) -> None:
    prod_settings = Settings(app_env="production")
    assert prod_settings.is_ticket_writable is False

    app.dependency_overrides[get_settings] = lambda: prod_settings
    try:
        assert api_client.get("/api/v1/tickets").status_code == 200

        preview_res = api_client.post(
            "/api/v1/tickets/route-preview",
            json={
                "title": "Deploy Firebase Hosting preview",
                "description": "CI workflow build failed on release branch.",
                "category": "ops",
                "affected_area": "infrastructure",
            },
        )
        assert preview_res.status_code == 200
        assert preview_res.json()["assigned_role"] == "homebase-ops"

        blocked_create = api_client.post(
            "/api/v1/tickets",
            json={
                "title": "Blocked ticket in prod",
                "description": "This write must return HTTP 403 in production mode.",
                "category": "bug",
                "affected_area": "home",
            },
        )
        assert blocked_create.status_code == 403
        assert blocked_create.json()["detail"] == "Ticket edits are disabled in production read-only mode."

        assert api_client.patch("/api/v1/tickets/INC-001", json={"priority": "P1"}).status_code == 403
        assert (
            api_client.post(
                "/api/v1/tickets/INC-001/notes",
                json={"author": "Test", "author_role": "owner", "body": "Blocked note."},
            ).status_code
            == 403
        )
        assert api_client.delete("/api/v1/tickets/INC-001").status_code == 403
    finally:
        app.dependency_overrides.pop(get_settings, None)


def test_ticket_writes_enabled_override(api_client: TestClient) -> None:
    assert Settings(app_env="production", ticket_writes_enabled=True).is_ticket_writable is True
    assert Settings(app_env="development", ticket_writes_enabled=False).is_ticket_writable is False


def test_routing_matrix_exact_rules_and_reasons() -> None:
    assert normalize_routing_text("CI/CD!", "Hello—world") == " ci cd hello world "

    # Step 1: Direct category matches
    for category, expected_role, expected_label in (
        ("security", "homebase-security", "Cybersecurity"),
        ("ops", "homebase-ops", "Operations"),
        ("copy", "homebase-marketer", "Digital Marketer"),
        ("docs", "homebase-tech-writer", "Technical Writer"),
        ("planning", "homebase-pm", "Project Manager"),
    ):
        decision = route_ticket(category, "sitewide", "Generic title", "Generic description text.")
        assert decision.assigned_role == expected_role
        assert decision.reason == f"Routed to {expected_label} ({expected_role}): category is '{category}'."

    # Step 2: Security keyword override on bug/ux/feature
    sec_override = route_ticket(
        "feature",
        "projects",
        "Fix XSS risk in Angular component",
        "HTML button drawer layout needs Angular CSS cleanup too.",
    )
    assert sec_override.assigned_role == "homebase-security"
    assert sec_override.reason == (
        "Routed to Cybersecurity (homebase-security): "
        "security keyword override matched xss."
    )
    assert sec_override.handoff_roles == ["homebase-dev"]

    # Step 3: Keyword score winner & priority tie-breaker
    tie_decision = route_ticket(
        "bug",
        "roadmap",
        "Check deploy pipeline and angular view",
        "Single match each.",
    )
    assert tie_decision.assigned_role == "homebase-ops"
    assert tie_decision.reason == (
        "Routed to Operations (homebase-ops): matched 1 keyword(s) (deploy)."
    )
    assert tie_decision.handoff_roles == ["homebase-dev"]

    dev_score = route_ticket(
        "ux",
        "navigation",
        "Angular route transition animation",
        "Remove cache flicker on mobile dark mode theme.",
    )
    assert dev_score.assigned_role == "homebase-dev"
    assert dev_score.reason.startswith("Routed to Developer (homebase-dev): matched ")

    # Step 4: Affected area fallbacks
    for area, expected_role, expected_label in (
        ("infrastructure", "homebase-ops", "Operations"),
        ("docs", "homebase-tech-writer", "Technical Writer"),
        ("profile", "homebase-marketer", "Digital Marketer"),
        ("home", "homebase-dev", "Developer"),
        ("tickets", "homebase-dev", "Developer"),
    ):
        fallback = route_ticket("bug", area, "Check item", "Needs review soon.")
        assert fallback.assigned_role == expected_role
        assert fallback.reason == (
            f"Routed to {expected_label} ({expected_role}): "
            f"default owner for affected area '{area}'."
        )

    # Marketer copy ticket on UI area adds homebase-dev handoff
    copy_handoff = route_ticket("copy", "about", "Refine heading", "Shorten text.")
    assert copy_handoff.handoff_roles == ["homebase-dev"]


def test_seeded_audit_ticket_contracts() -> None:
    ticket = Ticket(
        id="INC-100",
        title="Valid title",
        description="Valid ticket description with enough length.",
        category="bug",
        affected_area="home",
        assigned_role="homebase-dev",
        created_at="2026-12-26T00:00:00Z",
        updated_at="2026-12-26T00:00:00Z",
    )
    assert ticket.priority == "P3"
    assert ticket.status == "new"
    assert ticket.source_submission_id is None

    with pytest.raises(ValidationError):
        Ticket(
            id="bad/id",
            title="Valid title",
            description="Valid ticket description with enough length.",
            category="bug",
            affected_area="home",
            assigned_role="homebase-dev",
            created_at="2026-12-26T00:00:00Z",
            updated_at="2026-12-26T00:00:00Z",
        )

    sub = Submission(
        id="sub-001",
        title="Visitor idea",
        description="Add keyboard shortcut guide for the queue view.",
        category="docs",
        affected_area="tickets",
        suggested_role="homebase-tech-writer",
        submittedByUid="uid-123",
        submittedByEmail="visitor@example.com",
        submittedByName="Visitor",
        created_at="2026-12-26T00:00:00Z",
        updated_at="2026-12-26T00:00:00Z",
    )
    assert sub.status == "pending"

    user = UserProfile(
        uid="uid-123",
        displayName="Visitor",
        email="visitor@example.com",
        photoURL="https://example.com/avatar.png",
        role="viewer",
        createdAt="2026-12-26T00:00:00Z",
        lastLoginAt="2026-12-26T00:00:00Z",
    )
    assert user.role == "viewer"
