from typing import Literal
from pydantic import BaseModel, Field

SLUG_PATTERN = r"^[a-z0-9]+(?:-[a-z0-9]+)*$"
# Matches safe internal paths (rejecting protocol-relative '//' and '/\') or http(s) URLs.
PROJECT_LINK_URL_PATTERN = r"^(?:/(?:[^\s/\\][^\s]*)?|https?://[^\s]+)$"
SAFE_URL_PATTERN = r"^(?:https?://|mailto:).+"

ProjectStatus = Literal["live", "in_progress", "planned"]
ProjectLinkKind = Literal["live", "source", "docs"]

PROJECT_STATUS_ORDER: tuple[ProjectStatus, ...] = ("live", "in_progress", "planned")


class ProjectLink(BaseModel):
    label: str = Field(..., min_length=1, max_length=60)
    url: str = Field(..., min_length=1, pattern=PROJECT_LINK_URL_PATTERN)
    kind: ProjectLinkKind = "live"


class Project(BaseModel):
    slug: str = Field(..., pattern=SLUG_PATTERN)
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


class ProjectListResponse(BaseModel):
    items: list[Project]
    total: int
    available_statuses: list[ProjectStatus]
