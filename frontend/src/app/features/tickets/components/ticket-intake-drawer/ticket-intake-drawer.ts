import { Component, computed, inject, input, output, signal } from '@angular/core';
import {
  AREA_LABELS,
  CATEGORY_LABELS,
  HOMEBASE_ROLES,
  HomebaseRole,
  NewIntakeDraft,
  PRIORITY_LABELS,
  ROLE_LABELS,
  TICKET_AFFECTED_AREAS,
  TICKET_CATEGORIES,
  TICKET_LIMITS,
  TICKET_PRIORITIES,
  TicketAffectedArea,
  TicketCategory,
  TicketPriority,
} from '../../../../core/models/ticket.models';
import { TicketRoutingService } from '../../../../core/services/ticket-routing.service';

@Component({
  selector: 'app-ticket-intake-drawer',
  templateUrl: './ticket-intake-drawer.html',
  styleUrl: './ticket-intake-drawer.css',
  host: {
    '(document:keydown.escape)': 'closed.emit()',
  },
})
export class TicketIntakeDrawer {
  private readonly routing = inject(TicketRoutingService);

  readonly signedIn = input.required<boolean>();
  readonly isAdmin = input.required<boolean>();
  readonly firebaseConfigured = input.required<boolean>();
  readonly busy = input(false);
  readonly submitError = input<string | null>(null);

  readonly closed = output<void>();
  readonly submitted = output<NewIntakeDraft>();
  readonly signInRequested = output<void>();

  protected readonly categories = TICKET_CATEGORIES;
  protected readonly areas = TICKET_AFFECTED_AREAS;
  protected readonly priorities = TICKET_PRIORITIES;
  protected readonly roles = HOMEBASE_ROLES;
  protected readonly limits = TICKET_LIMITS;

  protected readonly categoryLabels = CATEGORY_LABELS;
  protected readonly areaLabels = AREA_LABELS;
  protected readonly priorityLabels = PRIORITY_LABELS;
  protected readonly roleLabels = ROLE_LABELS;

  protected readonly title = signal('');
  protected readonly description = signal('');
  protected readonly category = signal<TicketCategory>('bug');
  protected readonly affectedArea = signal<TicketAffectedArea>('home');
  protected readonly priority = signal<TicketPriority>('P3');
  protected readonly roleOverride = signal<HomebaseRole | ''>('');
  protected readonly validationError = signal<string | null>(null);

  protected readonly routingPreview = computed(() =>
    this.routing.route(this.category(), this.affectedArea(), this.title(), this.description()),
  );

  protected readonly effectiveRole = computed<HomebaseRole>(() => {
    const manual = this.roleOverride();
    return this.isAdmin() && manual ? manual : this.routingPreview().assigned_role;
  });

  protected onCategoryChange(event: Event): void {
    this.category.set((event.target as HTMLSelectElement).value as TicketCategory);
  }

  protected onAreaChange(event: Event): void {
    this.affectedArea.set((event.target as HTMLSelectElement).value as TicketAffectedArea);
  }

  protected onPriorityChange(event: Event): void {
    this.priority.set((event.target as HTMLSelectElement).value as TicketPriority);
  }

  protected onRoleOverrideChange(event: Event): void {
    this.roleOverride.set((event.target as HTMLSelectElement).value as HomebaseRole | '');
  }

  protected onTitleInput(event: Event): void {
    this.title.set((event.target as HTMLInputElement).value);
    this.validationError.set(null);
  }

  protected onDescriptionInput(event: Event): void {
    this.description.set((event.target as HTMLTextAreaElement).value);
    this.validationError.set(null);
  }

  protected onSubmit(event: Event): void {
    event.preventDefault();
    const cleanTitle = this.title().trim();
    const cleanDesc = this.description().trim();

    if (cleanTitle.length < TICKET_LIMITS.titleMin) {
      this.validationError.set(`Title must be at least ${TICKET_LIMITS.titleMin} characters.`);
      return;
    }
    if (cleanDesc.length < TICKET_LIMITS.descriptionMin) {
      this.validationError.set(
        `Description must be at least ${TICKET_LIMITS.descriptionMin} characters.`,
      );
      return;
    }

    this.validationError.set(null);
    this.submitted.emit({
      title: cleanTitle,
      description: cleanDesc,
      category: this.category(),
      affected_area: this.affectedArea(),
      priority: this.priority(),
      assigned_role_override:
        this.isAdmin() && this.roleOverride() ? this.roleOverride() || null : null,
    });
  }
}
