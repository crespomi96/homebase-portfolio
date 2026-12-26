import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { STATIC_MODE } from '../../core/config/static-mode.token';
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
 * Signal store shared by the Kanban Board and grouped list view.
 * Holds the hydrated roadmap items and supports optimistic drag/delete updates
 * that roll back cleanly if the backend request fails (or run purely in-browser
 * when STATIC_MODE is enabled on static Firebase Hosting builds).
 */
@Injectable()
export class RoadmapStore {
  private readonly api = inject(RoadmapApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly projectCatalog = signal<RoadmapProjectSummary[]>([]);
  private noticeTimer: ReturnType<typeof setTimeout> | null = null;

  readonly isDemoMode = inject(STATIC_MODE);
  readonly items = signal<RoadmapItem[]>([]);
  readonly loading = signal(true);
  readonly syncing = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly notice = signal<RoadmapNotice | null>(null);

  readonly viewMode = signal<RoadmapViewMode>('board');
  readonly studioMode = signal<boolean>(this.readStoredStudioPreference());
  readonly selectedProject = signal<string>('all');
  readonly searchQuery = signal<string>('');

  // Derived from projectCatalog + items so any optimistic update or rollback on
  // items() automatically recalculates per-project counts and progress without
  // keeping a second mutable signal in sync.
  readonly projects = computed<RoadmapProjectSummary[]>(() => {
    const allItems = this.items();
    return this.projectCatalog().map((project) => {
      const projectItems = allItems.filter((item) => item.project_slug === project.slug);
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
  });

  readonly projectMap = computed(() => {
    const map = new Map<string, RoadmapProjectSummary>();
    for (const project of this.projects()) {
      map.set(project.slug, project);
    }
    return map;
  });

  readonly hasActiveFilters = computed(
    () => this.selectedProject() !== 'all' || this.searchQuery().trim().length > 0,
  );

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

  readonly columnsByStage = computed(() => this.groupByStage(this.filteredItems()));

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
    const completionPercent = total > 0 ? Math.round((shipped / total) * 100) : 0;

    return { total, shipped, inFlight, completionPercent };
  });

  constructor() {
    this.destroyRef.onDestroy(() => this.dismissNotice());
  }

  loadBoard(): void {
    this.loading.set(true);
    this.errorMessage.set(null);

    this.api.getBoard().subscribe({
      next: (board) => {
        this.projectCatalog.set(board.projects);
        this.items.set(board.items);
        this.loading.set(false);
      },
      error: () => {
        this.errorMessage.set("Couldn't load the roadmap right now. Please try again in a moment.");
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
    if (this.isDemoMode) {
      this.showNotice(
        next
          ? 'Demo Mode: drag cards, add, or edit milestones. Changes stay in your browser and reset on reload.'
          : 'View Only enabled: read-only roadmap view.',
        'info',
      );
      return;
    }
    try {
      localStorage.setItem(STUDIO_STORAGE_KEY, next ? '1' : '0');
    } catch {
      // Ignore storage errors in restricted environments.
    }
    this.showNotice(
      next
        ? 'Edit Mode enabled: drag cards, reorder milestones, or add items.'
        : 'View Only enabled: read-only roadmap view.',
      'info',
    );
  }

  resetDemo(): void {
    if (!this.isDemoMode) {
      return;
    }
    this.loadBoard();
    this.showNotice('Demo board reset to published milestones.', 'info');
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

  /**
   * Optimistically reorders the card in local state so drops feel instant, then
   * persists to the API. If the request fails, we restore the pre-move snapshot
   * (and computed project rollups automatically snap back with it).
   */
  moveItem(itemId: string, targetStage: RoadmapStage, targetPosition: number): void {
    const previousItems = this.items();
    const moving = previousItems.find((item) => item.id === itemId);
    if (!moving) {
      return;
    }

    const updatedItems = this.applyLocalMove(previousItems, itemId, targetStage, targetPosition);
    if (this.areOrdersIdentical(previousItems, updatedItems)) {
      return;
    }

    this.items.set(updatedItems);
    const stageChanged = moving.stage !== targetStage;

    if (this.isDemoMode) {
      if (stageChanged) {
        this.showNotice(
          `Moved "${moving.title}" to ${ROADMAP_STAGE_META[targetStage].label} (demo).`,
          'info',
        );
      }
      return;
    }

    this.syncing.set(true);

    this.api.moveItem(itemId, { stage: targetStage, position: targetPosition }).subscribe({
      next: (board) => {
        this.projectCatalog.set(board.projects);
        this.items.set(board.items);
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
        this.syncing.set(false);
        this.showNotice('Could not save that move; restored previous board order.', 'error');
      },
    });
  }

  createItem(payload: RoadmapItemCreate, onDone?: () => void): void {
    if (this.isDemoMode) {
      const existing = this.items();
      const stageCount = existing.filter((item) => item.stage === payload.stage).length;
      const demoItem: RoadmapItem = {
        ...payload,
        id: `demo-${Date.now().toString(36)}`,
        position: stageCount,
        updated_at: new Date().toISOString(),
      };
      this.items.set(this.normalizeLocalPositions([...existing, demoItem]));
      this.showNotice(
        `Added "${demoItem.title}" to ${ROADMAP_STAGE_META[demoItem.stage].label} (demo).`,
        'info',
      );
      onDone?.();
      return;
    }

    this.syncing.set(true);
    this.api.createItem(payload).subscribe({
      next: (created) => {
        this.items.set([...this.items(), created]);
        this.syncing.set(false);
        this.showNotice(
          `Added "${created.title}" to ${ROADMAP_STAGE_META[created.stage].label}.`,
          'info',
        );
        onDone?.();
      },
      error: () => {
        this.syncing.set(false);
        this.showNotice("Couldn't save the new milestone. Please try again.", 'error');
      },
    });
  }

  updateItem(itemId: string, payload: RoadmapItemUpdate, onDone?: () => void): void {
    const previousItems = this.items();

    if (this.isDemoMode) {
      const target = previousItems.find((item) => item.id === itemId);
      if (!target) {
        return;
      }
      const nextStage = payload.stage ?? target.stage;
      const nextPosition =
        nextStage !== target.stage
          ? previousItems.filter((item) => item.stage === nextStage && item.id !== itemId).length
          : target.position;
      const updated: RoadmapItem = {
        ...target,
        ...payload,
        stage: nextStage,
        position: nextPosition,
        updated_at: new Date().toISOString(),
      };
      this.items.set(
        this.normalizeLocalPositions(
          previousItems.map((item) => (item.id === itemId ? updated : item)),
        ),
      );
      this.showNotice(`Saved changes to "${updated.title}" (demo).`, 'info');
      onDone?.();
      return;
    }

    this.syncing.set(true);

    this.api.updateItem(itemId, payload).subscribe({
      next: (updated) => {
        const nextItems = this.normalizeLocalPositions(
          previousItems.map((item) => (item.id === itemId ? updated : item)),
        );
        this.items.set(nextItems);
        this.syncing.set(false);
        this.showNotice(`Saved changes to "${updated.title}".`, 'info');
        onDone?.();
      },
      error: () => {
        this.items.set(previousItems);
        this.syncing.set(false);
        this.showNotice("Couldn't save milestone edits.", 'error');
      },
    });
  }

  /**
   * Optimistically removes the item and re-indexes remaining positions, restoring
   * the snapshot if the DELETE request fails.
   */
  deleteItem(itemId: string, onDone?: () => void): void {
    const previousItems = this.items();
    const target = previousItems.find((item) => item.id === itemId);
    if (!target) {
      return;
    }

    const remaining = this.normalizeLocalPositions(
      previousItems.filter((item) => item.id !== itemId),
    );
    this.items.set(remaining);

    if (this.isDemoMode) {
      this.showNotice(`Removed "${target.title}" (demo).`, 'info');
      onDone?.();
      return;
    }

    this.syncing.set(true);

    this.api.deleteItem(itemId).subscribe({
      next: () => {
        this.syncing.set(false);
        this.showNotice(`Removed "${target.title}".`, 'info');
        onDone?.();
      },
      error: () => {
        this.items.set(previousItems);
        this.syncing.set(false);
        this.showNotice('Could not delete milestone; restored item.', 'error');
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

  private groupByStage(
    items: RoadmapItem[],
    excludeId?: string,
  ): Record<RoadmapStage, RoadmapItem[]> {
    const grouped: Record<RoadmapStage, RoadmapItem[]> = {
      planned: [],
      designing: [],
      building: [],
      shipped: [],
    };
    for (const item of items) {
      if (item.id !== excludeId) {
        grouped[item.stage].push(item);
      }
    }
    for (const stage of ROADMAP_STAGES) {
      grouped[stage].sort((a, b) => a.position - b.position);
    }
    return grouped;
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

    const buckets = this.groupByStage(sourceItems, itemId);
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
    const buckets = this.groupByStage(items);
    const normalized: RoadmapItem[] = [];
    for (const stage of ROADMAP_STAGES) {
      buckets[stage].forEach((item, index) => {
        normalized.push({ ...item, position: index });
      });
    }
    return normalized;
  }

  private areOrdersIdentical(a: RoadmapItem[], b: RoadmapItem[]): boolean {
    if (a.length !== b.length) {
      return false;
    }
    const mapA = new Map(a.map((item) => [item.id, `${item.stage}:${item.position}`]));
    return b.every((item) => mapA.get(item.id) === `${item.stage}:${item.position}`);
  }

  private readStoredStudioPreference(): boolean {
    if (this.isDemoMode) {
      return false;
    }
    try {
      return localStorage.getItem(STUDIO_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  }
}
