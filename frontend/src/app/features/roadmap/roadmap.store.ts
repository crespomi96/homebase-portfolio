import { Injectable, computed, inject, signal } from '@angular/core';
import {
  ROADMAP_STAGES,
  ROADMAP_STAGE_META,
  RoadmapItem,
  RoadmapItemCreate,
  RoadmapItemUpdate,
  RoadmapProjectSummary,
  RoadmapStage,
  RoadmapViewMode,
} from '../../core/models/roadmap.models';
import { RoadmapApiService } from '../../core/services/roadmap-api.service';

export interface RoadmapProjectGroup {
  project: RoadmapProjectSummary;
  items: RoadmapItem[];
}

export interface RoadmapNotice {
  message: string;
  tone: 'info' | 'error';
}

const STUDIO_STORAGE_KEY = 'homebase-roadmap-studio';

/**
 * Reactive Angular Signal store powering both the Kanban Board and Editorial
 * Roadmap Ledger views from a single hydrated source of truth with optimistic
 * drag-and-drop updates and automatic rollback on API failure.
 */
@Injectable()
export class RoadmapStore {
  private readonly api = inject(RoadmapApiService);
  private noticeTimer: ReturnType<typeof setTimeout> | null = null;

  readonly items = signal<RoadmapItem[]>([]);
  readonly projects = signal<RoadmapProjectSummary[]>([]);
  readonly loading = signal(true);
  readonly syncing = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly notice = signal<RoadmapNotice | null>(null);

  readonly viewMode = signal<RoadmapViewMode>('board');
  readonly studioMode = signal<boolean>(this.readStoredStudioPreference());
  readonly selectedProject = signal<string>('all');
  readonly searchQuery = signal<string>('');

  readonly projectMap = computed(() => {
    const map = new Map<string, RoadmapProjectSummary>();
    for (const project of this.projects()) {
      map.set(project.slug, project);
    }
    return map;
  });

  readonly filteredItems = computed(() => {
    const projectSlug = this.selectedProject();
    const query = this.searchQuery().trim().toLowerCase();
    const names = this.projectMap();

    return this.items().filter((item) => {
      if (projectSlug !== 'all' && item.project_slug !== projectSlug) {
        return false;
      }
      if (!query) {
        return true;
      }
      const projectName = names.get(item.project_slug)?.name.toLowerCase() ?? '';
      return (
        item.title.toLowerCase().includes(query) ||
        item.summary.toLowerCase().includes(query) ||
        item.target_label.toLowerCase().includes(query) ||
        projectName.includes(query) ||
        item.tags.some((tag) => tag.toLowerCase().includes(query))
      );
    });
  });

  readonly columnsByStage = computed(() => {
    const grouped: Record<RoadmapStage, RoadmapItem[]> = {
      planned: [],
      designing: [],
      building: [],
      shipped: [],
    };
    for (const item of this.filteredItems()) {
      grouped[item.stage].push(item);
    }
    for (const stage of ROADMAP_STAGES) {
      grouped[stage].sort((a, b) => a.position - b.position);
    }
    return grouped;
  });

  readonly projectGroups = computed<RoadmapProjectGroup[]>(() => {
    const selected = this.selectedProject();
    const filtered = this.filteredItems();
    const allProjects = this.projects();

    const visibleProjects =
      selected === 'all' ? allProjects : allProjects.filter((project) => project.slug === selected);

    return visibleProjects
      .map((project) => {
        const projectItems = filtered
          .filter((item) => item.project_slug === project.slug)
          .sort((a, b) => {
            const stageDiff = ROADMAP_STAGES.indexOf(a.stage) - ROADMAP_STAGES.indexOf(b.stage);
            return stageDiff !== 0 ? stageDiff : a.position - b.position;
          });
        return { project, items: projectItems };
      })
      .filter((group) => group.items.length > 0 || !this.searchQuery().trim());
  });

  readonly stats = computed(() => {
    const list = this.filteredItems();
    const total = list.length;
    const shipped = list.filter((item) => item.stage === 'shipped').length;
    const inFlight = list.filter(
      (item) => item.stage === 'designing' || item.stage === 'building',
    ).length;
    const planned = list.filter((item) => item.stage === 'planned').length;
    const completionPercent = total > 0 ? Math.round((shipped / total) * 100) : 0;

    return { total, shipped, inFlight, planned, completionPercent };
  });

  loadBoard(): void {
    this.loading.set(true);
    this.errorMessage.set(null);

    this.api.getBoard().subscribe({
      next: (board) => {
        this.items.set(board.items);
        this.projects.set(board.projects);
        this.loading.set(false);
      },
      error: () => {
        this.errorMessage.set(
          'Unable to reach the FastAPI roadmap endpoint. Make sure uvicorn is running on port 8000 and retry.',
        );
        this.loading.set(false);
      },
    });
  }

  setViewMode(mode: RoadmapViewMode): void {
    this.viewMode.set(mode);
  }

  toggleStudioMode(): void {
    const next = !this.studioMode();
    this.studioMode.set(next);
    try {
      localStorage.setItem(STUDIO_STORAGE_KEY, next ? '1' : '0');
    } catch {
      // Ignore storage errors in restricted environments.
    }
    this.showNotice(
      next
        ? 'Studio Edit enabled — drag cards, reorder milestones, or add items.'
        : 'Preview Mode enabled — clean build-in-public roadmap view.',
      'info',
    );
  }

  selectProject(slug: string): void {
    this.selectedProject.set(slug);
  }

  setSearchQuery(query: string): void {
    this.searchQuery.set(query);
  }

  clearFilters(): void {
    this.selectedProject.set('all');
    this.searchQuery.set('');
  }

  moveItem(itemId: string, targetStage: RoadmapStage, targetPosition: number): void {
    const previousItems = this.items();
    const previousProjects = this.projects();
    const moving = previousItems.find((item) => item.id === itemId);
    if (!moving) {
      return;
    }

    const updatedItems = this.applyLocalMove(previousItems, itemId, targetStage, targetPosition);
    if (this.areOrdersIdentical(previousItems, updatedItems)) {
      return;
    }

    this.items.set(updatedItems);
    this.projects.set(this.recomputeProjectSummaries(previousProjects, updatedItems));
    this.syncing.set(true);

    const stageChanged = moving.stage !== targetStage;

    this.api.moveItem(itemId, { stage: targetStage, position: targetPosition }).subscribe({
      next: (board) => {
        this.items.set(board.items);
        this.projects.set(board.projects);
        this.syncing.set(false);
        if (stageChanged) {
          this.showNotice(
            `Moved "${moving.title}" to ${ROADMAP_STAGE_META[targetStage].label}.`,
            'info',
          );
        }
      },
      error: () => {
        this.items.set(previousItems);
        this.projects.set(previousProjects);
        this.syncing.set(false);
        this.showNotice('Could not save that move — restored previous board order.', 'error');
      },
    });
  }

  createItem(payload: RoadmapItemCreate, onDone?: () => void): void {
    this.syncing.set(true);
    this.api.createItem(payload).subscribe({
      next: (created) => {
        const nextItems = [...this.items(), created];
        this.items.set(nextItems);
        this.projects.set(this.recomputeProjectSummaries(this.projects(), nextItems));
        this.syncing.set(false);
        this.showNotice(
          `Added "${created.title}" to ${ROADMAP_STAGE_META[created.stage].label}.`,
          'info',
        );
        onDone?.();
      },
      error: () => {
        this.syncing.set(false);
        this.showNotice(
          'Unable to create milestone. Check that the API server is running.',
          'error',
        );
      },
    });
  }

  updateItem(itemId: string, payload: RoadmapItemUpdate, onDone?: () => void): void {
    const previousItems = this.items();
    const previousProjects = this.projects();
    this.syncing.set(true);

    this.api.updateItem(itemId, payload).subscribe({
      next: (updated) => {
        const nextItems = this.normalizeLocalPositions(
          previousItems.map((item) => (item.id === itemId ? updated : item)),
        );
        this.items.set(nextItems);
        this.projects.set(this.recomputeProjectSummaries(previousProjects, nextItems));
        this.syncing.set(false);
        this.showNotice(`Saved changes to "${updated.title}".`, 'info');
        onDone?.();
      },
      error: () => {
        this.items.set(previousItems);
        this.projects.set(previousProjects);
        this.syncing.set(false);
        this.showNotice('Unable to save milestone edits.', 'error');
      },
    });
  }

  deleteItem(itemId: string, onDone?: () => void): void {
    const previousItems = this.items();
    const previousProjects = this.projects();
    const target = previousItems.find((item) => item.id === itemId);
    if (!target) {
      return;
    }

    const remaining = this.normalizeLocalPositions(
      previousItems.filter((item) => item.id !== itemId),
    );
    this.items.set(remaining);
    this.projects.set(this.recomputeProjectSummaries(previousProjects, remaining));
    this.syncing.set(true);

    this.api.deleteItem(itemId).subscribe({
      next: () => {
        this.syncing.set(false);
        this.showNotice(`Removed "${target.title}".`, 'info');
        onDone?.();
      },
      error: () => {
        this.items.set(previousItems);
        this.projects.set(previousProjects);
        this.syncing.set(false);
        this.showNotice('Unable to delete milestone — restored item.', 'error');
      },
    });
  }

  dismissNotice(): void {
    this.notice.set(null);
    if (this.noticeTimer) {
      clearTimeout(this.noticeTimer);
      this.noticeTimer = null;
    }
  }

  private showNotice(message: string, tone: 'info' | 'error'): void {
    this.notice.set({ message, tone });
    if (this.noticeTimer) {
      clearTimeout(this.noticeTimer);
    }
    this.noticeTimer = setTimeout(() => {
      this.notice.set(null);
      this.noticeTimer = null;
    }, 3600);
  }

  private applyLocalMove(
    sourceItems: RoadmapItem[],
    itemId: string,
    targetStage: RoadmapStage,
    targetPosition: number,
  ): RoadmapItem[] {
    const target = sourceItems.find((item) => item.id === itemId);
    if (!target) {
      return sourceItems;
    }

    const buckets: Record<RoadmapStage, RoadmapItem[]> = {
      planned: [],
      designing: [],
      building: [],
      shipped: [],
    };

    for (const stage of ROADMAP_STAGES) {
      buckets[stage] = sourceItems
        .filter((item) => item.stage === stage && item.id !== itemId)
        .sort((a, b) => a.position - b.position);
    }

    const dest = buckets[targetStage];
    const clampedIndex = Math.max(0, Math.min(targetPosition, dest.length));
    dest.splice(clampedIndex, 0, {
      ...target,
      stage: targetStage,
      position: clampedIndex,
      updated_at: new Date().toISOString(),
    });

    const flattened: RoadmapItem[] = [];
    for (const stage of ROADMAP_STAGES) {
      buckets[stage].forEach((item, index) => {
        flattened.push({ ...item, position: index });
      });
    }
    return flattened;
  }

  private normalizeLocalPositions(items: RoadmapItem[]): RoadmapItem[] {
    const normalized: RoadmapItem[] = [];
    for (const stage of ROADMAP_STAGES) {
      const stageItems = items
        .filter((item) => item.stage === stage)
        .sort((a, b) => a.position - b.position);
      stageItems.forEach((item, index) => {
        normalized.push({ ...item, position: index });
      });
    }
    return normalized;
  }

  private recomputeProjectSummaries(
    projects: RoadmapProjectSummary[],
    items: RoadmapItem[],
  ): RoadmapProjectSummary[] {
    return projects.map((project) => {
      const projectItems = items.filter((item) => item.project_slug === project.slug);
      const total = projectItems.length;
      const shipped = projectItems.filter((item) => item.stage === 'shipped').length;
      const inFlight = projectItems.filter(
        (item) => item.stage === 'designing' || item.stage === 'building',
      ).length;
      return {
        ...project,
        total_items: total,
        shipped_items: shipped,
        in_flight_items: inFlight,
        progress_percent: total > 0 ? Math.round((shipped / total) * 100) : 0,
      };
    });
  }

  private areOrdersIdentical(a: RoadmapItem[], b: RoadmapItem[]): boolean {
    if (a.length !== b.length) {
      return false;
    }
    const mapA = new Map(a.map((item) => [item.id, `${item.stage}:${item.position}`]));
    return b.every((item) => mapA.get(item.id) === `${item.stage}:${item.position}`);
  }

  private readStoredStudioPreference(): boolean {
    try {
      return localStorage.getItem(STUDIO_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  }
}
