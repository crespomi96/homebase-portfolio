import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { STATIC_MODE } from '../config/static-mode.token';
import {
  RoadmapBoardResponse,
  RoadmapItem,
  RoadmapItemCreate,
  RoadmapItemMove,
  RoadmapItemUpdate,
} from '../models/roadmap.models';

// Uses live FastAPI (/api/v1/roadmap) in local dev and a pre-exported snapshot on static hosting.
@Injectable({ providedIn: 'root' })
export class RoadmapApiService {
  private readonly http = inject(HttpClient);
  private readonly staticMode = inject(STATIC_MODE);
  private readonly apiBase = '/api/v1/roadmap';

  getBoard(): Observable<RoadmapBoardResponse> {
    const url = this.staticMode ? '/api-static/roadmap.json' : this.apiBase;
    return this.http.get<RoadmapBoardResponse>(url);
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
