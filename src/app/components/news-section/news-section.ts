import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { NewsItem } from '../../data.service';
import { newsDate } from '../../shared/format';

@Component({
  selector: 'app-news-section',
  templateUrl: './news-section.html',
  styleUrl: './news-section.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NewsSection {
  readonly news = input.required<NewsItem[]>();

  protected readonly newsDate = newsDate;
}
