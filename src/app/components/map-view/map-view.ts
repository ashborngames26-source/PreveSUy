import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DataService, DepartmentStat } from '../../data.service';
import { rateLabel } from '../../shared/format';
import { DepartmentMapShape } from '../../uruguay-map';

@Component({
  selector: 'app-map-view',
  templateUrl: './map-view.html',
  styleUrl: './map-view.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MapView {
  private readonly dataService = inject(DataService);

  readonly rows = input.required<DepartmentStat[]>();

  protected readonly rateLabel = rateLabel;
  protected readonly shapes = signal<DepartmentMapShape[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly selectedName = signal<string | null>(null);

  protected readonly selectedRows = computed(() =>
    this.rows()
      .filter((row) => row.department === this.selectedName())
      .sort((a, b) => b.year - a.year),
  );

  constructor() {
    // Este componente solo se crea en el navegador, cuando la persona elige la vista "Mapa".
    this.dataService
      .getUruguayMapShapes()
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (shapes) => {
          this.shapes.set(shapes);
          this.loading.set(false);
        },
        error: () => {
          this.error.set('No se pudo cargar el mapa territorial.');
          this.loading.set(false);
        },
      });
  }

  protected open(name: string): void {
    this.selectedName.set(name);
  }

  protected close(): void {
    this.selectedName.set(null);
  }
}
