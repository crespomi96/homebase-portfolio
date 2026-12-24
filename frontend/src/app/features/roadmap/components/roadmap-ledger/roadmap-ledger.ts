import { Component, input, output } from '@angular/core';
import {
  ROADMAP_PRIORITY_LABELS,
  ROADMAP_STAGES,
  ROADMAP_STAGE_META,
  RoadmapItem,
  RoadmapStage,
} from '../../../../core/models/roadmap.models';
import { RoadmapProjectGroup } from '../../roadmap.store';

export interface LedgerStageChangeEvent {
  item: RoadmapItem;
  nextStage: RoadmapStage;
}

@Component({
  selector: 'app-roadmap-ledger',
  standalone: true,
  templateUrl: './roadmap-ledger.html',
  styleUrl: './roadmap-ledger.css',
})
export class RoadmapLedger {
  readonly groups = input.required<RoadmapProjectGroup[]>();
  readonly studioMode = input<boolean>(false);

  readonly stageChanged = output<LedgerStageChangeEvent>();
  readonly itemSelected = output<RoadmapItem>();
  readonly addForProject = output<string>();

  protected readonly stages = ROADMAP_STAGES;
  protected readonly stageMeta = ROADMAP_STAGE_META;
  protected readonly priorityLabels = ROADMAP_PRIORITY_LABELS;

  protected onStageSelect(item: RoadmapItem, event: Event): void {
    const select = event.target as HTMLSelectElement;
    const nextStage = select.value as RoadmapStage;
    if (nextStage && nextStage !== item.stage) {
      this.stageChanged.emit({ item, nextStage });
    }
  }
}
