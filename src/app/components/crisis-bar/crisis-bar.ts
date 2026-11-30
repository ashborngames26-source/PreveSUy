import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Resource } from '../../data.service';

@Component({
  selector: 'app-crisis-bar',
  templateUrl: './crisis-bar.html',
  styleUrl: './crisis-bar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CrisisBar {
  /** Teléfonos de ayuda cargados desde el panel. Si la lista está vacía se muestran los básicos. */
  readonly resources = input.required<Resource[]>();
}
