import { Component, computed, input } from '@angular/core';
import { Project, STATUS_LABELS } from '../../../core/models/portfolio.models';

/**
 * Reusable standalone card component powered by Angular Signal inputs.
 * Accepts any Project from the backend catalog and renders artwork, status,
 * key highlights, stack tags, and outbound project links.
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
