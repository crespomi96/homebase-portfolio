import {
  Component,
  ElementRef,
  OnDestroy,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  ROADMAP_PRIORITY_LABELS,
  ROADMAP_STAGES,
  ROADMAP_STAGE_META,
  RoadmapItem,
  RoadmapItemCreate,
  RoadmapProjectSummary,
  RoadmapStage,
} from '../../../../core/models/roadmap.models';

export interface BoardMoveEvent {
  itemId: string;
  stage: RoadmapStage;
  position: number;
}

interface ActiveDragState {
  item: RoadmapItem;
  pointerId: number;
  startX: number;
  startY: number;
  offsetX: number;
  offsetY: number;
  currentX: number;
  currentY: number;
  width: number;
  height: number;
  started: boolean;
  sourceStage: RoadmapStage;
}

interface DropTargetState {
  stage: RoadmapStage;
  index: number;
}

const DRAG_THRESHOLD_PX = 6;
const SPRING_CURVE = 'cubic-bezier(0.22, 1.24, 0.36, 1)';

@Component({
  selector: 'app-roadmap-board',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './roadmap-board.html',
  styleUrl: './roadmap-board.css',
})
export class RoadmapBoard implements OnDestroy {
  private readonly boardRoot = viewChild<ElementRef<HTMLElement>>('boardRoot');

  readonly columns = input.required<Record<RoadmapStage, RoadmapItem[]>>();
  readonly allItems = input.required<RoadmapItem[]>();
  readonly projects = input.required<RoadmapProjectSummary[]>();
  readonly projectMap = input.required<Map<string, RoadmapProjectSummary>>();
  readonly studioMode = input<boolean>(false);

  readonly itemMoved = output<BoardMoveEvent>();
  readonly itemSelected = output<RoadmapItem>();
  readonly quickCreated = output<RoadmapItemCreate>();

  protected readonly stages = ROADMAP_STAGES;
  protected readonly stageMeta = ROADMAP_STAGE_META;
  protected readonly priorityLabels = ROADMAP_PRIORITY_LABELS;

  protected readonly activeDrag = signal<ActiveDragState | null>(null);
  protected readonly dropTarget = signal<DropTargetState | null>(null);
  protected readonly settlingItemId = signal<string | null>(null);

  // Per-column inline quick-add state
  protected readonly quickAddStage = signal<RoadmapStage | null>(null);
  protected readonly quickAddTitle = signal('');
  protected readonly quickAddProjectSlug = signal('');

  private readonly boundPointerMove = (event: PointerEvent) => this.handlePointerMove(event);
  private readonly boundPointerUp = (event: PointerEvent) => this.handlePointerUp(event);
  private readonly boundPointerCancel = () => this.cancelDrag();
  private settleTimer: ReturnType<typeof setTimeout> | null = null;

  ngOnDestroy(): void {
    this.detachGlobalListeners();
    if (this.settleTimer) {
      clearTimeout(this.settleTimer);
    }
  }

  protected getStageItems(stage: RoadmapStage): RoadmapItem[] {
    return this.columns()[stage] ?? [];
  }

  protected getVisibleItemsForRender(stage: RoadmapStage): RoadmapItem[] {
    const drag = this.activeDrag();
    const items = this.getStageItems(stage);
    if (!drag?.started) {
      return items;
    }
    return items.filter((item) => item.id !== drag.item.id);
  }

  protected projectNameFor(slug: string): string {
    return this.projectMap().get(slug)?.name ?? slug;
  }

  protected isDropSlotAt(stage: RoadmapStage, index: number): boolean {
    const drag = this.activeDrag();
    const target = this.dropTarget();
    return Boolean(drag?.started && target && target.stage === stage && target.index === index);
  }

  protected isColumnHighlighted(stage: RoadmapStage): boolean {
    const drag = this.activeDrag();
    const target = this.dropTarget();
    return Boolean(drag?.started && target?.stage === stage);
  }

  protected canMovePrev(stage: RoadmapStage): boolean {
    return ROADMAP_STAGES.indexOf(stage) > 0;
  }

  protected canMoveNext(stage: RoadmapStage): boolean {
    return ROADMAP_STAGES.indexOf(stage) < ROADMAP_STAGES.length - 1;
  }

  protected stepStage(item: RoadmapItem, direction: -1 | 1, event: MouseEvent): void {
    event.stopPropagation();
    const currentIndex = ROADMAP_STAGES.indexOf(item.stage);
    const nextStage = ROADMAP_STAGES[currentIndex + direction];
    if (!nextStage) {
      return;
    }
    const destCount = this.allItems().filter((entry) => entry.stage === nextStage).length;
    this.animateFlipAround(() => {
      this.itemMoved.emit({
        itemId: item.id,
        stage: nextStage,
        position: destCount,
      });
    });
  }

  protected openEdit(item: RoadmapItem, event?: MouseEvent): void {
    event?.stopPropagation();
    if (this.activeDrag()?.started) {
      return;
    }
    this.itemSelected.emit(item);
  }

  protected onCardPointerDown(
    event: PointerEvent,
    item: RoadmapItem,
    fromGrip: boolean,
  ): void {
    if (!this.studioMode()) {
      return;
    }
    if (event.button !== 0 && event.pointerType === 'mouse') {
      return;
    }

    const targetEl = event.target as HTMLElement | null;
    if (!fromGrip && targetEl?.closest('button, a, input, select, textarea')) {
      return;
    }

    // On touchscreens, only initiate immediate drag from the dedicated touch-action:none grip
    // so vertical page scrolling over card bodies stays natural and effortless.
    if (event.pointerType === 'touch' && !fromGrip) {
      return;
    }

    const cardEl = (event.currentTarget as HTMLElement).closest(
      '[data-card-id]',
    ) as HTMLElement | null;
    if (!cardEl) {
      return;
    }

    const rect = cardEl.getBoundingClientRect();
    const stageItems = this.getStageItems(item.stage);
    const initialIndex = Math.max(
      0,
      stageItems.findIndex((entry) => entry.id === item.id),
    );

    if (fromGrip) {
      event.preventDefault();
      event.stopPropagation();
    }

    this.activeDrag.set({
      item,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top,
      currentX: rect.left,
      currentY: rect.top,
      width: rect.width,
      height: rect.height,
      started: fromGrip,
      sourceStage: item.stage,
    });

    if (fromGrip) {
      this.dropTarget.set({ stage: item.stage, index: initialIndex });
    }

    this.attachGlobalListeners();
  }

  protected openQuickAdd(stage: RoadmapStage): void {
    this.quickAddStage.set(stage);
    this.quickAddTitle.set('');
    const defaultSlug = this.projects()[0]?.slug ?? 'homebase-portfolio';
    this.quickAddProjectSlug.set(defaultSlug);
  }

  protected cancelQuickAdd(): void {
    this.quickAddStage.set(null);
    this.quickAddTitle.set('');
  }

  protected submitQuickAdd(stage: RoadmapStage): void {
    const title = this.quickAddTitle().trim();
    if (!title) {
      return;
    }
    const projectSlug =
      this.quickAddProjectSlug() || this.projects()[0]?.slug || 'homebase-portfolio';

    this.quickCreated.emit({
      title,
      summary: '',
      project_slug: projectSlug,
      stage,
      priority: 'medium',
      tags: [],
      target_label: stage === 'shipped' ? 'Shipped' : 'Next Up',
    });

    this.quickAddTitle.set('');
    this.quickAddStage.set(null);
  }

  private handlePointerMove(event: PointerEvent): void {
    const drag = this.activeDrag();
    if (!drag || event.pointerId !== drag.pointerId) {
      return;
    }

    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    const hasStarted = drag.started || Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX;

    if (!hasStarted) {
      return;
    }

    event.preventDefault();

    const nextX = event.clientX - drag.offsetX;
    const nextY = event.clientY - drag.offsetY;

    if (!drag.started) {
      const stageItems = this.getStageItems(drag.sourceStage);
      const initialIndex = Math.max(
        0,
        stageItems.findIndex((entry) => entry.id === drag.item.id),
      );
      this.dropTarget.set({ stage: drag.sourceStage, index: initialIndex });
    }

    this.activeDrag.set({
      ...drag,
      started: true,
      currentX: nextX,
      currentY: nextY,
    });

    this.updateDropTarget(event.clientX, event.clientY);
    this.maybeAutoScroll(event.clientX, event.clientY);
  }

  private handlePointerUp(event: PointerEvent): void {
    const drag = this.activeDrag();
    if (!drag || event.pointerId !== drag.pointerId) {
      return;
    }

    this.detachGlobalListeners();

    if (!drag.started) {
      this.activeDrag.set(null);
      this.dropTarget.set(null);
      return;
    }

    const target = this.dropTarget();
    const releaseX = drag.currentX;
    const releaseY = drag.currentY;
    const draggedId = drag.item.id;

    const beforeRects = this.captureCardRects();
    this.activeDrag.set(null);
    this.dropTarget.set(null);

    if (target) {
      const serverPosition = this.resolveUnfilteredPosition(
        draggedId,
        target.stage,
        target.index,
      );

      this.itemMoved.emit({
        itemId: draggedId,
        stage: target.stage,
        position: serverPosition,
      });

      this.playSpringSettle(beforeRects, draggedId, releaseX, releaseY);
    }
  }

  private cancelDrag(): void {
    this.detachGlobalListeners();
    this.activeDrag.set(null);
    this.dropTarget.set(null);
  }

  private updateDropTarget(clientX: number, clientY: number): void {
    const root = this.boardRoot()?.nativeElement;
    if (!root) {
      return;
    }

    const columnEls = Array.from(root.querySelectorAll<HTMLElement>('[data-drop-stage]'));
    if (columnEls.length === 0) {
      return;
    }

    let matchedColumn = columnEls.find((col) => {
      const rect = col.getBoundingClientRect();
      return clientX >= rect.left && clientX <= rect.right;
    });

    if (!matchedColumn) {
      // Snap to nearest horizontal column when sweeping fast across edges.
      let bestDistance = Number.POSITIVE_INFINITY;
      for (const col of columnEls) {
        const rect = col.getBoundingClientRect();
        const center = rect.left + rect.width / 2;
        const dist = Math.abs(clientX - center);
        if (dist < bestDistance) {
          bestDistance = dist;
          matchedColumn = col;
        }
      }
    }

    if (!matchedColumn) {
      return;
    }

    const stage = matchedColumn.dataset['dropStage'] as RoadmapStage;
    const siblingCards = Array.from(
      matchedColumn.querySelectorAll<HTMLElement>('[data-card-id]'),
    );

    let nextIndex = siblingCards.length;
    for (let i = 0; i < siblingCards.length; i++) {
      const rect = siblingCards[i].getBoundingClientRect();
      const midpoint = rect.top + rect.height / 2;
      if (clientY < midpoint) {
        nextIndex = i;
        break;
      }
    }

    const prev = this.dropTarget();
    if (!prev || prev.stage !== stage || prev.index !== nextIndex) {
      const beforeRects = this.captureCardRects();
      this.dropTarget.set({ stage, index: nextIndex });
      this.playFlipFromSnapshot(beforeRects);
    }
  }

  /**
   * Translates a visible drop index (which may be filtered by project/search)
   * into the exact 0-based position within the full unfiltered stage bucket.
   */
  private resolveUnfilteredPosition(
    draggedId: string,
    stage: RoadmapStage,
    visibleIndex: number,
  ): number {
    const visibleWithoutDragged = this.getStageItems(stage).filter((item) => item.id !== draggedId);
    const fullWithoutDragged = this.allItems()
      .filter((item) => item.stage === stage && item.id !== draggedId)
      .sort((a, b) => a.position - b.position);

    if (visibleWithoutDragged.length === fullWithoutDragged.length) {
      return Math.max(0, Math.min(visibleIndex, fullWithoutDragged.length));
    }

    if (visibleIndex >= visibleWithoutDragged.length) {
      return fullWithoutDragged.length;
    }

    const anchorItem = visibleWithoutDragged[visibleIndex];
    const fullIndex = fullWithoutDragged.findIndex((item) => item.id === anchorItem.id);
    return fullIndex >= 0 ? fullIndex : fullWithoutDragged.length;
  }

  private captureCardRects(): Map<string, DOMRect> {
    const rects = new Map<string, DOMRect>();
    const root = this.boardRoot()?.nativeElement;
    if (!root) {
      return rects;
    }
    const cards = root.querySelectorAll<HTMLElement>('[data-card-id]');
    cards.forEach((card) => {
      const id = card.dataset['cardId'];
      if (id) {
        rects.set(id, card.getBoundingClientRect());
      }
    });
    return rects;
  }

  private animateFlipAround(mutate: () => void): void {
    const beforeRects = this.captureCardRects();
    mutate();
    this.playFlipFromSnapshot(beforeRects);
  }

  private playFlipFromSnapshot(beforeRects: Map<string, DOMRect>): void {
    if (this.prefersReducedMotion()) {
      return;
    }
    requestAnimationFrame(() => {
      const root = this.boardRoot()?.nativeElement;
      if (!root) {
        return;
      }
      const cards = root.querySelectorAll<HTMLElement>('[data-card-id]');
      cards.forEach((card) => {
        const id = card.dataset['cardId'];
        if (!id) {
          return;
        }
        const prevRect = beforeRects.get(id);
        if (!prevRect) {
          return;
        }
        const nextRect = card.getBoundingClientRect();
        const deltaX = prevRect.left - nextRect.left;
        const deltaY = prevRect.top - nextRect.top;
        if (Math.abs(deltaX) < 1 && Math.abs(deltaY) < 1) {
          return;
        }

        card.style.transition = 'none';
        card.style.transform = `translate3d(${deltaX}px, ${deltaY}px, 0)`;
        card.getBoundingClientRect(); // Force reflow before animating back.
        card.style.transition = `transform 320ms ${SPRING_CURVE}`;
        card.style.transform = 'translate3d(0, 0, 0)';

        const clearStyles = () => {
          card.style.transition = '';
          card.style.transform = '';
          card.removeEventListener('transitionend', clearStyles);
        };
        card.addEventListener('transitionend', clearStyles);
      });
    });
  }

  private playSpringSettle(
    beforeRects: Map<string, DOMRect>,
    droppedId: string,
    releaseX: number,
    releaseY: number,
  ): void {
    if (this.prefersReducedMotion()) {
      return;
    }

    this.settlingItemId.set(droppedId);
    if (this.settleTimer) {
      clearTimeout(this.settleTimer);
    }
    this.settleTimer = setTimeout(() => {
      this.settlingItemId.set(null);
    }, 420);

    requestAnimationFrame(() => {
      const root = this.boardRoot()?.nativeElement;
      if (!root) {
        return;
      }

      const cards = root.querySelectorAll<HTMLElement>('[data-card-id]');
      cards.forEach((card) => {
        const id = card.dataset['cardId'];
        if (!id) {
          return;
        }
        const nextRect = card.getBoundingClientRect();

        let deltaX = 0;
        let deltaY = 0;

        if (id === droppedId) {
          deltaX = releaseX - nextRect.left;
          deltaY = releaseY - nextRect.top;
        } else {
          const prevRect = beforeRects.get(id);
          if (!prevRect) {
            return;
          }
          deltaX = prevRect.left - nextRect.left;
          deltaY = prevRect.top - nextRect.top;
        }

        if (Math.abs(deltaX) < 1 && Math.abs(deltaY) < 1) {
          return;
        }

        const scaleStart = id === droppedId ? ' scale(1.02)' : '';
        card.style.transition = 'none';
        card.style.transform = `translate3d(${deltaX}px, ${deltaY}px, 0)${scaleStart}`;
        card.getBoundingClientRect();
        card.style.transition = `transform 380ms ${SPRING_CURVE}`;
        card.style.transform = 'translate3d(0, 0, 0) scale(1)';

        const cleanup = () => {
          card.style.transition = '';
          card.style.transform = '';
          card.removeEventListener('transitionend', cleanup);
        };
        card.addEventListener('transitionend', cleanup);
      });
    });
  }

  private maybeAutoScroll(clientX: number, clientY: number): void {
    const edgeMargin = 64;
    const scrollStep = 12;

    if (clientY < edgeMargin) {
      window.scrollBy({ top: -scrollStep });
    } else if (clientY > window.innerHeight - edgeMargin) {
      window.scrollBy({ top: scrollStep });
    }

    const root = this.boardRoot()?.nativeElement;
    if (root && root.scrollWidth > root.clientWidth) {
      const rect = root.getBoundingClientRect();
      if (clientX < rect.left + edgeMargin) {
        root.scrollLeft -= scrollStep;
      } else if (clientX > rect.right - edgeMargin) {
        root.scrollLeft += scrollStep;
      }
    }
  }

  private attachGlobalListeners(): void {
    window.addEventListener('pointermove', this.boundPointerMove, { passive: false });
    window.addEventListener('pointerup', this.boundPointerUp);
    window.addEventListener('pointercancel', this.boundPointerCancel);
  }

  private detachGlobalListeners(): void {
    window.removeEventListener('pointermove', this.boundPointerMove);
    window.removeEventListener('pointerup', this.boundPointerUp);
    window.removeEventListener('pointercancel', this.boundPointerCancel);
  }

  private prefersReducedMotion(): boolean {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }
}
