import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Profile, ProjectListResponse } from '../models/portfolio.models';

// Relative /api/v1 paths work with proxy.conf.json in dev and reverse proxies in prod.
// Filtering happens client-side via Signals for instant response.
@Injectable({ providedIn: 'root' })
export class PortfolioApiService {
  private readonly http = inject(HttpClient);
  private readonly apiBase = '/api/v1';

  getProjects(): Observable<ProjectListResponse> {
    return this.http.get<ProjectListResponse>(`${this.apiBase}/projects`);
  }

  getProfile(): Observable<Profile> {
    return this.http.get<Profile>(`${this.apiBase}/profile`);
  }
}
