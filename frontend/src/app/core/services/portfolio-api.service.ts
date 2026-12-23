import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Profile, Project, ProjectListResponse, ProjectStatus } from '../models/portfolio.models';

/**
 * Typed HTTP client encapsulating all calls to the Python FastAPI backend.
 * Uses relative /api/v1 paths so local dev (proxy.conf.json) and cloud
 * reverse proxies (Cloud Run / Firebase Hosting) work identically.
 */
@Injectable({ providedIn: 'root' })
export class PortfolioApiService {
  private readonly http = inject(HttpClient);
  private readonly apiBase = '/api/v1';

  getProjects(filters?: {
    status?: ProjectStatus | null;
    search?: string | null;
  }): Observable<ProjectListResponse> {
    let params = new HttpParams();
    if (filters?.status) {
      params = params.set('status', filters.status);
    }
    if (filters?.search?.trim()) {
      params = params.set('search', filters.search.trim());
    }
    return this.http.get<ProjectListResponse>(`${this.apiBase}/projects`, { params });
  }

  getProjectBySlug(slug: string): Observable<Project> {
    return this.http.get<Project>(`${this.apiBase}/projects/${encodeURIComponent(slug)}`);
  }

  getProfile(): Observable<Profile> {
    return this.http.get<Profile>(`${this.apiBase}/profile`);
  }
}
