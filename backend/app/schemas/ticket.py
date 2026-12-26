from typing import Literal
from pydantic import BaseModel, Field

PRIMARY_OWNER_EMAIL = "michaelcrespo16@gmail.com"
TICKET_ID_PATTERN = r"^[A-Za-z0-9_-]{1,40}$"
SUBMISSION_ID_PATTERN = r"^[A-Za-z0-9_-]{1,64}$"

HomebaseRole = Literal[
    "homebase-dev",
    "homebase-marketer",
    "homebase-ops",
    "homebase-security",
    "homebase-pm",
    "homebase-tech-writer",
]
WorkNoteAuthorRole = Literal[
    "homebase-dev",
    "homebase-marketer",
    "homebase-ops",
    "homebase-security",
    "homebase-pm",
    "homebase-tech-writer",
    "owner",
]
TicketPriority = Literal["P1", "P2", "P3", "P4"]
TicketStatus = Literal["new", "triaged", "in_progress", "waiting_on_owner", "resolved"]
SubmissionStatus = Literal["pending", "promoted", "dismissed"]
UserRole = Literal["admin", "viewer"]
TicketCategory = Literal[
    "bug",
    "copy",
    "ux",
    "security",
    "ops",
    "docs",
    "feature",
    "planning",
]
TicketAffectedArea = Literal[
    "home",
    "projects",
    "roadmap",
    "about",
    "tickets",
    "profile",
    "navigation",
    "backend",
    "infrastructure",
    "docs",
    "sitewide",
]

ROLE_PRIORITY_ORDER: tuple[HomebaseRole, ...] = (
    "homebase-security",
    "homebase-ops",
    "homebase-marketer",
    "homebase-tech-writer",
    "homebase-pm",
    "homebase-dev",
)

ROLE_DISPLAY_LABELS: dict[HomebaseRole, str] = {
    "homebase-security": "Cybersecurity",
    "homebase-ops": "Operations",
    "homebase-marketer": "Digital Marketer",
    "homebase-tech-writer": "Technical Writer",
    "homebase-pm": "Project Manager",
    "homebase-dev": "Developer",
}


class WorkNote(BaseModel):
    id: str = Field(..., min_length=1, max_length=40)
    author: str = Field(..., min_length=1, max_length=80)
    author_role: WorkNoteAuthorRole
    body: str = Field(..., min_length=1, max_length=1000)
    created_at: str = Field(..., min_length=10, max_length=40)


class WorkNoteCreate(BaseModel):
    author: str = Field(..., min_length=1, max_length=80)
    author_role: WorkNoteAuthorRole = "owner"
    body: str = Field(..., min_length=1, max_length=1000)


class TicketCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=140)
    description: str = Field(..., min_length=10, max_length=2000)
    category: TicketCategory
    affected_area: TicketAffectedArea
    priority: TicketPriority = "P3"
    status: TicketStatus = "new"
    assigned_role: HomebaseRole | None = None
    handoff_roles: list[HomebaseRole] | None = Field(default=None, max_length=6)
    source_submission_id: str | None = Field(default=None, min_length=1, max_length=64)


class Ticket(BaseModel):
    id: str = Field(..., min_length=1, max_length=40, pattern=TICKET_ID_PATTERN)
    title: str = Field(..., min_length=3, max_length=140)
    description: str = Field(..., min_length=10, max_length=2000)
    category: TicketCategory
    affected_area: TicketAffectedArea
    priority: TicketPriority = "P3"
    status: TicketStatus = "new"
    assigned_role: HomebaseRole
    handoff_roles: list[HomebaseRole] = Field(default_factory=list, max_length=6)
    work_notes: list[WorkNote] = Field(default_factory=list, max_length=50)
    resolution_summary: str = Field(default="", max_length=1000)
    created_at: str = Field(..., min_length=10, max_length=40)
    updated_at: str = Field(..., min_length=10, max_length=40)
    source_submission_id: str | None = Field(default=None, min_length=1, max_length=64)


class TicketUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=140)
    description: str | None = Field(default=None, min_length=10, max_length=2000)
    category: TicketCategory | None = None
    affected_area: TicketAffectedArea | None = None
    priority: TicketPriority | None = None
    status: TicketStatus | None = None
    assigned_role: HomebaseRole | None = None
    handoff_roles: list[HomebaseRole] | None = Field(default=None, max_length=6)
    resolution_summary: str | None = Field(default=None, max_length=1000)


class TicketRoutePreviewRequest(BaseModel):
    title: str = Field(default="", max_length=140)
    description: str = Field(default="", max_length=2000)
    category: TicketCategory
    affected_area: TicketAffectedArea


class TicketRouteDecision(BaseModel):
    assigned_role: HomebaseRole
    assigned_role_label: str
    handoff_roles: list[HomebaseRole] = Field(default_factory=list, max_length=3)
    reason: str
    matched_keywords: dict[HomebaseRole, list[str]] = Field(default_factory=dict)


class TicketListResponse(BaseModel):
    items: list[Ticket]
    total: int
    open_count: int
    waiting_on_owner_count: int
    resolved_count: int


class Submission(BaseModel):
    id: str = Field(..., min_length=1, max_length=64, pattern=SUBMISSION_ID_PATTERN)
    title: str = Field(..., min_length=3, max_length=140)
    description: str = Field(..., min_length=10, max_length=2000)
    category: TicketCategory
    affected_area: TicketAffectedArea
    priority: TicketPriority = "P3"
    suggested_role: HomebaseRole
    status: SubmissionStatus = "pending"
    submittedByUid: str = Field(..., min_length=1, max_length=128)
    submittedByEmail: str = Field(..., max_length=254)
    submittedByName: str = Field(..., min_length=1, max_length=100)
    created_at: str = Field(..., min_length=10, max_length=40)
    updated_at: str = Field(..., min_length=10, max_length=40)
    promoted_ticket_id: str | None = Field(default=None, min_length=1, max_length=40)
    reviewer_note: str | None = Field(default=None, max_length=500)


class UserProfile(BaseModel):
    uid: str = Field(..., min_length=1, max_length=128)
    displayName: str = Field(..., max_length=100)
    email: str = Field(..., min_length=3, max_length=254)
    photoURL: str | None = Field(default=None, max_length=500)
    role: UserRole = "viewer"
    createdAt: str = Field(..., min_length=10, max_length=40)
    lastLoginAt: str = Field(..., min_length=10, max_length=40)
