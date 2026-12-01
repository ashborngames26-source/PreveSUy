import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ContentItem } from '../../data.service';

@Component({
  selector: 'app-myths-section',
  templateUrl: './myths-section.html',
  styleUrl: './myths-section.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MythsSection {
  /** Contenido editable del panel; cada elemento trae su sección. */
  readonly content = input.required<ContentItem[]>();

  protected readonly myths = computed(() => this.content().filter((item) => item.section === 'myth'));
}
