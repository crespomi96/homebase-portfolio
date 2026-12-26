// TypeScript contracts strictly aligned with @pm's locked schema, backend/app/schemas/ticket.py, and firestore.rules.

export const HOMEBASE_ROLES = [
  'homebase-security',
  'homebase-ops',
  'homebase-marketer',
  'homebase-tech-writer',
  'homebase-pm',
  'homebase-dev',
] as const;

export type HomebaseRole = (typeof HOMEBASE_ROLES)[number];

export type WorkNoteAuthorRole = HomebaseRole | 'owner';

export const TICKET_PRIORITIES = ['P1', 'P2', 'P3', 'P4'] as const;
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];

export const TICKET_STATUSES = [
  'new',
  'triaged',
  'in_progress',
  'waiting_on_owner',
  'resolved',
] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const SUBMISSION_STATUSES = ['pending', 'promoted', 'dismissed'] as const;
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];

export const TICKET_CATEGORIES = [
  'bug',
  'copy',
  'ux',
  'security',
  'ops',
  'docs',
  'feature',
  'planning',
] as const;
export type TicketCategory = (typeof TICKET_CATEGORIES)[number];

export const TICKET_AFFECTED_AREAS = [
  'home',
  'projects',
  'roadmap',
  'about',
  'tickets',
  'profile',
  'navigation',
  'backend',
  'infrastructure',
  'docs',
  'sitewide',
] as const;
export type TicketAffectedArea = (typeof TICKET_AFFECTED_AREAS)[number];

export interface WorkNote {
  id: string;
  author: string;
  author_role: WorkNoteAuthorRole;
  body: string;
  created_at: string;
}

export interface Ticket {
  id: string;
  title: string;
  description: string;
  category: TicketCategory;
  affected_area: TicketAffectedArea;
  priority: TicketPriority;
  status: TicketStatus;
  assigned_role: HomebaseRole;
  handoff_roles: HomebaseRole[];
  work_notes: WorkNote[];
  resolution_summary: string;
  created_at: string;
  updated_at: string;
  source_submission_id: string | null;
}

export interface Submission {
  id: string;
  title: string;
  description: string;
  category: TicketCategory;
  affected_area: TicketAffectedArea;
  priority: TicketPriority;
  suggested_role: HomebaseRole;
  status: SubmissionStatus;
  submittedByUid: string;
  submittedByEmail: string;
  submittedByName: string;
  created_at: string;
  updated_at: string;
  promoted_ticket_id: string | null;
  reviewer_note: string | null;
}

export interface TicketSnapshotResponse {
  items: Ticket[];
  total: number;
}

export interface NewIntakeDraft {
  title: string;
  description: string;
  category: TicketCategory;
  affected_area: TicketAffectedArea;
  priority: TicketPriority;
  assigned_role_override?: HomebaseRole | null;
}

export interface RoutingResult {
  assigned_role: HomebaseRole;
  label: string;
  reason: string;
  handoff_roles: HomebaseRole[];
  matched_keywords: string[];
}

export const TICKET_LIMITS = {
  titleMin: 3,
  titleMax: 140,
  descriptionMin: 10,
  descriptionMax: 2000,
  workNoteMax: 1000,
  resolutionMax: 1000,
  reviewerNoteMax: 500,
} as const;

export const ROLE_LABELS: Record<HomebaseRole, string> = {
  'homebase-security': 'Cybersecurity',
  'homebase-ops': 'Operations',
  'homebase-marketer': 'Digital Marketer',
  'homebase-tech-writer': 'Technical Writer',
  'homebase-pm': 'Project Manager',
  'homebase-dev': 'Developer',
};

export const WORK_NOTE_ROLE_LABELS: Record<WorkNoteAuthorRole, string> = {
  ...ROLE_LABELS,
  owner: 'Owner',
};

export const TICKET_STATUS_LABELS: Record<TicketStatus, string> = {
  new: 'New',
  triaged: 'Triaged',
  in_progress: 'In Progress',
  waiting_on_owner: 'Waiting on Owner',
  resolved: 'Resolved',
};

export const SUBMISSION_STATUS_LABELS: Record<SubmissionStatus, string> = {
  pending: 'Pending Review',
  promoted: 'Promoted',
  dismissed: 'Dismissed',
};

export const PRIORITY_LABELS: Record<TicketPriority, string> = {
  P1: 'P1 Critical',
  P2: 'P2 High',
  P3: 'P3 Normal',
  P4: 'P4 Low',
};

export const CATEGORY_LABELS: Record<TicketCategory, string> = {
  bug: 'Bug',
  copy: 'Copy & Tone',
  ux: 'UX & Polish',
  security: 'Security',
  ops: 'Ops & Deploy',
  docs: 'Documentation',
  feature: 'Feature',
  planning: 'Planning',
};

export const AREA_LABELS: Record<TicketAffectedArea, string> = {
  home: 'Home',
  projects: 'Projects',
  roadmap: 'Roadmap',
  about: 'About',
  tickets: 'Tickets',
  profile: 'Profile',
  navigation: 'Navigation',
  backend: 'Backend',
  infrastructure: 'Infrastructure',
  docs: 'Docs',
  sitewide: 'Sitewide',
};
