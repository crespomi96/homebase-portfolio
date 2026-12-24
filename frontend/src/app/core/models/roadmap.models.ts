// TypeScript interfaces matching backend/app/schemas/roadmap.py.

export const ROADMAP_STAGES = ['planned', 'designing', 'building', 'shipped'] as const;
export type RoadmapStage = (typeof ROADMAP_STAGES)[number];

export const ROADMAP_PRIORITIES = ['high', 'medium', 'low'] as const;
export type RoadmapPriority = (typeof ROADMAP_PRIORITIES)[number];

export type RoadmapViewMode = 'board' | 'ledger';

export interface RoadmapItem {
  id: string;
  title: string;
  summary: string;
  project_slug: string;
  stage: RoadmapStage;
  priority: RoadmapPriority;
  position: number;
  tags: string[];
  target_label: string;
  updated_at: string;
}

export type RoadmapItemCreate = Omit<RoadmapItem, 'id' | 'position' | 'updated_at'>;
export type RoadmapItemUpdate = Partial<RoadmapItemCreate>;

export interface RoadmapItemMove {
  stage: RoadmapStage;
  position: number;
}

export interface RoadmapProjectSummary {
  slug: string;
  name: string;
  category: string;
  status: string;
  total_items: number;
  shipped_items: number;
  in_flight_items: number;
  progress_percent: number;
}

export interface RoadmapBoardResponse {
  items: RoadmapItem[];
  projects: RoadmapProjectSummary[];
  stages: RoadmapStage[];
  total: number;
  shipped_count: number;
  active_count: number;
}

export interface RoadmapStageMeta {
  key: RoadmapStage;
  label: string;
  description: string;
  emptyHint: string;
}

export const ROADMAP_STAGE_META: Record<RoadmapStage, RoadmapStageMeta> = {
  planned: {
    key: 'planned',
    label: 'Planned',
    description: 'Scoped ideas queued for upcoming sprints.',
    emptyHint: 'No queued milestones',
  },
  designing: {
    key: 'designing',
    label: 'Designing',
    description: 'Architecture, API contracts, and UX exploration.',
    emptyHint: 'Nothing in design right now',
  },
  building: {
    key: 'building',
    label: 'Building',
    description: 'Active implementation and verification in progress.',
    emptyHint: 'Ready for the next build',
  },
  shipped: {
    key: 'shipped',
    label: 'Shipped',
    description: 'Completed milestones live in production or main.',
    emptyHint: 'Completed builds land here',
  },
};

export const ROADMAP_PRIORITY_LABELS: Record<RoadmapPriority, string> = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};
