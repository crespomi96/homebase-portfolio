"""Pydantic v2 schemas for the dual-mode Roadmap Kanban & Ledger."""

from typing import Literal
from pydantic import BaseModel, Field

RoadmapStage = Literal["planned", "designing", "building", "shipped"]
RoadmapPriority = Literal["high", "medium", "low"]

ROADMAP_STAGE_ORDER: tuple[RoadmapStage, ...] = (
    "planned",
    "designing",
    "building",
    "shipped",
)


class RoadmapItem(BaseModel):
    """Represents a single trackable milestone or deliverable on the Roadmap."""

    id: str = Field(..., min_length=1, max_length=40)
    title: str = Field(..., min_length=1, max_length=140)
    summary: str = Field(default="", max_length=500)
    project_slug: str = Field(..., pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    stage: RoadmapStage = "planned"
    priority: RoadmapPriority = "medium"
    position: int = Field(default=0, ge=0)
    tags: list[str] = Field(default_factory=list)
    target_label: str = Field(default="Next Up", max_length=40)
    updated_at: str = Field(..., min_length=1)


class RoadmapItemCreate(BaseModel):
    """Request payload for creating a new Roadmap milestone."""

    title: str = Field(..., min_length=1, max_length=140)
    summary: str = Field(default="", max_length=500)
    project_slug: str = Field(..., pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    stage: RoadmapStage = "planned"
    priority: RoadmapPriority = "medium"
    tags: list[str] = Field(default_factory=list, max_length=8)
    target_label: str = Field(default="Next Up", max_length=40)


class RoadmapItemUpdate(BaseModel):
    """Partial update payload for editing a Roadmap milestone."""

    title: str | None = Field(default=None, min_length=1, max_length=140)
    summary: str | None = Field(default=None, max_length=500)
    project_slug: str | None = Field(
        default=None,
        pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$",
    )
    stage: RoadmapStage | None = None
    priority: RoadmapPriority | None = None
    tags: list[str] | None = Field(default=None, max_length=8)
    target_label: str | None = Field(default=None, max_length=40)


class RoadmapItemMove(BaseModel):
    """Payload for dragging or reordering a milestone across or within stages."""

    stage: RoadmapStage
    position: int = Field(..., ge=0)


class RoadmapProjectSummary(BaseModel):
    """Aggregated progress metadata for each project shown on the Roadmap."""

    slug: str
    name: str
    category: str
    status: str
    total_items: int
    shipped_items: int
    in_flight_items: int
    progress_percent: int


class RoadmapBoardResponse(BaseModel):
    """Hydrated response powering both the Kanban Board and Roadmap Ledger views."""

    items: list[RoadmapItem]
    projects: list[RoadmapProjectSummary]
    stages: list[RoadmapStage]
    total: int
    shipped_count: int
    active_count: int
