"""Export validated static JSON snapshots for zero-cost static hosting.

Runs the exact same Pydantic schemas and service logic as the live FastAPI API
so static builds on Firebase Hosting match local development 1-for-1 without
duplicating source data in Git.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
REPO_ROOT = BACKEND_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.repositories.json_repository import (  # noqa: E402
    JsonProfileRepository,
    JsonProjectRepository,
    JsonRoadmapRepository,
)
from app.repositories.ticket_repository import JsonTicketRepository  # noqa: E402
from app.services.portfolio_service import PortfolioService  # noqa: E402
from app.services.roadmap_service import RoadmapService  # noqa: E402
from app.services.ticket_service import TicketService  # noqa: E402


def export_static_api(data_dir: Path, out_dir: Path) -> list[Path]:
    """Generate profile.json, projects.json, roadmap.json, and tickets.json in out_dir."""
    project_repo = JsonProjectRepository(data_dir / "projects.json")
    profile_repo = JsonProfileRepository(data_dir / "profile.json")
    roadmap_repo = JsonRoadmapRepository(data_dir / "roadmap.json")
    ticket_repo = JsonTicketRepository(data_dir / "tickets.json")

    portfolio_service = PortfolioService(project_repo=project_repo, profile_repo=profile_repo)
    roadmap_service = RoadmapService(roadmap_repo=roadmap_repo, project_repo=project_repo)
    ticket_service = TicketService(ticket_repo=ticket_repo)

    payloads = {
        "profile.json": portfolio_service.get_profile().model_dump(mode="json"),
        "projects.json": portfolio_service.list_projects().model_dump(mode="json"),
        "roadmap.json": roadmap_service.get_board().model_dump(mode="json"),
        "tickets.json": ticket_service.list_tickets().model_dump(mode="json"),
    }

    out_dir.mkdir(parents=True, exist_ok=True)
    written: list[Path] = []
    for filename, payload in payloads.items():
        target = out_dir / filename
        target.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
        written.append(target)
    return written


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--data-dir",
        type=Path,
        default=BACKEND_DIR / "data",
        help="Directory containing source profile.json, projects.json, and roadmap.json.",
    )
    parser.add_argument(
        "--out-dir",
        type=Path,
        default=REPO_ROOT / "frontend" / "public" / "api-static",
        help="Output directory for generated static API snapshots.",
    )
    args = parser.parse_args()
    written = export_static_api(data_dir=args.data_dir, out_dir=args.out_dir)
    for path in written:
        print(f"Exported {path}")


if __name__ == "__main__":
    main()
