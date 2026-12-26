import { TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { STATIC_MODE } from '../../core/config/static-mode.token';
import {
  RoadmapBoardResponse,
  RoadmapItem,
  RoadmapItemCreate,
  RoadmapItemUpdate,
} from '../../core/models/roadmap.models';
import { RoadmapApiService } from '../../core/services/roadmap-api.service';
import { RoadmapPage } from './roadmap-page';

function createMockBoard(): RoadmapBoardResponse {
  return {
    stages: ['planned', 'designing', 'building', 'shipped'],
    total: 3,
    shipped_count: 1,
    active_count: 1,
    projects: [
      {
        slug: 'job-application-tracker',
        name: 'Job Application Tracker',
        category: 'Productivity & Career',
        status: 'in_progress',
        total_items: 2,
        shipped_items: 0,
        in_flight_items: 1,
        progress_percent: 0,
      },
      {
        slug: 'gig-tracker',
        name: 'Gig Tracker',
        category: 'Personal Finance & Ops',
        status: 'live',
        total_items: 1,
        shipped_items: 1,
        in_flight_items: 0,
        progress_percent: 100,
      },
    ],
    items: [
      {
        id: 'rm-01',
        title: 'Unified shift & payout ledger',
        summary: 'Log shifts across multiple gig platforms.',
        project_slug: 'gig-tracker',
        stage: 'shipped',
        priority: 'high',
        position: 0,
        tags: ['Firestore', 'TypeScript'],
        target_label: 'v1.0',
        updated_at: '2026-12-10T18:00:00Z',
      },
      {
        id: 'rm-02',
        title: 'Interview follow-up reminders',
        summary: 'Automated prompts after interviews.',
        project_slug: 'job-application-tracker',
        stage: 'building',
        priority: 'high',
        position: 0,
        tags: ['Angular'],
        target_label: 'Active Sprint',
        updated_at: '2026-12-22T16:00:00Z',
      },
      {
        id: 'rm-03',
        title: 'One-click posting capture',
        summary: 'Bookmarklet for fast job intake.',
        project_slug: 'job-application-tracker',
        stage: 'planned',
        priority: 'low',
        position: 0,
        tags: ['Productivity'],
        target_label: 'Backlog',
        updated_at: '2026-12-18T12:00:00Z',
      },
    ],
  };
}

function setInputValue(el: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  el.value = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('RoadmapPage', () => {
  let moveCalls: Array<{ id: string; stage: string; position: number }>;
  let createCalls: RoadmapItemCreate[];
  let updateCalls: Array<{ id: string; payload: RoadmapItemUpdate }>;
  let deleteCalls: string[];

  const originalMatchMedia = window.matchMedia;

  function mockMobileViewport(matches: boolean): void {
    window.matchMedia = ((query: string) => ({
      matches: query.includes('max-width: 768px') ? matches : false,
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
    })) as typeof window.matchMedia;
  }

  beforeEach(() => {
    localStorage.removeItem('homebase-roadmap-studio');
    moveCalls = [];
    createCalls = [];
    updateCalls = [];
    deleteCalls = [];
  });

  afterEach(() => {
    document.body.style.overflow = '';
    if (originalMatchMedia) {
      window.matchMedia = originalMatchMedia;
    } else {
      delete (window as { matchMedia?: typeof window.matchMedia }).matchMedia;
    }
  });

  function createDefaultApiStub(board: RoadmapBoardResponse = createMockBoard()) {
    return {
      getBoard: () => of(board),
      moveItem: (id: string, move: { stage: string; position: number }) => {
        moveCalls.push({ id, ...move });
        return of(board);
      },
      createItem: (payload: RoadmapItemCreate) => {
        createCalls.push(payload);
        const created: RoadmapItem = {
          ...payload,
          id: 'rm-created',
          position: 1,
          updated_at: '2026-12-24T12:00:00Z',
        };
        return of(created);
      },
      updateItem: (id: string, payload: RoadmapItemUpdate) => {
        updateCalls.push({ id, payload });
        const existing = board.items.find((item) => item.id === id) ?? board.items[0];
        return of({ ...existing, ...payload });
      },
      deleteItem: (id: string) => {
        deleteCalls.push(id);
        return of(undefined);
      },
    };
  }

  it('renders the Kanban board in View Only mode and switches cleanly to the grouped list view', async () => {
    await TestBed.configureTestingModule({
      imports: [RoadmapPage],
      providers: [{ provide: RoadmapApiService, useValue: createDefaultApiStub() }],
    }).compileComponents();

    const fixture = TestBed.createComponent(RoadmapPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelectorAll('.kanban-column').length).toBe(4);
    expect(host.querySelectorAll('.roadmap-card').length).toBe(3);
    expect(host.querySelector('.drag-grip')).toBeNull();
    expect(host.querySelector('#studio-mode-toggle-btn')?.textContent).toContain('View Only');

    const ledgerBtn = host.querySelector('#view-ledger-btn') as HTMLButtonElement;
    ledgerBtn.click();
    fixture.detectChanges();

    expect(host.querySelectorAll('.project-ledger-section').length).toBe(2);
    expect(host.textContent).toContain('Gig Tracker');
    expect(host.textContent).toContain('100%');
  });

  it('enables Edit Mode, filters and resets filters, and dispatches stage moves', async () => {
    await TestBed.configureTestingModule({
      imports: [RoadmapPage],
      providers: [{ provide: RoadmapApiService, useValue: createDefaultApiStub() }],
    }).compileComponents();

    const fixture = TestBed.createComponent(RoadmapPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const studioToggle = host.querySelector('#studio-mode-toggle-btn') as HTMLButtonElement;
    studioToggle.click();
    fixture.detectChanges();

    expect(studioToggle.textContent).toContain('Edit Mode');
    expect(host.querySelectorAll('.drag-grip').length).toBe(3);
    expect(host.querySelector('#new-milestone-btn')).not.toBeNull();

    const gigFilter = host.querySelector('#roadmap-filter-gig-tracker-btn') as HTMLButtonElement;
    gigFilter.click();
    fixture.detectChanges();
    expect(host.querySelectorAll('.roadmap-card').length).toBe(1);

    const resetBtn = host.querySelector('#roadmap-reset-filters-btn') as HTMLButtonElement;
    expect(resetBtn).not.toBeNull();
    resetBtn.click();
    fixture.detectChanges();
    expect(host.querySelectorAll('.roadmap-card').length).toBe(3);

    const moveNextBtn = host.querySelector(
      '[aria-label="Move One-click posting capture to next stage"]',
    ) as HTMLButtonElement;
    moveNextBtn.click();
    fixture.detectChanges();

    expect(moveCalls.length).toBe(1);
    expect(moveCalls[0]).toEqual({ id: 'rm-03', stage: 'designing', position: 0 });
  });

  it('regression: binds Ledger stage dropdowns synchronously to each item stage immediately after detectChanges()', async () => {
    await TestBed.configureTestingModule({
      imports: [RoadmapPage],
      providers: [{ provide: RoadmapApiService, useValue: createDefaultApiStub() }],
    }).compileComponents();

    const fixture = TestBed.createComponent(RoadmapPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;

    // Switch to Roadmap/Ledger view and enable Edit Mode, then assert synchronously BEFORE whenStable().
    (host.querySelector('#view-ledger-btn') as HTMLButtonElement).click();
    fixture.detectChanges();

    (host.querySelector('#studio-mode-toggle-btn') as HTMLButtonElement).click();
    fixture.detectChanges();

    const shippedSelect = host.querySelector(
      'select.stage-select[aria-label="Stage for Unified shift & payout ledger"]',
    ) as HTMLSelectElement;
    const buildingSelect = host.querySelector(
      'select.stage-select[aria-label="Stage for Interview follow-up reminders"]',
    ) as HTMLSelectElement;
    const plannedSelect = host.querySelector(
      'select.stage-select[aria-label="Stage for One-click posting capture"]',
    ) as HTMLSelectElement;

    expect(shippedSelect).not.toBeNull();
    expect(buildingSelect).not.toBeNull();
    expect(plannedSelect).not.toBeNull();

    expect(shippedSelect.value).toBe('shipped');
    expect(buildingSelect.value).toBe('building');
    expect(plannedSelect.value).toBe('planned');
  });

  it('dispatches moveItem from Ledger select and reverts select value cleanly on optimistic rollback', async () => {
    const moveSubject = new Subject<RoadmapBoardResponse>();
    const apiStub = {
      ...createDefaultApiStub(),
      moveItem: (id: string, move: { stage: string; position: number }) => {
        moveCalls.push({ id, ...move });
        return moveSubject.asObservable();
      },
    };

    await TestBed.configureTestingModule({
      imports: [RoadmapPage],
      providers: [{ provide: RoadmapApiService, useValue: apiStub }],
    }).compileComponents();

    const fixture = TestBed.createComponent(RoadmapPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    (host.querySelector('#studio-mode-toggle-btn') as HTMLButtonElement).click();
    (host.querySelector('#view-ledger-btn') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const buildingSelect = host.querySelector(
      'select.stage-select[aria-label="Stage for Interview follow-up reminders"]',
    ) as HTMLSelectElement;
    expect(buildingSelect.value).toBe('building');

    // Change stage from building -> shipped
    buildingSelect.value = 'shipped';
    buildingSelect.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();

    expect(moveCalls).toEqual([{ id: 'rm-02', stage: 'shipped', position: 1 }]);

    // Simulate backend error -> optimistic rollback must revert select back to 'building'
    moveSubject.error(new Error('Server unavailable'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const rolledBackSelect = host.querySelector(
      'select.stage-select[aria-label="Stage for Interview follow-up reminders"]',
    ) as HTMLSelectElement;
    expect(rolledBackSelect.value).toBe('building');
    expect(host.querySelector('.flow-notice.is-error')?.textContent).toContain(
      'restored previous board order',
    );
  });

  it('opens Editor Drawer on a shipped card with synchronous stage value, edits, saves, deletes in two steps, and closes', async () => {
    await TestBed.configureTestingModule({
      imports: [RoadmapPage],
      providers: [{ provide: RoadmapApiService, useValue: createDefaultApiStub() }],
    }).compileComponents();

    const fixture = TestBed.createComponent(RoadmapPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    (host.querySelector('#studio-mode-toggle-btn') as HTMLButtonElement).click();
    fixture.detectChanges();

    // Open drawer for shipped card rm-01 and verify #editor-stage-select immediately after detectChanges()
    const editShippedBtn = host.querySelector(
      'button.card-edit-btn[aria-label="Edit Unified shift & payout ledger"]',
    ) as HTMLButtonElement;
    editShippedBtn.click();
    fixture.detectChanges();

    const stageSelect = host.querySelector('#editor-stage-select') as HTMLSelectElement;
    const projectSelect = host.querySelector('#editor-project-select') as HTMLSelectElement;
    expect(stageSelect).not.toBeNull();
    expect(projectSelect).not.toBeNull();
    expect(stageSelect.value).toBe('shipped');
    expect(projectSelect.value).toBe('gig-tracker');

    // Wait for NgForm to register [ngModel] text controls before editing title input
    await fixture.whenStable();
    fixture.detectChanges();

    // Exercise priority buttons
    const priorityButtons = Array.from(
      host.querySelectorAll<HTMLButtonElement>('.priority-segment .priority-option'),
    );
    expect(priorityButtons.length).toBe(3);
    expect(priorityButtons[0].classList.contains('is-active')).toBe(true); // High
    const lowPriorityBtn = priorityButtons.find((btn) => btn.textContent?.trim() === 'Low')!;
    lowPriorityBtn.click();
    fixture.detectChanges();
    expect(lowPriorityBtn.classList.contains('is-active')).toBe(true);

    // Edit title and click #editor-save-btn
    const titleInput = host.querySelector('#editor-title-input') as HTMLInputElement;
    setInputValue(titleInput, 'Unified shift & payout ledger v2');
    fixture.detectChanges();

    (host.querySelector('#editor-save-btn') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(updateCalls.length).toBe(1);
    expect(updateCalls[0].id).toBe('rm-01');
    expect(updateCalls[0].payload.title).toBe('Unified shift & payout ledger v2');
    expect(updateCalls[0].payload.priority).toBe('low');
    expect(updateCalls[0].payload.stage).toBe('shipped');
    expect(host.querySelector('app-roadmap-editor-drawer')).toBeNull();

    // Re-open drawer on rm-02 and test #drawer-close-btn
    const editBuildingBtn = host.querySelector(
      'button.card-edit-btn[aria-label="Edit Interview follow-up reminders"]',
    ) as HTMLButtonElement;
    editBuildingBtn.click();
    fixture.detectChanges();
    expect(host.querySelector('app-roadmap-editor-drawer')).not.toBeNull();

    (host.querySelector('#drawer-close-btn') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(host.querySelector('app-roadmap-editor-drawer')).toBeNull();
    expect(deleteCalls.length).toBe(0);

    // Re-open drawer on rm-02 and test two-step delete (#editor-delete-btn)
    (
      host.querySelector(
        'button.card-edit-btn[aria-label="Edit Interview follow-up reminders"]',
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();

    const deleteBtn = host.querySelector('#editor-delete-btn') as HTMLButtonElement;
    expect(deleteBtn.textContent?.trim()).toBe('Delete');
    deleteBtn.click();
    fixture.detectChanges();

    expect(deleteBtn.textContent?.trim()).toBe('Confirm Delete');
    expect(deleteCalls.length).toBe(0);

    deleteBtn.click();
    fixture.detectChanges();

    expect(deleteCalls).toEqual(['rm-02']);
    expect(host.querySelector('app-roadmap-editor-drawer')).toBeNull();
  });

  it('exercises board quick-add, stepper disabled states, search/clear, empty reset, notice dismiss, and retry recovery', async () => {
    let boardAttempts = 0;
    const baseBoard = createMockBoard();
    const apiStub = {
      ...createDefaultApiStub(baseBoard),
      getBoard: () => {
        boardAttempts += 1;
        return boardAttempts === 1 ? throwError(() => new Error('Offline')) : of(baseBoard);
      },
    };

    await TestBed.configureTestingModule({
      imports: [RoadmapPage],
      providers: [{ provide: RoadmapApiService, useValue: apiStub }],
    }).compileComponents();

    const fixture = TestBed.createComponent(RoadmapPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;

    // Error state + #roadmap-retry-btn recovery
    const retryBtn = host.querySelector('#roadmap-retry-btn') as HTMLButtonElement;
    expect(retryBtn).not.toBeNull();
    retryBtn.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(host.querySelector('#roadmap-retry-btn')).toBeNull();
    expect(host.querySelectorAll('.roadmap-card').length).toBe(3);

    // Enable Edit Mode + notice dismiss
    (host.querySelector('#studio-mode-toggle-btn') as HTMLButtonElement).click();
    fixture.detectChanges();
    const noticeDismiss = host.querySelector('.notice-dismiss') as HTMLButtonElement;
    expect(noticeDismiss).not.toBeNull();
    noticeDismiss.click();
    fixture.detectChanges();
    expect(host.querySelector('.flow-notice')).toBeNull();

    // Stepper disabled states on planned (prev disabled) and shipped (next disabled)
    const plannedPrev = host.querySelector(
      'button[aria-label="Move One-click posting capture to previous stage"]',
    ) as HTMLButtonElement;
    const plannedNext = host.querySelector(
      'button[aria-label="Move One-click posting capture to next stage"]',
    ) as HTMLButtonElement;
    const shippedPrev = host.querySelector(
      'button[aria-label="Move Unified shift & payout ledger to previous stage"]',
    ) as HTMLButtonElement;
    const shippedNext = host.querySelector(
      'button[aria-label="Move Unified shift & payout ledger to next stage"]',
    ) as HTMLButtonElement;

    expect(plannedPrev.disabled).toBe(true);
    expect(plannedNext.disabled).toBe(false);
    expect(shippedPrev.disabled).toBe(false);
    expect(shippedNext.disabled).toBe(true);

    // Stepper click on shipped prev moves rm-01 back to building
    shippedPrev.click();
    fixture.detectChanges();
    expect(moveCalls[0]).toEqual({ id: 'rm-01', stage: 'building', position: 1 });

    // #open-quick-add-planned -> type title -> submit Add -> createItem
    (host.querySelector('#open-quick-add-planned') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const quickInput = host.querySelector('#quick-add-input-planned') as HTMLInputElement;
    setInputValue(quickInput, 'Add OAuth sync');
    fixture.detectChanges();

    const quickSaveBtn = host.querySelector('.quick-save-btn') as HTMLButtonElement;
    expect(quickSaveBtn.disabled).toBe(false);
    quickSaveBtn.click();
    fixture.detectChanges();

    expect(createCalls.length).toBe(1);
    expect(createCalls[0].title).toBe('Add OAuth sync');
    expect(createCalls[0].stage).toBe('planned');

    // Search input + .search-clear
    const searchInput = host.querySelector('#roadmap-search-input') as HTMLInputElement;
    setInputValue(searchInput, 'Interview');
    fixture.detectChanges();
    expect(host.querySelectorAll('.roadmap-card').length).toBe(1);

    const searchClear = host.querySelector('.search-clear') as HTMLButtonElement;
    expect(searchClear).not.toBeNull();
    searchClear.click();
    fixture.detectChanges();
    expect(host.querySelectorAll('.roadmap-card').length).toBe(4);

    // Non-matching search -> #roadmap-empty-reset-btn
    setInputValue(searchInput, 'nonexistent-milestone-xyz');
    fixture.detectChanges();
    const emptyResetBtn = host.querySelector('#roadmap-empty-reset-btn') as HTMLButtonElement;
    expect(emptyResetBtn).not.toBeNull();
    emptyResetBtn.click();
    fixture.detectChanges();
    expect(host.querySelectorAll('.roadmap-card').length).toBe(4);
  });

  it('supports Static/Demo Mode (STATIC_MODE = true) with Reset Demo and zero API write calls', async () => {
    let writeCalls = 0;
    const apiStub = {
      getBoard: () => of(createMockBoard()),
      moveItem: () => {
        writeCalls += 1;
        return of(createMockBoard());
      },
      createItem: () => {
        writeCalls += 1;
        return of(createMockBoard().items[0]);
      },
      updateItem: () => {
        writeCalls += 1;
        return of(createMockBoard().items[0]);
      },
      deleteItem: () => {
        writeCalls += 1;
        return of(undefined);
      },
    };

    await TestBed.configureTestingModule({
      imports: [RoadmapPage],
      providers: [
        { provide: STATIC_MODE, useValue: true },
        { provide: RoadmapApiService, useValue: apiStub },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(RoadmapPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const studioToggle = host.querySelector('#studio-mode-toggle-btn') as HTMLButtonElement;
    expect(studioToggle.textContent).toContain('Try Drag & Drop');
    expect(host.querySelector('#reset-demo-btn')).toBeNull();

    studioToggle.click();
    fixture.detectChanges();
    expect(studioToggle.textContent).toContain('Demo Edit');
    expect(host.querySelector('#reset-demo-btn')).not.toBeNull();

    // Quick add in demo mode
    (host.querySelector('#open-quick-add-planned') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    setInputValue(
      host.querySelector('#quick-add-input-planned') as HTMLInputElement,
      'Demo browser milestone',
    );
    fixture.detectChanges();
    (host.querySelector('.quick-save-btn') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(host.querySelectorAll('.roadmap-card').length).toBe(4);

    // Stage move via stepper in demo mode
    (
      host.querySelector(
        'button[aria-label="Move Demo browser milestone to next stage"]',
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(host.querySelector('.flow-notice')?.textContent).toContain('Designing (demo)');

    // Delete via drawer in demo mode
    (
      host.querySelector(
        'button.card-edit-btn[aria-label="Edit Demo browser milestone"]',
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    const deleteBtn = host.querySelector('#editor-delete-btn') as HTMLButtonElement;
    deleteBtn.click();
    fixture.detectChanges();
    deleteBtn.click();
    fixture.detectChanges();
    expect(host.querySelectorAll('.roadmap-card').length).toBe(3);

    // Move an existing card, then click #reset-demo-btn to restore initial board
    (
      host.querySelector(
        'button[aria-label="Move One-click posting capture to next stage"]',
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    const designingCol = host.querySelector('[data-drop-stage="designing"]') as HTMLElement;
    expect(designingCol.textContent).toContain('One-click posting capture');

    (host.querySelector('#reset-demo-btn') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const plannedCol = host.querySelector('[data-drop-stage="planned"]') as HTMLElement;
    expect(plannedCol.textContent).toContain('One-click posting capture');
    expect(host.querySelector('.flow-notice')?.textContent).toContain(
      'Demo board reset to published milestones.',
    );
    expect(writeCalls).toBe(0);
  });

  it('uses mobile Edit/Done labels, renders zoom and expand controls, and gates drag grips by zoom/expand state', async () => {
    mockMobileViewport(true);

    await TestBed.configureTestingModule({
      imports: [RoadmapPage],
      providers: [
        { provide: STATIC_MODE, useValue: true },
        { provide: RoadmapApiService, useValue: createDefaultApiStub() },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(RoadmapPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const studioToggle = host.querySelector('#studio-mode-toggle-btn') as HTMLButtonElement;
    expect(studioToggle.textContent?.trim()).toBe('Edit');
    expect(host.querySelector('.roadmap-lead')?.textContent).toContain('tap Edit');

    expect(host.querySelector('#board-zoom-focus-btn')).not.toBeNull();
    expect(host.querySelector('#board-zoom-compact-btn')).not.toBeNull();
    expect(host.querySelector('#board-zoom-fit-btn')).not.toBeNull();
    expect(host.querySelector('#board-expand-btn')).not.toBeNull();
    expect(host.querySelectorAll('.stage-jump-pill').length).toBe(4);

    // Enter Edit mode on mobile in default 100% Focus view: drag grips stay hidden.
    studioToggle.click();
    fixture.detectChanges();
    expect(studioToggle.textContent?.trim()).toBe('Done');
    expect(host.querySelectorAll('.drag-grip').length).toBe(0);

    // 60% Compact view reveals drag grips and scales board.
    const compactBtn = host.querySelector('#board-zoom-compact-btn') as HTMLButtonElement;
    compactBtn.click();
    fixture.detectChanges();
    expect(compactBtn.getAttribute('aria-pressed')).toBe('true');
    expect(host.querySelectorAll('.drag-grip').length).toBe(3);
    expect(host.querySelector('.kanban-board')?.classList.contains('is-scaled')).toBe(true);
    expect(host.querySelectorAll('.stage-jump-pill').length).toBe(0);

    // Return to 100% Focus view: drag grips hide again.
    (host.querySelector('#board-zoom-focus-btn') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(host.querySelectorAll('.drag-grip').length).toBe(0);

    // Fit view applies .is-scaled with a scale(<1) transform and shows drag grips.
    (host.querySelector('#board-zoom-fit-btn') as HTMLButtonElement).click();
    fixture.detectChanges();
    const boardEl = host.querySelector('.kanban-board') as HTMLElement;
    expect(boardEl.classList.contains('is-scaled')).toBe(true);
    const scaleMatch = boardEl.style.transform.match(/scale\(([^)]+)\)/);
    expect(scaleMatch).not.toBeNull();
    expect(Number(scaleMatch?.[1])).toBeLessThan(1);
    expect(host.querySelectorAll('.drag-grip').length).toBe(3);

    // Return to 100% Focus view and open fullscreen Expand mode: drag grips show inside expanded shell.
    (host.querySelector('#board-zoom-focus-btn') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(host.querySelectorAll('.drag-grip').length).toBe(0);

    const expandBtn = host.querySelector('#board-expand-btn') as HTMLButtonElement;
    expandBtn.click();
    fixture.detectChanges();
    const shellEl = host.querySelector('.board-shell') as HTMLElement;
    expect(shellEl.classList.contains('is-expanded')).toBe(true);
    expect(expandBtn.textContent?.trim()).toBe('Close');
    expect(document.body.style.overflow).toBe('hidden');
    expect(host.querySelectorAll('.drag-grip').length).toBe(3);

    // Toggle Edit/Done inside fullscreen.
    const expandEditBtn = host.querySelector('#board-expand-edit-btn') as HTMLButtonElement;
    expect(expandEditBtn.textContent?.trim()).toBe('Done');
    expandEditBtn.click();
    fixture.detectChanges();
    expect(expandEditBtn.textContent?.trim()).toBe('Edit');
    expect(studioToggle.textContent?.trim()).toBe('Edit');
    expect(host.querySelectorAll('.drag-grip').length).toBe(0);

    expandEditBtn.click();
    fixture.detectChanges();
    expect(expandEditBtn.textContent?.trim()).toBe('Done');
    expect(host.querySelectorAll('.drag-grip').length).toBe(3);

    // Close fullscreen via Escape and verify body overflow is restored.
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(shellEl.classList.contains('is-expanded')).toBe(false);
    expect(expandBtn.textContent?.trim()).toBe('Expand');
    expect(document.body.style.overflow).toBe('');
  });
});
