from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from app.core.config import Settings, get_settings
from app.schemas.ticket import (
    HomebaseRole,
    Ticket,
    TicketAffectedArea,
    TicketCategory,
    TicketCreate,
    TicketListResponse,
    TicketPriority,
    TicketRouteDecision,
    TicketRoutePreviewRequest,
    TicketStatus,
    TicketUpdate,
    WorkNoteCreate,
)
from app.services.ticket_service import TicketService, get_ticket_service

router = APIRouter(prefix="/tickets", tags=["tickets"])


def require_ticket_writable(settings: Settings = Depends(get_settings)) -> None:
    if not settings.is_ticket_writable:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Ticket edits are disabled in production read-only mode.",
        )


def _ticket_not_found(ticket_id: str) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail=f"Ticket '{ticket_id}' not found.",
    )


@router.get(
    "",
    response_model=TicketListResponse,
    summary="List IT tickets with optional filters",
)
def list_tickets(
    status_filter: TicketStatus | None = Query(default=None, alias="status"),
    priority: TicketPriority | None = Query(default=None),
    assigned_role: HomebaseRole | None = Query(default=None),
    affected_area: TicketAffectedArea | None = Query(default=None),
    category: TicketCategory | None = Query(default=None),
    search: str | None = Query(default=None, max_length=100),
    service: TicketService = Depends(get_ticket_service),
) -> TicketListResponse:
    return service.list_tickets(
        status=status_filter,
        priority=priority,
        assigned_role=assigned_role,
        affected_area=affected_area,
        category=category,
        search=search,
    )


@router.post(
    "/route-preview",
    response_model=TicketRouteDecision,
    summary="Preview deterministic auto-triage routing without creating a ticket",
)
def preview_ticket_route(
    payload: TicketRoutePreviewRequest,
    service: TicketService = Depends(get_ticket_service),
) -> TicketRouteDecision:
    return service.preview_route(
        category=payload.category,
        affected_area=payload.affected_area,
        title=payload.title,
        description=payload.description,
    )


@router.get(
    "/{ticket_id}",
    response_model=Ticket,
    summary="Fetch a single ticket by ID",
)
def get_ticket(
    ticket_id: str,
    service: TicketService = Depends(get_ticket_service),
) -> Ticket:
    ticket = service.get_ticket(ticket_id)
    if ticket is None:
        raise _ticket_not_found(ticket_id)
    return ticket


@router.post(
    "",
    response_model=Ticket,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_ticket_writable)],
    summary="Create a new ticket with deterministic auto-triage",
)
def create_ticket(
    payload: TicketCreate,
    service: TicketService = Depends(get_ticket_service),
) -> Ticket:
    return service.create_ticket(payload)


@router.patch(
    "/{ticket_id}",
    response_model=Ticket,
    dependencies=[Depends(require_ticket_writable)],
    summary="Update ticket fields, status, assignment, or resolution",
)
def update_ticket(
    ticket_id: str,
    payload: TicketUpdate,
    service: TicketService = Depends(get_ticket_service),
) -> Ticket:
    updated = service.update_ticket(ticket_id, payload)
    if updated is None:
        raise _ticket_not_found(ticket_id)
    return updated


@router.post(
    "/{ticket_id}/notes",
    response_model=Ticket,
    dependencies=[Depends(require_ticket_writable)],
    summary="Append a work note to a ticket",
)
def add_ticket_work_note(
    ticket_id: str,
    payload: WorkNoteCreate,
    service: TicketService = Depends(get_ticket_service),
) -> Ticket:
    try:
        updated = service.add_work_note(ticket_id, payload)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc
    if updated is None:
        raise _ticket_not_found(ticket_id)
    return updated


@router.delete(
    "/{ticket_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_ticket_writable)],
    summary="Delete a ticket",
)
def delete_ticket(
    ticket_id: str,
    service: TicketService = Depends(get_ticket_service),
) -> Response:
    if not service.delete_ticket(ticket_id):
        raise _ticket_not_found(ticket_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
