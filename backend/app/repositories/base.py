"""Repository interfaces defined with typing.Protocol.

Using Protocol (structural typing) means any class with matching methods satisfies the
contract without inheriting from a base class. Services depend only on these protocols,
so a future Cloud Firestore repository can replace the JSON files without changing any
service or router code.
"""

from typing import Protocol
from app.schemas.profile import Profile
from app.schemas.project import Project
from app.schemas.roadmap import RoadmapItem
from app.schemas.ticket import Ticket


class ProjectRepository(Protocol):
    def list_all(self) -> list[Project]: ...
    def get_by_slug(self, slug: str) -> Project | None: ...


class ProfileRepository(Protocol):
    def get_profile(self) -> Profile: ...


class RoadmapRepository(Protocol):
    def list_all(self) -> list[RoadmapItem]: ...
    def save_all(self, items: list[RoadmapItem]) -> None: ...


class TicketRepository(Protocol):
    def list_all(self) -> list[Ticket]: ...
    def save_all(self, items: list[Ticket]) -> None: ...
