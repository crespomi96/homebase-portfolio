"""Pydantic v2 schemas for portfolio projects."""

from typing import Literal
from pydantic import BaseModel, Field

ProjectStatus = Literal["live", "in_progress", "planned"]
ProjectLinkKind = Literal["live", "source", "docs"]


class ProjectLink(BaseModel):
    """Outbound link associated with a project (e.g., live demo or GitHub repo)."""

    label: str = Field(..., min_length=1, max_length=60)
    url: str = Field(..., min_length=1)
    kind: ProjectLinkKind = "live"


class Project(BaseModel):
    """Represents a single portfolio project in the Homebase catalog."""

    slug: str = Field(..., pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    name: str = Field(..., min_length=1, max_length=100)
    tagline: str = Field(..., min_length=1, max_length=180)
    description: str = Field(..., min_length=1)
    status: ProjectStatus
    category: str = Field(..., min_length=1, max_length=60)
    tech_stack: list[str] = Field(default_factory=list)
    highlights: list[str] = Field(default_factory=list)
    links: list[ProjectLink] = Field(default_factory=list)
    featured: bool = False
    thumbnail_url: str | None = None
    updated_label: str = "Active"


class ProjectListResponse(BaseModel):
    """Envelope returned by GET /api/v1/projects."""

    items: list[Project]
    total: int
    available_statuses: list[ProjectStatus]
