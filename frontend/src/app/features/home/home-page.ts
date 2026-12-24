import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { Profile, Project, ProjectStatus, STATUS_LABELS } from '../../core/models/portfolio.models';
import { PortfolioApiService } from '../../core/services/portfolio-api.service';
import { ProjectCard } from '../../shared/components/project-card/project-card';

type StatusFilter = 'all' | ProjectStatus;

@Component({
  selector: 'app-home-page',
  imports: [RouterLink, ProjectCard],
  templateUrl: './home-page.html',
  styleUrl: './home-page.css',
})
export class HomePage implements OnInit {
  private readonly api = inject(PortfolioApiService);

  protected readonly profile = signal<Profile | null>(null);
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
    this.loadPortfolioData();
  }

  protected loadPortfolioData(): void {
    this.loading.set(true);
    this.errorMessage.set(null);

    forkJoin({
      profile: this.api.getProfile(),
      projects: this.api.getProjects(),
    }).subscribe({
      next: ({ profile, projects }) => {
        this.profile.set(profile);
        this.projects.set(projects.items);
        this.availableStatuses.set(projects.available_statuses);
        this.loading.set(false);
      },
      error: () => {
        this.errorMessage.set(
          "Couldn't load portfolio data right now. Please try again in a moment.",
        );
        this.loading.set(false);
      },
    });
  }

  protected selectStatus(status: StatusFilter): void {
    this.selectedStatus.set(status);
  }

  protected formatIndex(index: number): string {
    return String(index + 1).padStart(2, '0');
  }
}
