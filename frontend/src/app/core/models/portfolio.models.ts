/**
 * TypeScript contracts mirroring the FastAPI Pydantic v2 schemas.
 * Keeping frontend interfaces strictly aligned with backend schemas prevents
 * drift as new projects and profile sections are added.
 */

export type ProjectStatus = 'live' | 'in_progress' | 'planned';
export type ProjectLinkKind = 'live' | 'source' | 'docs';

export interface ProjectLink {
  label: string;
  url: string;
  kind: ProjectLinkKind;
}

export interface Project {
  slug: string;
  name: string;
  tagline: string;
  description: string;
  status: ProjectStatus;
  category: string;
  tech_stack: string[];
  highlights: string[];
  links: ProjectLink[];
  featured: boolean;
  thumbnail_url: string | null;
  updated_label: string;
}

export interface ProjectListResponse {
  items: Project[];
  total: number;
  available_statuses: ProjectStatus[];
}

export interface SkillGroup {
  title: string;
  items: string[];
}

export interface LearningFocus {
  topic: string;
  description: string;
}

export interface SocialLink {
  label: string;
  url: string;
  handle: string;
}

export interface Profile {
  name: string;
  monogram: string;
  headline: string;
  location: string;
  availability: string;
  hero_summary: string;
  about_paragraphs: string[];
  learning_focus: LearningFocus[];
  skill_groups: SkillGroup[];
  social_links: SocialLink[];
}

export const STATUS_LABELS: Record<ProjectStatus, string> = {
  live: 'Live',
  in_progress: 'In Progress',
  planned: 'Planned',
};
