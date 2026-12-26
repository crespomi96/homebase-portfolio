import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { PRIMARY_OWNER_EMAIL } from '../../core/config/firebase.config';
import { UserProfile } from '../../core/models/auth.models';
import {
  AREA_LABELS,
  CATEGORY_LABELS,
  HOMEBASE_ROLES,
  HomebaseRole,
  NewIntakeDraft,
  PRIORITY_LABELS,
  ROLE_LABELS,
  SUBMISSION_STATUS_LABELS,
  Submission,
  TICKET_LIMITS,
  TICKET_PRIORITIES,
  TICKET_STATUS_LABELS,
  TICKET_STATUSES,
  Ticket,
  TicketPriority,
  TicketStatus,
} from '../../core/models/ticket.models';
import { AuthService } from '../../core/services/auth.service';
import { TicketService } from '../../core/services/ticket.service';
import { TicketDetailDrawer } from './components/ticket-detail-drawer/ticket-detail-drawer';
import { TicketIntakeDrawer } from './components/ticket-intake-drawer/ticket-intake-drawer';

type DeskTab = 'queue' | 'submissions' | 'users';

@Component({
  selector: 'app-tickets-page',
  imports: [TicketIntakeDrawer, TicketDetailDrawer],
  templateUrl: './tickets-page.html',
  styleUrl: './tickets-page.css',
})
export class TicketsPage implements OnInit {
  protected readonly auth = inject(AuthService);
  protected readonly ticketService = inject(TicketService);

  protected readonly roles = HOMEBASE_ROLES;
  protected readonly statuses = TICKET_STATUSES;
  protected readonly priorities = TICKET_PRIORITIES;
  protected readonly roleLabels = ROLE_LABELS;
  protected readonly statusLabels = TICKET_STATUS_LABELS;
  protected readonly subStatusLabels = SUBMISSION_STATUS_LABELS;
  protected readonly priorityLabels = PRIORITY_LABELS;
  protected readonly categoryLabels = CATEGORY_LABELS;
  protected readonly areaLabels = AREA_LABELS;
  protected readonly limits = TICKET_LIMITS;

  protected readonly activeTab = signal<DeskTab>('queue');
  protected readonly roleFilter = signal<HomebaseRole | 'all'>('all');
  protected readonly statusFilter = signal<TicketStatus | 'all'>('all');
  protected readonly priorityFilter = signal<TicketPriority | 'all'>('all');
  protected readonly searchQuery = signal('');

  protected readonly intakeOpen = signal(false);
  protected readonly selectedTicketId = signal<string | null>(null);
  protected readonly notice = signal<{ text: string; isError: boolean } | null>(null);
  protected readonly intakeError = signal<string | null>(null);
  protected readonly reviewerNotes = signal<Record<string, string>>({});

  protected readonly canWriteLive = computed(() => this.ticketService.dataSource() === 'firestore');

  protected readonly selectedTicket = computed<Ticket | null>(() => {
    const id = this.selectedTicketId();
    if (!id) {
      return null;
    }
    return this.ticketService.tickets().find((ticket) => ticket.id === id) ?? null;
  });

  protected readonly filteredTickets = computed(() => {
    const role = this.roleFilter();
    const status = this.statusFilter();
    const priority = this.priorityFilter();
    const query = this.searchQuery().trim().toLowerCase();

    return this.ticketService.tickets().filter((ticket) => {
      if (role !== 'all' && ticket.assigned_role !== role) {
        return false;
      }
      if (status !== 'all' && ticket.status !== status) {
        return false;
      }
      if (priority !== 'all' && ticket.priority !== priority) {
        return false;
      }
      if (query) {
        const haystack =
          `${ticket.id} ${ticket.title} ${ticket.description} ${ticket.assigned_role}`.toLowerCase();
        if (!haystack.includes(query)) {
          return false;
        }
      }
      return true;
    });
  });

  protected readonly openCount = computed(
    () =>
      this.ticketService
        .tickets()
        .filter((t) => t.status !== 'resolved' && t.status !== 'waiting_on_owner').length,
  );

  protected readonly waitingCount = computed(
    () => this.ticketService.tickets().filter((t) => t.status === 'waiting_on_owner').length,
  );

  protected readonly resolvedCount = computed(
    () => this.ticketService.tickets().filter((t) => t.status === 'resolved').length,
  );

  protected readonly pendingSubmissionsCount = computed(
    () => this.ticketService.submissions().filter((s) => s.status === 'pending').length,
  );

  ngOnInit(): void {
    void this.ticketService.connect();
  }

  protected setTab(tab: DeskTab): void {
    if (tab === 'users' && !this.auth.isAdmin()) {
      return;
    }
    this.activeTab.set(tab);
  }

  protected onRoleFilterChange(event: Event): void {
    this.roleFilter.set((event.target as HTMLSelectElement).value as HomebaseRole | 'all');
  }

  protected onStatusFilterChange(event: Event): void {
    this.statusFilter.set((event.target as HTMLSelectElement).value as TicketStatus | 'all');
  }

  protected onPriorityFilterChange(event: Event): void {
    this.priorityFilter.set((event.target as HTMLSelectElement).value as TicketPriority | 'all');
  }

  protected onSearchInput(event: Event): void {
    this.searchQuery.set((event.target as HTMLInputElement).value);
  }

  protected resetFilters(): void {
    this.roleFilter.set('all');
    this.statusFilter.set('all');
    this.priorityFilter.set('all');
    this.searchQuery.set('');
  }

  protected openIntake(): void {
    this.intakeError.set(null);
    this.intakeOpen.set(true);
  }

  protected closeIntake(): void {
    this.intakeOpen.set(false);
    this.intakeError.set(null);
  }

  protected openTicket(ticket: Ticket): void {
    this.selectedTicketId.set(ticket.id);
  }

  protected closeTicket(): void {
    this.selectedTicketId.set(null);
  }

  protected async handleSignIn(): Promise<void> {
    await this.auth.signInWithGoogle();
    if (this.auth.authError()) {
      this.showNotice(this.auth.authError()!, true);
    }
  }

  protected async handleIntakeSubmit(draft: NewIntakeDraft): Promise<void> {
    this.intakeError.set(null);
    try {
      if (this.auth.isAdmin()) {
        const created = await this.ticketService.createTicket(draft);
        this.intakeOpen.set(false);
        this.activeTab.set('queue');
        this.selectedTicketId.set(created.id);
        this.showNotice(`Created ${created.id} and routed to ${created.assigned_role}.`, false);
      } else {
        await this.ticketService.createSubmission(draft);
        this.intakeOpen.set(false);
        this.activeTab.set('submissions');
        this.showNotice(
          'Your private submission was sent for review. You can track its status below.',
          false,
        );
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Could not save your request.';
      this.intakeError.set(msg);
    }
  }

  protected async handleTicketUpdate(event: {
    ticket: Ticket;
    status: TicketStatus;
    assigned_role: HomebaseRole;
    resolution_summary: string;
  }): Promise<void> {
    try {
      await this.ticketService.updateTicket(event.ticket, {
        status: event.status,
        assigned_role: event.assigned_role,
        resolution_summary: event.resolution_summary,
      });
      this.showNotice(`Updated ${event.ticket.id}.`, false);
    } catch {
      this.showNotice('Could not update ticket. Check your permissions and try again.', true);
    }
  }

  protected async handleWorkNoteAdd(event: { ticket: Ticket; body: string }): Promise<void> {
    try {
      await this.ticketService.addWorkNote(event.ticket, event.body);
      this.showNotice(`Added work note to ${event.ticket.id}.`, false);
    } catch {
      this.showNotice('Could not save work note right now.', true);
    }
  }

  protected onReviewerNoteInput(submissionId: string, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.reviewerNotes.update((map) => ({ ...map, [submissionId]: value }));
  }

  protected async promoteSubmission(submission: Submission): Promise<void> {
    try {
      const note = this.reviewerNotes()[submission.id] ?? '';
      const ticket = await this.ticketService.promoteSubmission(submission, note);
      this.showNotice(`Promoted submission to ${ticket.id} (${ticket.assigned_role}).`, false);
    } catch {
      this.showNotice('Could not promote submission right now.', true);
    }
  }

  protected async dismissSubmission(submission: Submission): Promise<void> {
    try {
      const note = this.reviewerNotes()[submission.id] ?? '';
      await this.ticketService.dismissSubmission(submission, note);
      this.showNotice('Submission marked as dismissed.', false);
    } catch {
      this.showNotice('Could not dismiss submission right now.', true);
    }
  }

  protected isProtectedOwner(user: UserProfile): boolean {
    return user.email.trim().toLowerCase() === PRIMARY_OWNER_EMAIL;
  }

  protected async seedAuditTickets(): Promise<void> {
    try {
      const count = await this.ticketService.seedFromSnapshot();
      this.showNotice(`Seeded ${count} audit tickets into live Cloud Firestore.`, false);
    } catch (error) {
      this.showNotice(
        error instanceof Error ? error.message : 'Could not seed Firestore tickets right now.',
        true,
      );
    }
  }

  protected async toggleRole(user: UserProfile): Promise<void> {
    try {
      await this.ticketService.toggleUserRole(user);
      const next = user.role === 'admin' ? 'Viewer' : 'Admin';
      this.showNotice(`Updated ${user.email} to ${next}.`, false);
    } catch (error) {
      this.showNotice(error instanceof Error ? error.message : 'Could not update user role.', true);
    }
  }

  protected formatDate(value: string): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return value;
    }
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }

  protected dismissNotice(): void {
    this.notice.set(null);
  }

  private showNotice(text: string, isError: boolean): void {
    this.notice.set({ text, isError });
  }
}
