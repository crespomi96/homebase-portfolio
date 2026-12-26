import {
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RoadmapItem, RoadmapItemCreate, RoadmapStage } from '../../core/models/roadmap.models';
import { BoardMoveEvent, RoadmapBoard } from './components/roadmap-board/roadmap-board';
import {
  DrawerSaveEvent,
  RoadmapEditorDrawer,
} from './components/roadmap-editor-drawer/roadmap-editor-drawer';
import { LedgerStageChangeEvent, RoadmapLedger } from './components/roadmap-ledger/roadmap-ledger';
import { RoadmapStore } from './roadmap.store';

@Component({
  selector: 'app-roadmap-page',
  imports: [FormsModule, RoadmapBoard, RoadmapLedger, RoadmapEditorDrawer],
  providers: [RoadmapStore],
  templateUrl: './roadmap-page.html',
  styleUrl: './roadmap-page.css',
  host: {
    '(window:keydown)': 'handleKeydown($event)',
  },
})
export class RoadmapPage implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');
  protected readonly store = inject(RoadmapStore);

  protected readonly isMobileViewport = signal(false);
  protected readonly studioToggleLabel = computed(() => {
    if (this.isMobileViewport()) {
      return this.store.studioMode() ? 'Done' : 'Edit';
    }
    if (this.store.isDemoMode) {
      return this.store.studioMode() ? 'Demo Edit' : 'Try Drag & Drop';
    }
    return this.store.studioMode() ? 'Edit Mode' : 'View Only';
  });

  protected readonly drawerOpen = signal(false);
  protected readonly editingItem = signal<RoadmapItem | null>(null);
  protected readonly drawerDefaultProject = signal<string | null>(null);
  protected readonly drawerDefaultStage = signal<RoadmapStage>('planned');

  constructor() {
    this.initViewportWatcher();
  }

  ngOnInit(): void {
    this.store.loadBoard();
  }

  private initViewportWatcher(): void {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const query = window.matchMedia('(max-width: 768px)');
    this.isMobileViewport.set(query.matches);
    const onChange = (event: MediaQueryListEvent) => {
      this.isMobileViewport.set(event.matches);
    };
    query.addEventListener?.('change', onChange);
    this.destroyRef.onDestroy(() => {
      query.removeEventListener?.('change', onChange);
    });
  }

  protected handleKeydown(event: KeyboardEvent): void {
    if (event.metaKey || event.ctrlKey || event.altKey) {
      return;
    }

    const target = event.target as HTMLElement | null;
    const isTyping =
      target?.tagName === 'INPUT' ||
      target?.tagName === 'TEXTAREA' ||
      target?.tagName === 'SELECT' ||
      target?.isContentEditable;

    if (event.key === 'Escape' && this.drawerOpen()) {
      this.closeDrawer();
      return;
    }

    if (isTyping || this.drawerOpen()) {
      return;
    }

    if (event.key === '1') {
      this.store.setViewMode('board');
    } else if (event.key === '2') {
      this.store.setViewMode('ledger');
    } else if (event.key === '/') {
      event.preventDefault();
      this.searchInput()?.nativeElement.focus();
    } else if ((event.key === 'n' || event.key === 'N') && this.store.studioMode()) {
      event.preventDefault();
      this.openCreateDrawer();
    }
  }

  protected openCreateDrawer(projectSlug?: string, stage: RoadmapStage = 'planned'): void {
    const activeProject =
      projectSlug ?? (this.store.selectedProject() !== 'all' ? this.store.selectedProject() : null);
    this.editingItem.set(null);
    this.drawerDefaultProject.set(activeProject);
    this.drawerDefaultStage.set(stage);
    this.drawerOpen.set(true);
  }

  protected openEditDrawer(item: RoadmapItem): void {
    if (!this.store.studioMode()) {
      return;
    }
    this.editingItem.set(item);
    this.drawerDefaultProject.set(item.project_slug);
    this.drawerDefaultStage.set(item.stage);
    this.drawerOpen.set(true);
  }

  protected closeDrawer(): void {
    this.drawerOpen.set(false);
    this.editingItem.set(null);
  }

  protected onBoardMove(event: BoardMoveEvent): void {
    this.store.moveItem(event.itemId, event.stage, event.position);
  }

  protected onQuickCreate(payload: RoadmapItemCreate): void {
    this.store.createItem(payload);
  }

  protected onLedgerStageChange(event: LedgerStageChangeEvent): void {
    const destCount = this.store.items().filter((item) => item.stage === event.nextStage).length;
    this.store.moveItem(event.item.id, event.nextStage, destCount);
  }

  protected onDrawerSave(event: DrawerSaveEvent): void {
    if (event.mode === 'create') {
      this.store.createItem(event.payload, () => this.closeDrawer());
    } else {
      this.store.updateItem(event.itemId, event.payload, () => this.closeDrawer());
    }
  }

  protected onDrawerDelete(itemId: string): void {
    this.store.deleteItem(itemId, () => this.closeDrawer());
  }
}
