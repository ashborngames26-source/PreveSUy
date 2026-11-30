import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { DepartmentStat, NationalStat } from '../../data.service';
import { DepartmentView } from '../department-view/department-view';
import { MapView } from '../map-view/map-view';
import { NationalChart } from '../national-chart/national-chart';

@Component({
  selector: 'app-data-section',
  imports: [NationalChart, DepartmentView, MapView],
  templateUrl: './data-section.html',
  styleUrl: './data-section.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DataSection {
  readonly national = input.required<NationalStat[]>();
  readonly departments = input.required<DepartmentStat[]>();

  protected readonly view = signal<'national' | 'department'>('national');
  protected readonly presentation = signal<'chart' | 'map'>('chart');

  protected readonly boardTitle = computed(() =>
    this.presentation() === 'map' ? 'Mapa de Uruguay' : this.view() === 'national' ? 'Evolución nacional' : 'Detalle departamental',
  );

  protected showNational(): void {
    this.presentation.set('chart');
    this.view.set('national');
  }

  protected showDepartments(): void {
    this.presentation.set('chart');
    this.view.set('department');
  }

  protected showMap(): void {
    this.presentation.set('map');
    this.view.set('department');
  }
}
