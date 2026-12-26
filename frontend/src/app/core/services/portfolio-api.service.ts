import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, shareReplay } from 'rxjs';
import { STATIC_MODE } from '../config/static-mode.token';
import { Profile, ProjectListResponse } from '../models/portfolio.models';

// Uses live FastAPI (/api/v1) in local dev and pre-exported JSON (/api-static) on static hosting.
// Cached with shareReplay so navigating between Home, Projects, and About shows zero skeleton flash.
@Injectable({ providedIn: 'root' })
export class PortfolioApiService {
  private readonly http = inject(HttpClient);
  private readonly staticMode = inject(STATIC_MODE);

  private projectsCache$: Observable<ProjectListResponse> | null = null;
  private profileCache$: Observable<Profile> | null = null;

  getProjects(): Observable<ProjectListResponse> {
    if (!this.projectsCache$) {
      const url = this.staticMode ? '/api-static/projects.json' : '/api/v1/projects';
      this.projectsCache$ = this.http
        .get<ProjectListResponse>(url)
        .pipe(shareReplay({ bufferSize: 1, refCount: false }));
    }
    return this.projectsCache$;
  }

  getProfile(): Observable<Profile> {
    if (!this.profileCache$) {
      const url = this.staticMode ? '/api-static/profile.json' : '/api/v1/profile';
      this.profileCache$ = this.http
        .get<Profile>(url)
        .pipe(shareReplay({ bufferSize: 1, refCount: false }));
    }
    return this.profileCache$;
  }

  clearCache(): void {
    this.projectsCache$ = null;
    this.profileCache$ = null;
  }
}
