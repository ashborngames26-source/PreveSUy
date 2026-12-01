import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ContentItem } from '../../data.service';

@Component({
  selector: 'app-sources-section',
  templateUrl: './sources-section.html',
  styleUrl: './sources-section.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SourcesSection {
  /** Contenido editable del panel; cada elemento trae su sección. */
  readonly content = input.required<ContentItem[]>();

  protected readonly notes = computed(() => this.content().filter((item) => item.section === 'note'));
  protected readonly sources = computed(() => this.content().filter((item) => item.section === 'source'));
  protected readonly dates = computed(() => this.content().filter((item) => item.section === 'date'));
}
