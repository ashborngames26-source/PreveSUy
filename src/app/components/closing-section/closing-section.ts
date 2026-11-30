import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'app-closing-section',
  templateUrl: './closing-section.html',
  styleUrl: './closing-section.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ClosingSection {}
