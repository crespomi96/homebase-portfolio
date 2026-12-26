import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { Profile, Project } from '../../core/models/portfolio.models';
import { PortfolioApiService } from '../../core/services/portfolio-api.service';
import { ProjectCard } from '../../shared/components/project-card/project-card';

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
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);

  protected readonly featuredProjects = computed(() => {
    const list = this.projects();
    const featured = list.filter((project) => project.featured);
    return featured.length > 0 ? featured : list;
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

  protected formatIndex(index: number): string {
    return String(index + 1).padStart(2, '0');
  }
}
