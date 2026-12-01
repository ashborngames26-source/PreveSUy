import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ContentItem } from '../../data.service';

@Component({
  selector: 'app-talk-section',
  templateUrl: './talk-section.html',
  styleUrl: './talk-section.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TalkSection {
  /** Contenido editable del panel; cada elemento trae su sección. */
  readonly content = input.required<ContentItem[]>();

  protected readonly doItems = computed(() => this.content().filter((item) => item.section === 'talk_do'));
  protected readonly avoidItems = computed(() => this.content().filter((item) => item.section === 'talk_avoid'));
}
