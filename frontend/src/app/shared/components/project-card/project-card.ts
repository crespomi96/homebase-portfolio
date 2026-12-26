import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Project, ProjectLink, STATUS_LABELS } from '../../../core/models/portfolio.models';
import { classifyProjectLink } from '../../../core/utils/safe-url';

interface ResolvedProjectLink {
  label: string;
  kind: ProjectLink['kind'];
  mode: 'internal' | 'external';
  target: string;
}

@Component({
  selector: 'app-project-card',
  imports: [RouterLink],
  templateUrl: './project-card.html',
  styleUrl: './project-card.css',
})
export class ProjectCard {
  readonly project = input.required<Project>();

  protected readonly statusLabel = computed(() => STATUS_LABELS[this.project().status]);

  // Filter out unsafe URL schemes (javascript:, data:, vbscript:, //evil.com) before binding.
  protected readonly safeLinks = computed<ResolvedProjectLink[]>(() =>
    this.project()
      .links.map((link) => {
        const classified = classifyProjectLink(link.url);
        if (classified.mode === 'blocked') {
          return null;
        }
        return {
          label: link.label,
          kind: link.kind,
          mode: classified.mode,
          target: classified.target,
        };
      })
      .filter((link): link is ResolvedProjectLink => link !== null),
  );
}
