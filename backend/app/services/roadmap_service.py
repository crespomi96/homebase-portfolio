from datetime import datetime, timezone
from uuid import uuid4
from fastapi import Depends
from app.core.config import Settings, get_settings
from app.repositories.base import ProjectRepository, RoadmapRepository
from app.repositories.json_repository import JsonProjectRepository, JsonRoadmapRepository
from app.schemas.project import Project
from app.schemas.roadmap import (
    ROADMAP_STAGE_ORDER,
    RoadmapBoardResponse,
    RoadmapItem,
    RoadmapItemCreate,
    RoadmapItemMove,
    RoadmapItemUpdate,
    RoadmapProjectSummary,
    RoadmapStage,
)

_IN_FLIGHT_STAGES = frozenset({"designing", "building"})

_BUILTIN_PROJECT_META: dict[str, tuple[str, str, str]] = {
    "homebase-portfolio": ("Homebase Portfolio", "Portfolio & Lab", "in_progress"),
    "ticketing-system": ("Ticketing System", "ITSM & Operations", "planned"),
}


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def _clean_tags(tags: list[str]) -> list[str]:
    return [tag.strip() for tag in tags if tag.strip()][:8]


def _clean_target_label(label: str) -> str:
    return label.strip() or "Next Up"


def _normalize_positions(items: list[RoadmapItem]) -> list[RoadmapItem]:
    # Keeps per-column position indices contiguous (0..N-1) after inserts, moves, or deletes.
    normalized: list[RoadmapItem] = []
    for stage in ROADMAP_STAGE_ORDER:
        stage_items = sorted(
            (item for item in items if item.stage == stage),
            key=lambda item: (item.position, item.id),
        )
        for index, item in enumerate(stage_items):
            if item.position != index:
                normalized.append(item.model_copy(update={"position": index}))
            else:
                normalized.append(item)
    return normalized


class RoadmapService:
    def __init__(
        self,
        roadmap_repo: RoadmapRepository,
        project_repo: ProjectRepository,
    ) -> None:
        self._roadmap_repo = roadmap_repo
        self._project_repo = project_repo

    def get_board(
        self,
        project_slug: str | None = None,
        search: str | None = None,
    ) -> RoadmapBoardResponse:
        all_items = _normalize_positions(self._roadmap_repo.list_all())
        return self._build_board(all_items, project_slug=project_slug, search=search)

    def create_item(self, payload: RoadmapItemCreate) -> RoadmapItem:
        all_items = _normalize_positions(self._roadmap_repo.list_all())
        stage_count = sum(1 for item in all_items if item.stage == payload.stage)

        new_item = RoadmapItem(
            id=f"rm-{uuid4().hex[:6]}",
            title=payload.title.strip(),
            summary=payload.summary.strip(),
            project_slug=payload.project_slug,
            stage=payload.stage,
            priority=payload.priority,
            position=stage_count,
            tags=_clean_tags(payload.tags),
            target_label=_clean_target_label(payload.target_label),
            updated_at=_utc_now_iso(),
        )
        all_items.append(new_item)
        normalized = _normalize_positions(all_items)
        self._roadmap_repo.save_all(normalized)
        return next(item for item in normalized if item.id == new_item.id)

    def update_item(self, item_id: str, payload: RoadmapItemUpdate) -> RoadmapItem | None:
        all_items = _normalize_positions(self._roadmap_repo.list_all())
        target = next((item for item in all_items if item.id == item_id), None)
        if target is None:
            return None

        updates = payload.model_dump(exclude_unset=True)
        if "title" in updates and updates["title"] is not None:
            updates["title"] = updates["title"].strip()
        if "summary" in updates and updates["summary"] is not None:
            updates["summary"] = updates["summary"].strip()
        if "target_label" in updates and updates["target_label"] is not None:
            updates["target_label"] = _clean_target_label(updates["target_label"])
        if "tags" in updates and updates["tags"] is not None:
            updates["tags"] = _clean_tags(updates["tags"])

        next_stage: RoadmapStage = updates.get("stage", target.stage)
        if next_stage != target.stage:
            stage_count = sum(
                1 for item in all_items if item.stage == next_stage and item.id != item_id
            )
            updates["position"] = stage_count

        updates["updated_at"] = _utc_now_iso()
        updated_item = target.model_copy(update=updates)

        next_items = [updated_item if item.id == item_id else item for item in all_items]
        normalized = _normalize_positions(next_items)
        self._roadmap_repo.save_all(normalized)
        return next(item for item in normalized if item.id == item_id)

    def move_item(self, item_id: str, move: RoadmapItemMove) -> RoadmapBoardResponse | None:
        all_items = _normalize_positions(self._roadmap_repo.list_all())
        target = next((item for item in all_items if item.id == item_id), None)
        if target is None:
            return None

        # Pull the moved item out of its old column, clamp the target index into bounds,
        # insert it into the destination column, and re-index every column 0..N-1.
        by_stage: dict[RoadmapStage, list[RoadmapItem]] = {
            stage: [item for item in all_items if item.stage == stage and item.id != item_id]
            for stage in ROADMAP_STAGE_ORDER
        }

        destination = by_stage[move.stage]
        insert_index = max(0, min(move.position, len(destination)))
        moved = target.model_copy(
            update={
                "stage": move.stage,
                "position": insert_index,
                "updated_at": _utc_now_iso(),
            }
        )
        destination.insert(insert_index, moved)

        reordered: list[RoadmapItem] = []
        for stage in ROADMAP_STAGE_ORDER:
            for index, item in enumerate(by_stage[stage]):
                reordered.append(item.model_copy(update={"position": index}))

        self._roadmap_repo.save_all(reordered)
        return self._build_board(reordered)

    def delete_item(self, item_id: str) -> bool:
        all_items = _normalize_positions(self._roadmap_repo.list_all())
        remaining = [item for item in all_items if item.id != item_id]
        if len(remaining) == len(all_items):
            return False
        self._roadmap_repo.save_all(_normalize_positions(remaining))
        return True

    def _build_board(
        self,
        all_items: list[RoadmapItem],
        project_slug: str | None = None,
        search: str | None = None,
    ) -> RoadmapBoardResponse:
        catalog_projects = self._project_repo.list_all()
        project_summaries = self._build_project_summaries(catalog_projects, all_items)

        filtered = all_items
        if project_slug:
            filtered = [item for item in filtered if item.project_slug == project_slug]

        if search:
            needle = search.strip().lower()
            if needle:
                project_names = {summary.slug: summary.name.lower() for summary in project_summaries}
                filtered = [
                    item
                    for item in filtered
                    if needle in item.title.lower()
                    or needle in item.summary.lower()
                    or needle in item.target_label.lower()
                    or needle in project_names.get(item.project_slug, "")
                    or any(needle in tag.lower() for tag in item.tags)
                ]

        shipped_count = sum(1 for item in filtered if item.stage == "shipped")
        active_count = sum(1 for item in filtered if item.stage in _IN_FLIGHT_STAGES)

        return RoadmapBoardResponse(
            items=filtered,
            projects=project_summaries,
            stages=list(ROADMAP_STAGE_ORDER),
            total=len(filtered),
            shipped_count=shipped_count,
            active_count=active_count,
        )

    def _build_project_summaries(
        self,
        catalog_projects: list[Project],
        all_items: list[RoadmapItem],
    ) -> list[RoadmapProjectSummary]:
        project_map: dict[str, tuple[str, str, str]] = {
            project.slug: (project.name, project.category, project.status)
            for project in catalog_projects
        }

        item_slugs = {item.project_slug for item in all_items}
        ordered_slugs: list[str] = [project.slug for project in catalog_projects]
        for slug, meta in _BUILTIN_PROJECT_META.items():
            if slug not in project_map and (slug == "homebase-portfolio" or slug in item_slugs):
                project_map[slug] = meta
                ordered_slugs.append(slug)

        for item in all_items:
            if item.project_slug not in project_map:
                pretty_name = item.project_slug.replace("-", " ").title()
                project_map[item.project_slug] = (pretty_name, "Project Track", "in_progress")
                ordered_slugs.append(item.project_slug)

        summaries: list[RoadmapProjectSummary] = []
        for slug in ordered_slugs:
            name, category, status = project_map[slug]
            project_items = [item for item in all_items if item.project_slug == slug]
            total = len(project_items)
            shipped = sum(1 for item in project_items if item.stage == "shipped")
            in_flight = sum(1 for item in project_items if item.stage in _IN_FLIGHT_STAGES)
            progress_percent = round((shipped / total) * 100) if total > 0 else 0

            summaries.append(
                RoadmapProjectSummary(
                    slug=slug,
                    name=name,
                    category=category,
                    status=status,
                    total_items=total,
                    shipped_items=shipped,
                    in_flight_items=in_flight,
                    progress_percent=progress_percent,
                )
            )
        return summaries


# FastAPI calls this via Depends() on each request, which also lets tests swap in temp data via dependency_overrides.
def get_roadmap_service(
    settings: Settings = Depends(get_settings),
) -> RoadmapService:
    roadmap_repo = JsonRoadmapRepository(settings.data_dir / "roadmap.json")
    project_repo = JsonProjectRepository(settings.data_dir / "projects.json")
    return RoadmapService(roadmap_repo=roadmap_repo, project_repo=project_repo)
