import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ContentItem } from '../../data.service';

@Component({
  selector: 'app-risk-section',
  templateUrl: './risk-section.html',
  styleUrl: './risk-section.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RiskSection {
  /** Contenido editable del panel; cada elemento trae su sección: risk, protective o response. */
  readonly content = input.required<ContentItem[]>();

  protected readonly riskItems = computed(() => this.content().filter((item) => item.section === 'risk'));
  protected readonly protectiveItems = computed(() => this.content().filter((item) => item.section === 'protective'));
  protected readonly responseItems = computed(() => this.content().filter((item) => item.section === 'response'));
}
