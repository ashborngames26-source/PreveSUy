import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { DepartmentStat } from '../../data.service';

type DepartmentSummary = { name: string; y2021: number; y2022: number; y2023: number; y2024: number };

@Component({
  selector: 'app-department-view',
  templateUrl: './department-view.html',
  styleUrl: './department-view.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DepartmentView {
  readonly rows = input.required<DepartmentStat[]>();

  protected readonly selectedDepartment = signal('Montevideo');

  protected readonly departments = computed<DepartmentSummary[]>(() => {
    const grouped = new Map<string, DepartmentSummary>();
    for (const row of this.rows()) {
      const department = grouped.get(row.department) ?? { name: row.department, y2021: 0, y2022: 0, y2023: 0, y2024: 0 };
      if (row.year === 2021) department.y2021 = row.cases ?? 0;
      if (row.year === 2022) department.y2022 = row.cases ?? 0;
      if (row.year === 2023) department.y2023 = row.cases ?? 0;
      if (row.year === 2024) department.y2024 = row.cases ?? 0;
      grouped.set(row.department, department);
    }
    return [...grouped.values()];
  });

  protected readonly selected = computed(
    () =>
      this.departments().find((department) => department.name === this.selectedDepartment()) ??
      this.departments()[0] ?? { name: 'Montevideo', y2021: 0, y2022: 0, y2023: 0, y2024: 0 },
  );

  protected readonly years = computed(() => {
    const department = this.selected();
    return [
      { year: 2021, value: department.y2021 },
      { year: 2022, value: department.y2022 },
      { year: 2023, value: department.y2023 },
      { year: 2024, value: department.y2024 },
    ];
  });

  protected readonly top = computed(() => [...this.departments()].sort((a, b) => b.y2024 - a.y2024).slice(0, 6));

  protected select(name: string): void {
    this.selectedDepartment.set(name);
  }

  protected barHeight(value: number): number {
    return Math.max(12, value / 2.6);
  }
}
