import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { STATIC_MODE } from '../config/static-mode.token';
import { Profile, ProjectListResponse } from '../models/portfolio.models';

// Uses live FastAPI (/api/v1) in local dev and pre-exported JSON (/api-static) on static hosting.
@Injectable({ providedIn: 'root' })
export class PortfolioApiService {
  private readonly http = inject(HttpClient);
  private readonly staticMode = inject(STATIC_MODE);

  getProjects(): Observable<ProjectListResponse> {
    const url = this.staticMode ? '/api-static/projects.json' : '/api/v1/projects';
    return this.http.get<ProjectListResponse>(url);
  }

  getProfile(): Observable<Profile> {
    const url = this.staticMode ? '/api-static/profile.json' : '/api/v1/profile';
    return this.http.get<Profile>(url);
  }
}
