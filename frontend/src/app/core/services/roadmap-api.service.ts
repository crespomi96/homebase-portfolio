import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  RoadmapBoardResponse,
  RoadmapItem,
  RoadmapItemCreate,
  RoadmapItemMove,
  RoadmapItemUpdate,
} from '../models/roadmap.models';

// Relative /api/v1/roadmap paths work with proxy.conf.json in dev and reverse proxies in prod.
// Filtering happens client-side via Signals for instant response.
@Injectable({ providedIn: 'root' })
export class RoadmapApiService {
  private readonly http = inject(HttpClient);
  private readonly apiBase = '/api/v1/roadmap';

  getBoard(): Observable<RoadmapBoardResponse> {
    return this.http.get<RoadmapBoardResponse>(this.apiBase);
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
