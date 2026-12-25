from typing import Literal
from pydantic import BaseModel, Field
from app.schemas.project import SLUG_PATTERN

RoadmapStage = Literal["planned", "designing", "building", "shipped"]
RoadmapPriority = Literal["high", "medium", "low"]

ROADMAP_STAGE_ORDER: tuple[RoadmapStage, ...] = (
    "planned",
    "designing",
    "building",
    "shipped",
)


class RoadmapItemCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=140)
    summary: str = Field(default="", max_length=500)
    project_slug: str = Field(..., pattern=SLUG_PATTERN)
    stage: RoadmapStage = "planned"
    priority: RoadmapPriority = "medium"
    tags: list[str] = Field(default_factory=list, max_length=8)
    target_label: str = Field(default="Next Up", max_length=40)


class RoadmapItem(RoadmapItemCreate):
    id: str = Field(..., min_length=1, max_length=40)
    position: int = Field(default=0, ge=0)
    updated_at: str = Field(..., min_length=1)


class RoadmapItemUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=140)
    summary: str | None = Field(default=None, max_length=500)
    project_slug: str | None = Field(default=None, pattern=SLUG_PATTERN)
    stage: RoadmapStage | None = None
    priority: RoadmapPriority | None = None
    tags: list[str] | None = Field(default=None, max_length=8)
    target_label: str | None = Field(default=None, max_length=40)


class RoadmapItemMove(BaseModel):
    stage: RoadmapStage
    position: int = Field(..., ge=0)


class RoadmapProjectSummary(BaseModel):
    slug: str
    name: str
    category: str
    status: str
    total_items: int
    shipped_items: int
    in_flight_items: int
    progress_percent: int


class RoadmapBoardResponse(BaseModel):
    items: list[RoadmapItem]
    projects: list[RoadmapProjectSummary]
    stages: list[RoadmapStage]
    total: int
    shipped_count: int
    active_count: int
