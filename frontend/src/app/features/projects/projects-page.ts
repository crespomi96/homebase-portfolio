import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Project, ProjectStatus, STATUS_LABELS } from '../../core/models/portfolio.models';
import { PortfolioApiService } from '../../core/services/portfolio-api.service';
import { ProjectCard } from '../../shared/components/project-card/project-card';

type StatusFilter = 'all' | ProjectStatus;

@Component({
  selector: 'app-projects-page',
  imports: [RouterLink, ProjectCard],
  templateUrl: './projects-page.html',
  styleUrl: './projects-page.css',
})
export class ProjectsPage implements OnInit {
  private readonly api = inject(PortfolioApiService);

  protected readonly projects = signal<Project[]>([]);
  protected readonly availableStatuses = signal<ProjectStatus[]>([]);
  protected readonly selectedStatus = signal<StatusFilter>('all');
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly statusLabels = STATUS_LABELS;

  protected readonly filteredProjects = computed(() => {
    const filter = this.selectedStatus();
    const list = this.projects();
    return filter === 'all' ? list : list.filter((project) => project.status === filter);
  });

  protected readonly projectCountLabel = computed(() => {
    const count = this.filteredProjects().length;
    return `${count} ${count === 1 ? 'project' : 'projects'}`;
  });

  ngOnInit(): void {
    this.loadProjects();
  }

  protected loadProjects(): void {
    this.loading.set(true);
    this.errorMessage.set(null);

    this.api.getProjects().subscribe({
      next: (response) => {
        this.projects.set(response.items);
        this.availableStatuses.set(response.available_statuses);
        this.loading.set(false);
      },
      error: () => {
        this.errorMessage.set(
          "Couldn't load the project catalog right now. Please try again in a moment.",
        );
        this.loading.set(false);
      },
    });
  }

  protected selectStatus(status: StatusFilter): void {
    this.selectedStatus.set(status);
  }
}
