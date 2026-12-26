import { Component, OnInit, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  ROADMAP_PRIORITIES,
  ROADMAP_PRIORITY_LABELS,
  ROADMAP_STAGES,
  ROADMAP_STAGE_META,
  RoadmapItem,
  RoadmapItemCreate,
  RoadmapItemUpdate,
  RoadmapPriority,
  RoadmapProjectSummary,
  RoadmapStage,
} from '../../../../core/models/roadmap.models';

export type DrawerSaveEvent =
  | { mode: 'create'; payload: RoadmapItemCreate }
  | { mode: 'edit'; itemId: string; payload: RoadmapItemUpdate };

@Component({
  selector: 'app-roadmap-editor-drawer',
  imports: [FormsModule],
  templateUrl: './roadmap-editor-drawer.html',
  styleUrl: './roadmap-editor-drawer.css',
})
export class RoadmapEditorDrawer implements OnInit {
  readonly item = input<RoadmapItem | null>(null);
  readonly defaultProjectSlug = input<string | null>(null);
  readonly defaultStage = input<RoadmapStage>('planned');
  readonly projects = input.required<RoadmapProjectSummary[]>();
  readonly saving = input<boolean>(false);

  readonly closed = output<void>();
  readonly saved = output<DrawerSaveEvent>();
  readonly deleted = output<string>();

  protected readonly stages = ROADMAP_STAGES;
  protected readonly stageMeta = ROADMAP_STAGE_META;
  protected readonly priorities = ROADMAP_PRIORITIES;
  protected readonly priorityLabels = ROADMAP_PRIORITY_LABELS;

  protected readonly isEditMode = computed(() => this.item() !== null);

  protected readonly title = signal('');
  protected readonly summary = signal('');
  protected readonly projectSlug = signal('homebase-portfolio');
  protected readonly stage = signal<RoadmapStage>('planned');
  protected readonly priority = signal<RoadmapPriority>('medium');
  protected readonly targetLabel = signal('Next Up');
  protected readonly tagsText = signal('');
  protected readonly confirmDelete = signal(false);

  // RoadmapPage mounts this drawer inside @if (drawerOpen()), so each open gets a
  // fresh component instance and ngOnInit() safely seeds the form once without
  // clobbering in-progress edits on unrelated signal updates.
  ngOnInit(): void {
    this.hydrateForm();
  }

  protected submit(): void {
    const cleanTitle = this.title().trim();
    if (!cleanTitle) {
      return;
    }

    const parsedTags = this.tagsText()
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean)
      .slice(0, 8);

    const payload: RoadmapItemCreate = {
      title: cleanTitle,
      summary: this.summary().trim(),
      project_slug: this.projectSlug(),
      stage: this.stage(),
      priority: this.priority(),
      tags: parsedTags,
      target_label: this.targetLabel().trim() || 'Next Up',
    };

    const existing = this.item();
    if (existing) {
      this.saved.emit({ mode: 'edit', itemId: existing.id, payload });
    } else {
      this.saved.emit({ mode: 'create', payload });
    }
  }

  protected onProjectSelect(event: Event): void {
    this.projectSlug.set((event.target as HTMLSelectElement).value);
  }

  protected onStageSelect(event: Event): void {
    this.stage.set((event.target as HTMLSelectElement).value as RoadmapStage);
  }

  protected handleDelete(): void {
    const existing = this.item();
    if (!existing) {
      return;
    }
    if (!this.confirmDelete()) {
      this.confirmDelete.set(true);
      return;
    }
    this.deleted.emit(existing.id);
    this.confirmDelete.set(false);
  }

  private hydrateForm(): void {
    const existing = this.item();
    this.confirmDelete.set(false);

    if (existing) {
      this.title.set(existing.title);
      this.summary.set(existing.summary);
      this.projectSlug.set(existing.project_slug);
      this.stage.set(existing.stage);
      this.priority.set(existing.priority);
      this.targetLabel.set(existing.target_label);
      this.tagsText.set(existing.tags.join(', '));
      return;
    }

    const fallbackSlug =
      this.defaultProjectSlug() || this.projects()[0]?.slug || 'homebase-portfolio';
    this.title.set('');
    this.summary.set('');
    this.projectSlug.set(fallbackSlug);
    this.stage.set(this.defaultStage());
    this.priority.set('medium');
    this.targetLabel.set('Next Up');
    this.tagsText.set('');
  }
}
