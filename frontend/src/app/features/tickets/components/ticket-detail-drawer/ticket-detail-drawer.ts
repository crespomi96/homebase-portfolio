import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import {
  AREA_LABELS,
  CATEGORY_LABELS,
  HOMEBASE_ROLES,
  HomebaseRole,
  PRIORITY_LABELS,
  ROLE_LABELS,
  TICKET_LIMITS,
  TICKET_STATUS_LABELS,
  TICKET_STATUSES,
  Ticket,
  TicketStatus,
  WORK_NOTE_ROLE_LABELS,
} from '../../../../core/models/ticket.models';
import { TicketRoutingService } from '../../../../core/services/ticket-routing.service';

@Component({
  selector: 'app-ticket-detail-drawer',
  templateUrl: './ticket-detail-drawer.html',
  styleUrl: './ticket-detail-drawer.css',
  host: {
    '(document:keydown.escape)': 'closed.emit()',
  },
})
export class TicketDetailDrawer {
  private readonly routing = inject(TicketRoutingService);

  readonly ticket = input.required<Ticket>();
  readonly isAdmin = input.required<boolean>();
  readonly canWrite = input.required<boolean>();
  readonly busy = input(false);

  readonly closed = output<void>();
  readonly ticketUpdated = output<{
    ticket: Ticket;
    status: TicketStatus;
    assigned_role: HomebaseRole;
    resolution_summary: string;
  }>();
  readonly workNoteAdded = output<{ ticket: Ticket; body: string }>();

  protected readonly statuses = TICKET_STATUSES;
  protected readonly roles = HOMEBASE_ROLES;
  protected readonly statusLabels = TICKET_STATUS_LABELS;
  protected readonly roleLabels = ROLE_LABELS;
  protected readonly noteRoleLabels = WORK_NOTE_ROLE_LABELS;
  protected readonly categoryLabels = CATEGORY_LABELS;
  protected readonly areaLabels = AREA_LABELS;
  protected readonly priorityLabels = PRIORITY_LABELS;
  protected readonly limits = TICKET_LIMITS;

  protected readonly draftStatus = signal<TicketStatus>('new');
  protected readonly draftRole = signal<HomebaseRole>('homebase-dev');
  protected readonly draftResolution = signal('');
  protected readonly draftNote = signal('');
  protected readonly copyFeedback = signal<string | null>(null);

  protected readonly dispatchPrompt = computed(() =>
    this.routing.buildDispatchPrompt(this.ticket()),
  );

  constructor() {
    effect(() => {
      const current = this.ticket();
      this.draftStatus.set(current.status);
      this.draftRole.set(current.assigned_role);
      this.draftResolution.set(current.resolution_summary ?? '');
      this.draftNote.set('');
      this.copyFeedback.set(null);
    });
  }

  protected onStatusChange(event: Event): void {
    this.draftStatus.set((event.target as HTMLSelectElement).value as TicketStatus);
  }

  protected onRoleChange(event: Event): void {
    this.draftRole.set((event.target as HTMLSelectElement).value as HomebaseRole);
  }

  protected onResolutionInput(event: Event): void {
    this.draftResolution.set((event.target as HTMLTextAreaElement).value);
  }

  protected onNoteInput(event: Event): void {
    this.draftNote.set((event.target as HTMLTextAreaElement).value);
  }

  protected saveChanges(): void {
    this.ticketUpdated.emit({
      ticket: this.ticket(),
      status: this.draftStatus(),
      assigned_role: this.draftRole(),
      resolution_summary: this.draftResolution(),
    });
  }

  protected markResolved(): void {
    this.draftStatus.set('resolved');
    this.ticketUpdated.emit({
      ticket: this.ticket(),
      status: 'resolved',
      assigned_role: this.draftRole(),
      resolution_summary: this.draftResolution(),
    });
  }

  protected submitNote(event: Event): void {
    event.preventDefault();
    const trimmed = this.draftNote().trim();
    if (!trimmed) {
      return;
    }
    this.workNoteAdded.emit({ ticket: this.ticket(), body: trimmed });
    this.draftNote.set('');
  }

  protected async copyDispatchPrompt(): Promise<void> {
    const prompt = this.dispatchPrompt();
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(prompt);
      } else {
        throw new Error('Clipboard unavailable');
      }
      this.copyFeedback.set('Dispatch prompt copied to clipboard.');
    } catch {
      this.copyFeedback.set('Clipboard unavailable. Select and copy the prompt manually below.');
    }
  }

  protected formatTimestamp(value: string): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return value;
    }
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  }
}
