import re
from datetime import datetime, timezone
from uuid import uuid4
from fastapi import Depends
from app.core.config import Settings, get_settings
from app.repositories.base import TicketRepository
from app.repositories.ticket_repository import JsonTicketRepository
from app.schemas.ticket import (
    HomebaseRole,
    Ticket,
    TicketAffectedArea,
    TicketCategory,
    TicketCreate,
    TicketListResponse,
    TicketPriority,
    TicketRouteDecision,
    TicketStatus,
    TicketUpdate,
    WorkNote,
    WorkNoteCreate,
)
from app.services.ticket_routing import route_ticket

_INC_ID_RE = re.compile(r"^INC-(\d+)$")
_OPEN_STATUSES = frozenset({"new", "triaged", "in_progress"})


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def _next_ticket_id(items: list[Ticket]) -> str:
    max_num = 0
    for item in items:
        match = _INC_ID_RE.match(item.id)
        if match:
            max_num = max(max_num, int(match.group(1)))
    return f"INC-{max_num + 1:03d}"


def _dedupe_roles(roles: list[HomebaseRole], exclude: HomebaseRole) -> list[HomebaseRole]:
    seen: set[HomebaseRole] = set()
    result: list[HomebaseRole] = []
    for role in roles:
        if role != exclude and role not in seen:
            seen.add(role)
            result.append(role)
    return result[:6]


class TicketService:
    def __init__(self, ticket_repo: TicketRepository) -> None:
        self._ticket_repo = ticket_repo

    def list_tickets(
        self,
        status: TicketStatus | None = None,
        priority: TicketPriority | None = None,
        assigned_role: HomebaseRole | None = None,
        affected_area: TicketAffectedArea | None = None,
        category: TicketCategory | None = None,
        search: str | None = None,
    ) -> TicketListResponse:
        all_items = self._ticket_repo.list_all()
        filtered = all_items

        if status is not None:
            filtered = [item for item in filtered if item.status == status]
        if priority is not None:
            filtered = [item for item in filtered if item.priority == priority]
        if assigned_role is not None:
            filtered = [item for item in filtered if item.assigned_role == assigned_role]
        if affected_area is not None:
            filtered = [item for item in filtered if item.affected_area == affected_area]
        if category is not None:
            filtered = [item for item in filtered if item.category == category]

        if search:
            needle = search.strip().lower()
            if needle:
                filtered = [
                    item
                    for item in filtered
                    if needle in item.id.lower()
                    or needle in item.title.lower()
                    or needle in item.description.lower()
                    or needle in item.resolution_summary.lower()
                    or needle in item.assigned_role.lower()
                ]

        ordered = sorted(filtered, key=lambda item: item.id)
        open_count = sum(1 for item in ordered if item.status in _OPEN_STATUSES)
        waiting_count = sum(1 for item in ordered if item.status == "waiting_on_owner")
        resolved_count = sum(1 for item in ordered if item.status == "resolved")

        return TicketListResponse(
            items=ordered,
            total=len(ordered),
            open_count=open_count,
            waiting_on_owner_count=waiting_count,
            resolved_count=resolved_count,
        )

    def get_ticket(self, ticket_id: str) -> Ticket | None:
        return next(
            (item for item in self._ticket_repo.list_all() if item.id == ticket_id),
            None,
        )

    def preview_route(
        self,
        category: TicketCategory,
        affected_area: TicketAffectedArea,
        title: str,
        description: str,
    ) -> TicketRouteDecision:
        return route_ticket(
            category=category,
            affected_area=affected_area,
            title=title,
            description=description,
        )

    def create_ticket(self, payload: TicketCreate) -> Ticket:
        all_items = self._ticket_repo.list_all()
        decision = route_ticket(
            category=payload.category,
            affected_area=payload.affected_area,
            title=payload.title,
            description=payload.description,
        )
        assigned_role = payload.assigned_role or decision.assigned_role
        raw_handoffs = (
            payload.handoff_roles
            if payload.handoff_roles is not None
            else decision.handoff_roles
        )
        handoff_roles = _dedupe_roles(raw_handoffs, exclude=assigned_role)
        now = _utc_now_iso()

        ticket = Ticket(
            id=_next_ticket_id(all_items),
            title=payload.title.strip(),
            description=payload.description.strip(),
            category=payload.category,
            affected_area=payload.affected_area,
            priority=payload.priority,
            status=payload.status,
            assigned_role=assigned_role,
            handoff_roles=handoff_roles,
            work_notes=[],
            resolution_summary="",
            created_at=now,
            updated_at=now,
            source_submission_id=payload.source_submission_id,
        )
        all_items.append(ticket)
        self._ticket_repo.save_all(all_items)
        return ticket

    def update_ticket(self, ticket_id: str, payload: TicketUpdate) -> Ticket | None:
        all_items = self._ticket_repo.list_all()
        target = next((item for item in all_items if item.id == ticket_id), None)
        if target is None:
            return None

        updates = payload.model_dump(exclude_unset=True)
        for field in ("title", "description", "resolution_summary"):
            if field in updates and updates[field] is not None:
                updates[field] = updates[field].strip()

        next_assigned = updates.get("assigned_role", target.assigned_role)
        if "handoff_roles" in updates and updates["handoff_roles"] is not None:
            updates["handoff_roles"] = _dedupe_roles(
                updates["handoff_roles"],
                exclude=next_assigned,
            )
        elif "assigned_role" in updates:
            updates["handoff_roles"] = _dedupe_roles(
                target.handoff_roles,
                exclude=next_assigned,
            )

        updates["updated_at"] = _utc_now_iso()
        updated = target.model_copy(update=updates)
        next_items = [updated if item.id == ticket_id else item for item in all_items]
        self._ticket_repo.save_all(next_items)
        return updated

    def add_work_note(self, ticket_id: str, payload: WorkNoteCreate) -> Ticket | None:
        all_items = self._ticket_repo.list_all()
        target = next((item for item in all_items if item.id == ticket_id), None)
        if target is None:
            return None

        if len(target.work_notes) >= 50:
            raise ValueError("Ticket has reached the maximum of 50 work notes.")

        now = _utc_now_iso()
        note = WorkNote(
            id=f"wn-{uuid4().hex[:8]}",
            author=payload.author.strip(),
            author_role=payload.author_role,
            body=payload.body.strip(),
            created_at=now,
        )
        updated = target.model_copy(
            update={
                "work_notes": [*target.work_notes, note],
                "updated_at": now,
            }
        )
        next_items = [updated if item.id == ticket_id else item for item in all_items]
        self._ticket_repo.save_all(next_items)
        return updated

    def delete_ticket(self, ticket_id: str) -> bool:
        all_items = self._ticket_repo.list_all()
        remaining = [item for item in all_items if item.id != ticket_id]
        if len(remaining) == len(all_items):
            return False
        self._ticket_repo.save_all(remaining)
        return True


def get_ticket_service(
    settings: Settings = Depends(get_settings),
) -> TicketService:
    ticket_repo = JsonTicketRepository(settings.data_dir / "tickets.json")
    return TicketService(ticket_repo=ticket_repo)
