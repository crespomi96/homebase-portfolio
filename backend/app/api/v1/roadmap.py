from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from app.core.config import Settings, get_settings
from app.schemas.roadmap import (
    RoadmapBoardResponse,
    RoadmapItem,
    RoadmapItemCreate,
    RoadmapItemMove,
    RoadmapItemUpdate,
)
from app.services.roadmap_service import RoadmapService, get_roadmap_service

router = APIRouter(prefix="/roadmap", tags=["roadmap"])


def require_roadmap_writable(settings: Settings = Depends(get_settings)) -> None:
    if not settings.is_roadmap_writable:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Roadmap edits are disabled in production read-only mode.",
        )


def _item_not_found(item_id: str) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail=f"Roadmap item '{item_id}' not found.",
    )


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
    return service.get_board(project_slug=project_slug, search=search)


@router.post(
    "/items",
    response_model=RoadmapItem,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_roadmap_writable)],
    summary="Create a new Roadmap milestone",
)
def create_roadmap_item(
    payload: RoadmapItemCreate,
    service: RoadmapService = Depends(get_roadmap_service),
) -> RoadmapItem:
    return service.create_item(payload)


@router.patch(
    "/items/{item_id}",
    response_model=RoadmapItem,
    dependencies=[Depends(require_roadmap_writable)],
    summary="Update an existing Roadmap milestone",
)
def update_roadmap_item(
    item_id: str,
    payload: RoadmapItemUpdate,
    service: RoadmapService = Depends(get_roadmap_service),
) -> RoadmapItem:
    updated = service.update_item(item_id, payload)
    if updated is None:
        raise _item_not_found(item_id)
    return updated


@router.patch(
    "/items/{item_id}/move",
    response_model=RoadmapBoardResponse,
    dependencies=[Depends(require_roadmap_writable)],
    summary="Move or reorder a Roadmap milestone across or within columns",
)
def move_roadmap_item(
    item_id: str,
    payload: RoadmapItemMove,
    service: RoadmapService = Depends(get_roadmap_service),
) -> RoadmapBoardResponse:
    board = service.move_item(item_id, payload)
    if board is None:
        raise _item_not_found(item_id)
    return board


@router.delete(
    "/items/{item_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_roadmap_writable)],
    summary="Delete a Roadmap milestone",
)
def delete_roadmap_item(
    item_id: str,
    service: RoadmapService = Depends(get_roadmap_service),
) -> Response:
    if not service.delete_item(item_id):
        raise _item_not_found(item_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
