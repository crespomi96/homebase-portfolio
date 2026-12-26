import json
from collections.abc import Iterator
from pathlib import Path
import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.repositories.json_repository import (
    JsonProfileRepository,
    JsonProjectRepository,
    JsonRoadmapRepository,
)
from app.repositories.ticket_repository import JsonTicketRepository
from app.services.portfolio_service import PortfolioService, get_portfolio_service
from app.services.roadmap_service import RoadmapService, get_roadmap_service
from app.services.ticket_service import TicketService, get_ticket_service

SAMPLE_PROFILE = {
    "name": "Test Builder",
    "headline": "Software developer building test fixtures.",
    "location": "Raleigh, NC",
    "availability": "Open to opportunities",
    "hero_summary": "Isolated fixture profile for API behavior tests.",
    "about_paragraphs": [
        "First paragraph for profile contract verification.",
        "Second paragraph for profile contract verification.",
    ],
    "learning_focus": [
        {"title": "Frontend", "description": "Signals and clean CSS tokens."},
        {"title": "Backend", "description": "FastAPI and Pydantic validation."},
    ],
    "skill_groups": [
        {"title": "Frontend", "items": ["Angular", "TypeScript"]},
        {"title": "Backend", "items": ["Python", "FastAPI"]},
    ],
    "social_links": [
        {"label": "GitHub", "url": "https://github.com/example", "handle": "@example"},
    ],
}

SAMPLE_PROJECTS = [
    {
        "slug": "alpha-tracker",
        "name": "Alpha Tracker",
        "tagline": "Pipeline workspace for interview tracking.",
        "description": "Tracks applications, interview rounds, and follow-ups.",
        "status": "live",
        "category": "Productivity",
        "tech_stack": ["Python", "FastAPI"],
        "highlights": ["Fast filtering"],
        "links": [{"label": "Live", "url": "https://example.com/alpha", "kind": "live"}],
        "featured": True,
        "thumbnail_url": None,
    },
    {
        "slug": "beta-ledger",
        "name": "Beta Ledger",
        "tagline": "Shift earnings and expense log.",
        "description": "Logs shifts, payouts, and mileage.",
        "status": "in_progress",
        "category": "Finance",
        "tech_stack": ["Angular", "TypeScript"],
        "highlights": ["Weekly totals"],
        "links": [],
        "featured": False,
        "thumbnail_url": None,
    },
]

SAMPLE_ROADMAP = [
    {
        "id": "rm-01",
        "title": "Initial shift ledger",
        "summary": "Core shift and payout table.",
        "project_slug": "beta-ledger",
        "stage": "shipped",
        "priority": "high",
        "position": 0,
        "tags": ["Finance", "Core"],
        "target_label": "v1.0",
        "updated_at": "2026-12-01T12:00:00Z",
    },
    {
        "id": "rm-02",
        "title": "Interview pipeline reminders",
        "summary": "Follow-up reminders for active applications.",
        "project_slug": "alpha-tracker",
        "stage": "building",
        "priority": "high",
        "position": 0,
        "tags": ["Notifications"],
        "target_label": "Sprint 2",
        "updated_at": "2026-12-10T12:00:00Z",
    },
    {
        "id": "rm-03",
        "title": "Firestore repository adapter",
        "summary": "Swap JSON storage for Cloud Firestore in production.",
        "project_slug": "homebase-portfolio",
        "stage": "designing",
        "priority": "medium",
        "position": 0,
        "tags": ["FastAPI", "Firestore"],
        "target_label": "Phase 2",
        "updated_at": "2026-12-15T12:00:00Z",
    },
    {
        "id": "rm-04",
        "title": "CSV export",
        "summary": "Export quarterly shift logs to CSV.",
        "project_slug": "beta-ledger",
        "stage": "planned",
        "priority": "low",
        "position": 0,
        "tags": ["Export"],
        "target_label": "Backlog",
        "updated_at": "2026-12-18T12:00:00Z",
    },
]


SAMPLE_TICKETS = [
    {
        "id": "INC-001",
        "title": "Fix About page heading tone",
        "description": "Shorten the skills section heading on the About page for clarity.",
        "category": "copy",
        "affected_area": "about",
        "priority": "P4",
        "status": "resolved",
        "assigned_role": "homebase-marketer",
        "handoff_roles": ["homebase-dev"],
        "work_notes": [
            {
                "id": "wn-001",
                "author": "Digital Marketer",
                "author_role": "homebase-marketer",
                "body": "Proposed clearer heading text.",
                "created_at": "2026-12-20T10:05:00Z",
            }
        ],
        "resolution_summary": "Updated heading copy.",
        "created_at": "2026-12-20T10:00:00Z",
        "updated_at": "2026-12-20T10:15:00Z",
        "source_submission_id": None,
    },
    {
        "id": "INC-002",
        "title": "Update LinkedIn vanity URL slug",
        "description": "Waiting on the owner to claim a custom LinkedIn profile handle.",
        "category": "copy",
        "affected_area": "profile",
        "priority": "P3",
        "status": "waiting_on_owner",
        "assigned_role": "homebase-marketer",
        "handoff_roles": ["homebase-pm"],
        "work_notes": [],
        "resolution_summary": "",
        "created_at": "2026-12-21T10:00:00Z",
        "updated_at": "2026-12-21T10:00:00Z",
        "source_submission_id": None,
    },
    {
        "id": "INC-003",
        "title": "Cache static catalog fetches",
        "description": "Avoid skeleton flashes when navigating between Angular routes.",
        "category": "ux",
        "affected_area": "navigation",
        "priority": "P3",
        "status": "in_progress",
        "assigned_role": "homebase-dev",
        "handoff_roles": [],
        "work_notes": [],
        "resolution_summary": "",
        "created_at": "2026-12-22T10:00:00Z",
        "updated_at": "2026-12-22T10:00:00Z",
        "source_submission_id": None,
    },
]


@pytest.fixture()
def api_client(tmp_path: Path) -> Iterator[TestClient]:
    """TestClient wired to isolated temp JSON files via FastAPI dependency_overrides."""
    profile_path = tmp_path / "profile.json"
    projects_path = tmp_path / "projects.json"
    roadmap_path = tmp_path / "roadmap.json"
    tickets_path = tmp_path / "tickets.json"

    profile_path.write_text(json.dumps(SAMPLE_PROFILE), encoding="utf-8")
    projects_path.write_text(json.dumps(SAMPLE_PROJECTS), encoding="utf-8")
    roadmap_path.write_text(json.dumps(SAMPLE_ROADMAP), encoding="utf-8")
    tickets_path.write_text(json.dumps(SAMPLE_TICKETS), encoding="utf-8")

    def _override_portfolio() -> PortfolioService:
        return PortfolioService(
            project_repo=JsonProjectRepository(projects_path),
            profile_repo=JsonProfileRepository(profile_path),
        )

    def _override_roadmap() -> RoadmapService:
        return RoadmapService(
            roadmap_repo=JsonRoadmapRepository(roadmap_path),
            project_repo=JsonProjectRepository(projects_path),
        )

    def _override_tickets() -> TicketService:
        return TicketService(
            ticket_repo=JsonTicketRepository(tickets_path),
        )

    app.dependency_overrides[get_portfolio_service] = _override_portfolio
    app.dependency_overrides[get_roadmap_service] = _override_roadmap
    app.dependency_overrides[get_ticket_service] = _override_tickets
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.pop(get_portfolio_service, None)
        app.dependency_overrides.pop(get_roadmap_service, None)
        app.dependency_overrides.pop(get_ticket_service, None)
