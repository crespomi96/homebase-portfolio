import { Injectable } from '@angular/core';
import {
  HOMEBASE_ROLES,
  HomebaseRole,
  ROLE_LABELS,
  RoutingResult,
  Ticket,
  TicketAffectedArea,
  TicketCategory,
} from '../models/ticket.models';

// Exact TypeScript port of @pm's locked deterministic auto-triage routing matrix.
const ROLE_KEYWORDS: Record<HomebaseRole, readonly string[]> = {
  'homebase-security': [
    'security',
    'xss',
    'csrf',
    'cors',
    'csp',
    'rbac',
    'firestore rules',
    'security rules',
    'authentication',
    'authorization',
    'oauth',
    'sso',
    'jwt',
    'secret',
    'secrets',
    'credential',
    'credentials',
    'injection',
    'vulnerability',
    'privilege',
    'owasp',
    'security headers',
    'innerhtml',
    'bypass',
    'lockout',
    'permission',
    'permissions',
  ],
  'homebase-ops': [
    'deploy',
    'deployment',
    'ci cd',
    'github actions',
    'ci workflow',
    'ci pipeline',
    'firebase hosting',
    'cloud run',
    'dependabot',
    'staging',
    'release',
    'rollback',
    'dns',
    'ssl',
    'domain',
    'hosting',
    'build failed',
  ],
  'homebase-marketer': [
    'copy',
    'copywriting',
    'wording',
    'messaging',
    'headline',
    'tagline',
    'bio',
    'linkedin',
    'recruiter',
    'hiring manager',
    'tone',
    'em dash',
    'branding',
    'cta',
    'phrasing',
    'typo',
    'spelling',
    'grammar',
  ],
  'homebase-tech-writer': [
    'readme',
    'documentation',
    'docs',
    'mermaid',
    'diagram',
    'data flow',
    'walkthrough',
    'guide',
    'small business overview',
    'architecture doc',
    'table of contents',
  ],
  'homebase-pm': [
    'roadmap priority',
    'milestone',
    'scope',
    'iteration',
    'project timeline',
    'decision log',
    'prioritize',
    'prioritization',
    'backlog',
    'sprint',
    'handoff',
  ],
  'homebase-dev': [
    'angular',
    'fastapi',
    'pydantic',
    'typescript',
    'python',
    'css',
    'html',
    'component',
    'route',
    'routing',
    'routerlink',
    'api',
    'endpoint',
    'schema',
    'test',
    'pytest',
    'vitest',
    'animation',
    'transition',
    'cache',
    'caching',
    'layout',
    'responsive',
    'mobile',
    'dark mode',
    'theme',
    'drag and drop',
    'button',
    'drawer',
    'modal',
    'form',
    'bug',
    'error',
    'crash',
    'broken',
    'console',
    'signal',
  ],
};

const DIRECT_CATEGORY_ROLE: Partial<Record<TicketCategory, HomebaseRole>> = {
  security: 'homebase-security',
  ops: 'homebase-ops',
  copy: 'homebase-marketer',
  docs: 'homebase-tech-writer',
  planning: 'homebase-pm',
};

const AREA_FALLBACK_ROLE: Partial<Record<TicketAffectedArea, HomebaseRole>> = {
  infrastructure: 'homebase-ops',
  docs: 'homebase-tech-writer',
  profile: 'homebase-marketer',
};

const MARKETER_DEV_HANDOFF_AREAS = new Set<TicketAffectedArea>([
  'home',
  'about',
  'navigation',
  'projects',
  'tickets',
  'sitewide',
]);

const SECURITY_DEV_HANDOFF_AREAS = new Set<TicketAffectedArea>([
  'backend',
  'tickets',
  'infrastructure',
  'projects',
  'sitewide',
]);

@Injectable({ providedIn: 'root' })
export class TicketRoutingService {
  normalizeText(title: string, description: string): string {
    const cleaned = `${title} ${description}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
    return ` ${cleaned} `;
  }

  route(
    category: TicketCategory,
    affectedArea: TicketAffectedArea,
    title: string,
    description: string,
  ): RoutingResult {
    const normalized = this.normalizeText(title, description);
    const matches: Record<HomebaseRole, string[]> = {
      'homebase-security': [],
      'homebase-ops': [],
      'homebase-marketer': [],
      'homebase-tech-writer': [],
      'homebase-pm': [],
      'homebase-dev': [],
    };

    for (const role of HOMEBASE_ROLES) {
      for (const kw of ROLE_KEYWORDS[role]) {
        if (normalized.includes(` ${kw} `)) {
          matches[role].push(kw);
        }
      }
    }

    let assignedRole: HomebaseRole;
    let reason: string;
    const directRole = DIRECT_CATEGORY_ROLE[category];

    if (directRole) {
      assignedRole = directRole;
      reason = `Routed to ${ROLE_LABELS[assignedRole]} (${assignedRole}): category is '${category}'.`;
    } else if (matches['homebase-security'].length > 0) {
      assignedRole = 'homebase-security';
      const top = matches['homebase-security'].slice(0, 3).join(', ');
      reason = `Routed to Cybersecurity (homebase-security): security keyword override matched ${top}.`;
    } else {
      let bestRole: HomebaseRole | null = null;
      let bestScore = 0;

      // HOMEBASE_ROLES is ordered by @pm's tie-breaker priority (security -> dev).
      for (const role of HOMEBASE_ROLES) {
        const score = matches[role].length;
        if (score > bestScore) {
          bestScore = score;
          bestRole = role;
        }
      }

      if (bestRole && bestScore > 0) {
        assignedRole = bestRole;
        const top = matches[bestRole].slice(0, 3).join(', ');
        reason = `Routed to ${ROLE_LABELS[assignedRole]} (${assignedRole}): matched ${bestScore} keyword(s) (${top}).`;
      } else {
        assignedRole = AREA_FALLBACK_ROLE[affectedArea] ?? 'homebase-dev';
        reason = `Routed to ${ROLE_LABELS[assignedRole]} (${assignedRole}): default owner for affected area '${affectedArea}'.`;
      }
    }

    const handoffSet = new Set<HomebaseRole>();
    for (const role of HOMEBASE_ROLES) {
      if (role !== assignedRole && matches[role].length >= 1) {
        handoffSet.add(role);
      }
    }
    if (assignedRole === 'homebase-marketer' && MARKETER_DEV_HANDOFF_AREAS.has(affectedArea)) {
      handoffSet.add('homebase-dev');
    }
    if (assignedRole === 'homebase-security' && SECURITY_DEV_HANDOFF_AREAS.has(affectedArea)) {
      handoffSet.add('homebase-dev');
    }

    const handoffRoles = HOMEBASE_ROLES.filter(
      (role) => role !== assignedRole && handoffSet.has(role),
    ).slice(0, 3);

    return {
      assigned_role: assignedRole,
      label: ROLE_LABELS[assignedRole],
      reason,
      handoff_roles: handoffRoles,
      matched_keywords: matches[assignedRole],
    };
  }

  buildDispatchPrompt(ticket: Ticket): string {
    const handoffText = ticket.handoff_roles.length > 0 ? ticket.handoff_roles.join(', ') : 'none';
    const notesText =
      ticket.work_notes.length > 0
        ? ticket.work_notes
            .map((note) => `- [${note.author_role}] ${note.author}: ${note.body}`)
            .join('\n')
        : '- No work notes recorded yet.';

    return [
      `Use the \`${ticket.assigned_role}\` skill to resolve Homebase ticket ${ticket.id}.`,
      '',
      `Title: ${ticket.title}`,
      `Category: ${ticket.category} | Area: ${ticket.affected_area} | Priority: ${ticket.priority} | Status: ${ticket.status}`,
      `Handoff roles: ${handoffText}`,
      '',
      'Description:',
      ticket.description,
      '',
      'Work notes:',
      notesText,
      '',
      'When complete, run the required tests, summarize the fix without em-dashes, and update the ticket status/resolution note.',
    ].join('\n');
  }
}
