import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'app-care-section',
  templateUrl: './care-section.html',
  styleUrl: './care-section.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CareSection {}
