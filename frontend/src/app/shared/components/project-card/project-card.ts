import { Component, computed, input } from '@angular/core';
import { Project, STATUS_LABELS } from '../../../core/models/portfolio.models';

/**
 * Dossier-style standalone project card using Angular Signal inputs.
 * Displays numbered telemetry index, bespoke sunset artwork, status badge,
 * key highlights, stack tags, and outbound project actions.
 */
@Component({
  selector: 'app-project-card',
  standalone: true,
  templateUrl: './project-card.html',
  styleUrl: './project-card.css',
})
export class ProjectCard {
  readonly project = input.required<Project>();
  readonly index = input<number>(0);

  protected readonly statusLabel = computed(() => STATUS_LABELS[this.project().status]);
  protected readonly dossierCode = computed(() => String(this.index() + 1).padStart(2, '0'));
}
