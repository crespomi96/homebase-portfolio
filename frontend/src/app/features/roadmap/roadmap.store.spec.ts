import { TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { STATIC_MODE } from '../../core/config/static-mode.token';
import { RoadmapBoardResponse } from '../../core/models/roadmap.models';
import { RoadmapApiService } from '../../core/services/roadmap-api.service';
import { RoadmapStore } from './roadmap.store';

function createBoardFixture(): RoadmapBoardResponse {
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
        tags: ['TypeScript'],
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

describe('RoadmapStore', () => {
  beforeEach(() => {
    localStorage.removeItem('homebase-roadmap-studio');
  });

  it('recomputes project progress rollups automatically on optimistic move and delete', () => {
    const moveSubject = new Subject<RoadmapBoardResponse>();
    const apiStub = {
      getBoard: () => of(createBoardFixture()),
      moveItem: () => moveSubject.asObservable(),
      createItem: () => of(createBoardFixture().items[0]),
      updateItem: () => of(createBoardFixture().items[0]),
      deleteItem: () => of(undefined),
    };

    TestBed.configureTestingModule({
      providers: [RoadmapStore, { provide: RoadmapApiService, useValue: apiStub }],
    });

    const store = TestBed.inject(RoadmapStore);
    store.loadBoard();

    const jobProjectBefore = store.projectMap().get('job-application-tracker');
    expect(jobProjectBefore?.progress_percent).toBe(0);
    expect(jobProjectBefore?.shipped_items).toBe(0);
    expect(jobProjectBefore?.in_flight_items).toBe(1);

    // Move rm-02 (building -> shipped): optimistic update should immediately show 50% shipped.
    store.moveItem('rm-02', 'shipped', 1);
    const jobProjectAfterMove = store.projectMap().get('job-application-tracker');
    expect(jobProjectAfterMove?.shipped_items).toBe(1);
    expect(jobProjectAfterMove?.in_flight_items).toBe(0);
    expect(jobProjectAfterMove?.progress_percent).toBe(50);

    // Delete rm-03 (planned): only rm-02 (shipped) remains -> 100% shipped.
    store.deleteItem('rm-03');
    const jobProjectAfterDelete = store.projectMap().get('job-application-tracker');
    expect(jobProjectAfterDelete?.total_items).toBe(1);
    expect(jobProjectAfterDelete?.shipped_items).toBe(1);
    expect(jobProjectAfterDelete?.progress_percent).toBe(100);
  });

  it('rolls back items and computed project progress when moveItem fails', () => {
    const apiStub = {
      getBoard: () => of(createBoardFixture()),
      moveItem: () => throwError(() => new Error('Network error')),
      createItem: () => of(createBoardFixture().items[0]),
      updateItem: () => of(createBoardFixture().items[0]),
      deleteItem: () => of(undefined),
    };

    TestBed.configureTestingModule({
      providers: [RoadmapStore, { provide: RoadmapApiService, useValue: apiStub }],
    });

    const store = TestBed.inject(RoadmapStore);
    store.loadBoard();

    store.moveItem('rm-02', 'shipped', 1);

    // Rollback restored rm-02 to building and project progress back to 0%.
    expect(store.items().find((item) => item.id === 'rm-02')?.stage).toBe('building');
    expect(store.projectMap().get('job-application-tracker')?.progress_percent).toBe(0);
    expect(store.syncing()).toBe(false);
    expect(store.notice()?.tone).toBe('error');
    expect(store.notice()?.message).toContain('restored previous board order');
  });

  it('tracks hasActiveFilters and resets project and search state via clearFilters()', () => {
    const apiStub = {
      getBoard: () => of(createBoardFixture()),
      moveItem: () => of(createBoardFixture()),
      createItem: () => of(createBoardFixture().items[0]),
      updateItem: () => of(createBoardFixture().items[0]),
      deleteItem: () => of(undefined),
    };

    TestBed.configureTestingModule({
      providers: [RoadmapStore, { provide: RoadmapApiService, useValue: apiStub }],
    });

    const store = TestBed.inject(RoadmapStore);
    store.loadBoard();

    expect(store.hasActiveFilters()).toBe(false);
    expect(store.filteredItems().length).toBe(3);

    store.selectProject('gig-tracker');
    expect(store.hasActiveFilters()).toBe(true);
    expect(store.filteredItems().length).toBe(1);

    store.selectProject('all');
    store.setSearchQuery('   ');
    expect(store.hasActiveFilters()).toBe(false);

    store.setSearchQuery('interview');
    expect(store.hasActiveFilters()).toBe(true);
    expect(store.filteredItems().length).toBe(1);

    store.clearFilters();
    expect(store.hasActiveFilters()).toBe(false);
    expect(store.selectedProject()).toBe('all');
    expect(store.searchQuery()).toBe('');
    expect(store.filteredItems().length).toBe(3);
  });

  it('handles create, move, update, and delete purely in-browser in STATIC_MODE', () => {
    let writeCalls = 0;
    const apiStub = {
      getBoard: () => of(createBoardFixture()),
      moveItem: () => {
        writeCalls += 1;
        return of(createBoardFixture());
      },
      createItem: () => {
        writeCalls += 1;
        return of(createBoardFixture().items[0]);
      },
      updateItem: () => {
        writeCalls += 1;
        return of(createBoardFixture().items[0]);
      },
      deleteItem: () => {
        writeCalls += 1;
        return of(undefined);
      },
    };

    TestBed.configureTestingModule({
      providers: [
        RoadmapStore,
        { provide: STATIC_MODE, useValue: true },
        { provide: RoadmapApiService, useValue: apiStub },
      ],
    });

    const store = TestBed.inject(RoadmapStore);
    store.loadBoard();

    expect(store.isDemoMode).toBe(true);
    expect(store.studioMode()).toBe(false);

    store.createItem({
      title: 'Demo milestone',
      summary: 'Created in browser only',
      project_slug: 'gig-tracker',
      stage: 'planned',
      priority: 'medium',
      tags: ['Demo'],
      target_label: 'Next Up',
    });
    expect(store.items().length).toBe(4);
    const created = store.items().find((item) => item.title === 'Demo milestone');
    expect(created).toBeTruthy();

    store.moveItem(created!.id, 'shipped', 0);
    expect(store.items().find((item) => item.id === created!.id)?.stage).toBe('shipped');

    store.updateItem(created!.id, { title: 'Updated demo milestone' });
    expect(store.items().find((item) => item.id === created!.id)?.title).toBe(
      'Updated demo milestone',
    );

    store.deleteItem(created!.id);
    expect(store.items().length).toBe(3);
    expect(writeCalls).toBe(0);
  });
});
