// TypeScript interfaces matching backend/app/schemas/project.py and profile.py.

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
  title: string;
  description: string;
}

export interface SocialLink {
  label: string;
  url: string;
  handle: string;
}

export interface TeamAgent {
  id: string;
  title: string;
  description: string;
}

export interface Profile {
  team_agents?: TeamAgent[];
  name: string;
  headline: string;
  location: string;
  availability: string;
  hero_summary: string;
  about_paragraphs: string[];
  learning_focus: LearningFocus[];
  skill_groups: SkillGroup[];
  social_links: SocialLink[];
  team_agents?: TeamAgent[];
}

export const STATUS_LABELS: Record<ProjectStatus, string> = {
  live: 'Live',
  in_progress: 'In Progress',
  planned: 'Planned',
};
