"""Roadmap REST router under /api/v1/roadmap."""

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from app.schemas.roadmap import (
    RoadmapBoardResponse,
    RoadmapItem,
    RoadmapItemCreate,
    RoadmapItemMove,
    RoadmapItemUpdate,
)
from app.services.roadmap_service import RoadmapService, get_roadmap_service

router = APIRouter(prefix="/roadmap", tags=["roadmap"])


@router.get(
    "",
    response_model=RoadmapBoardResponse,
    summary="Fetch the Roadmap board, milestones, and project progress rollups",
)
def get_roadmap_board(
    project_slug: str | None = Query(
        default=None,
        description="Optional project slug filter.",
    ),
    search: str | None = Query(
        default=None,
        max_length=100,
        description="Case-insensitive keyword filter across title, summary, tags, and project.",
    ),
    service: RoadmapService = Depends(get_roadmap_service),
) -> RoadmapBoardResponse:
    """Return all Roadmap items and per-project summaries."""
    return service.get_board(project_slug=project_slug, search=search)


@router.post(
    "/items",
    response_model=RoadmapItem,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new Roadmap milestone",
)
def create_roadmap_item(
    payload: RoadmapItemCreate,
    service: RoadmapService = Depends(get_roadmap_service),
) -> RoadmapItem:
    """Create and persist a new Roadmap milestone."""
    return service.create_item(payload)


@router.patch(
    "/items/{item_id}",
    response_model=RoadmapItem,
    summary="Update an existing Roadmap milestone",
)
def update_roadmap_item(
    item_id: str,
    payload: RoadmapItemUpdate,
    service: RoadmapService = Depends(get_roadmap_service),
) -> RoadmapItem:
    """Update milestone fields such as title, summary, stage, priority, or tags."""
    updated = service.update_item(item_id, payload)
    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Roadmap item '{item_id}' not found.",
        )
    return updated


@router.patch(
    "/items/{item_id}/move",
    response_model=RoadmapBoardResponse,
    summary="Move or reorder a Roadmap milestone across or within columns",
)
def move_roadmap_item(
    item_id: str,
    payload: RoadmapItemMove,
    service: RoadmapService = Depends(get_roadmap_service),
) -> RoadmapBoardResponse:
    """Persist drag-and-drop column transitions and vertical sort positions."""
    board = service.move_item(item_id, payload)
    if board is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Roadmap item '{item_id}' not found.",
        )
    return board


@router.delete(
    "/items/{item_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a Roadmap milestone",
)
def delete_roadmap_item(
    item_id: str,
    service: RoadmapService = Depends(get_roadmap_service),
) -> Response:
    """Remove a milestone from the Roadmap board."""
    deleted = service.delete_item(item_id)
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Roadmap item '{item_id}' not found.",
        )
    return Response(status_code=status.HTTP_204_NO_CONTENT)
