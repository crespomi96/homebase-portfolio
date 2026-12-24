import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  RoadmapBoardResponse,
  RoadmapItem,
  RoadmapItemCreate,
  RoadmapItemMove,
  RoadmapItemUpdate,
} from '../models/roadmap.models';

/**
 * Typed HTTP client for the FastAPI /api/v1/roadmap endpoints.
 */
@Injectable({ providedIn: 'root' })
export class RoadmapApiService {
  private readonly http = inject(HttpClient);
  private readonly apiBase = '/api/v1/roadmap';

  getBoard(filters?: {
    project_slug?: string | null;
    search?: string | null;
  }): Observable<RoadmapBoardResponse> {
    let params = new HttpParams();
    if (filters?.project_slug && filters.project_slug !== 'all') {
      params = params.set('project_slug', filters.project_slug);
    }
    if (filters?.search?.trim()) {
      params = params.set('search', filters.search.trim());
    }
    return this.http.get<RoadmapBoardResponse>(this.apiBase, { params });
  }

  createItem(payload: RoadmapItemCreate): Observable<RoadmapItem> {
    return this.http.post<RoadmapItem>(`${this.apiBase}/items`, payload);
  }

  updateItem(itemId: string, payload: RoadmapItemUpdate): Observable<RoadmapItem> {
    return this.http.patch<RoadmapItem>(
      `${this.apiBase}/items/${encodeURIComponent(itemId)}`,
      payload,
    );
  }

  moveItem(itemId: string, payload: RoadmapItemMove): Observable<RoadmapBoardResponse> {
    return this.http.patch<RoadmapBoardResponse>(
      `${this.apiBase}/items/${encodeURIComponent(itemId)}/move`,
      payload,
    );
  }

  deleteItem(itemId: string): Observable<void> {
    return this.http.delete<void>(`${this.apiBase}/items/${encodeURIComponent(itemId)}`);
  }
}
