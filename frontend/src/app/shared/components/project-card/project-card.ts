import { Component, computed, input } from '@angular/core';
import { Project, STATUS_LABELS } from '../../../core/models/portfolio.models';

/**
 * Reusable standalone project card using Angular Signal inputs.
 * Displays clean product artwork, category and status badge, highlights,
 * technology stack tags, and outbound project actions.
 */
@Component({
  selector: 'app-project-card',
  standalone: true,
  templateUrl: './project-card.html',
  styleUrl: './project-card.css',
})
export class ProjectCard {
  readonly project = input.required<Project>();

  protected readonly statusLabel = computed(() => STATUS_LABELS[this.project().status]);
}
