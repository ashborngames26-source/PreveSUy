import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NationalStat } from '../../data.service';
import { rateLabel } from '../../shared/format';

@Component({
  selector: 'app-national-chart',
  templateUrl: './national-chart.html',
  styleUrl: './national-chart.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NationalChart {
  readonly data = input.required<NationalStat[]>();

  protected readonly rateLabel = rateLabel;
  private readonly maxCases = computed(() => Math.max(...this.data().map((item) => item.cases), 1));

  protected barHeight(cases: number): number {
    return Math.round((cases / this.maxCases()) * 100);
  }
}
