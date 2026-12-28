from pydantic import BaseModel, Field
from app.schemas.project import SAFE_URL_PATTERN, SLUG_PATTERN


class SkillGroup(BaseModel):
    title: str = Field(..., min_length=1, max_length=80)
    items: list[str] = Field(default_factory=list)


class LearningFocus(BaseModel):
    title: str = Field(..., min_length=1, max_length=100)
    description: str = Field(..., min_length=1)


class SocialLink(BaseModel):
    label: str = Field(..., min_length=1, max_length=40)
    url: str = Field(..., min_length=1, pattern=SAFE_URL_PATTERN)
    handle: str = Field(..., min_length=1, max_length=80)


class TeamAgent(BaseModel):
    id: str = Field(..., pattern=SLUG_PATTERN)
    title: str = Field(..., min_length=1, max_length=80)
    description: str = Field(..., min_length=1)


class Profile(BaseModel):
    team_agents: list[TeamAgent] = Field(default_factory=list)
    name: str = Field(..., min_length=1, max_length=80)
    headline: str = Field(..., min_length=1, max_length=200)
    location: str = Field(..., min_length=1, max_length=80)
    availability: str = Field(..., min_length=1, max_length=160)
    hero_summary: str = Field(..., min_length=1)
    about_paragraphs: list[str] = Field(default_factory=list)
    learning_focus: list[LearningFocus] = Field(default_factory=list)
    skill_groups: list[SkillGroup] = Field(default_factory=list)
    social_links: list[SocialLink] = Field(default_factory=list)
    team_agents: list[TeamAgent] = Field(default_factory=list)
