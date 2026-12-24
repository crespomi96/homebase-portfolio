from pydantic import BaseModel, Field


class SkillGroup(BaseModel):
    title: str = Field(..., min_length=1, max_length=80)
    items: list[str] = Field(default_factory=list)


class LearningFocus(BaseModel):
    topic: str = Field(..., min_length=1, max_length=100)
    description: str = Field(..., min_length=1)


class SocialLink(BaseModel):
    label: str = Field(..., min_length=1, max_length=40)
    url: str = Field(..., min_length=1)
    handle: str = Field(..., min_length=1, max_length=80)


class Profile(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    monogram: str = Field(..., min_length=1, max_length=4)
    headline: str = Field(..., min_length=1, max_length=200)
    location: str = Field(..., min_length=1, max_length=80)
    availability: str = Field(..., min_length=1, max_length=160)
    hero_summary: str = Field(..., min_length=1)
    about_paragraphs: list[str] = Field(default_factory=list)
    learning_focus: list[LearningFocus] = Field(default_factory=list)
    skill_groups: list[SkillGroup] = Field(default_factory=list)
    social_links: list[SocialLink] = Field(default_factory=list)
