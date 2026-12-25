import { Component, computed, input } from '@angular/core';
import { Project, STATUS_LABELS } from '../../../core/models/portfolio.models';

@Component({
  selector: 'app-project-card',
  templateUrl: './project-card.html',
  styleUrl: './project-card.css',
})
export class ProjectCard {
  readonly project = input.required<Project>();

  protected readonly statusLabel = computed(() => STATUS_LABELS[this.project().status]);
}
