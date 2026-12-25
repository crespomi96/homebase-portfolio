import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { RoadmapBoardResponse } from '../../core/models/roadmap.models';
import { RoadmapApiService } from '../../core/services/roadmap-api.service';
import { RoadmapPage } from './roadmap-page';

const MOCK_BOARD: RoadmapBoardResponse = {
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

describe('RoadmapPage', () => {
  let moveCalls: Array<{ id: string; stage: string; position: number }>;

  beforeEach(async () => {
    localStorage.removeItem('homebase-roadmap-studio');
    moveCalls = [];

    const apiStub = {
      getBoard: () => of(MOCK_BOARD),
      moveItem: (id: string, move: { stage: string; position: number }) => {
        moveCalls.push({ id, ...move });
        return of(MOCK_BOARD);
      },
      createItem: () => of(MOCK_BOARD.items[0]),
      updateItem: () => of(MOCK_BOARD.items[0]),
      deleteItem: () => of(undefined),
    };

    await TestBed.configureTestingModule({
      imports: [RoadmapPage],
      providers: [{ provide: RoadmapApiService, useValue: apiStub }],
    }).compileComponents();
  });

  it('renders the Kanban board in View Only mode and switches cleanly to the grouped list view', async () => {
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
});
