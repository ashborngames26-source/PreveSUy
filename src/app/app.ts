import { afterNextRender, ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { DataService, ContentItem, DepartmentStat, NationalStat, NewsItem, PublicData, Resource } from './data.service';
import { CareSection } from './components/care-section/care-section';
import { ClosingSection } from './components/closing-section/closing-section';
import { CrisisBar } from './components/crisis-bar/crisis-bar';
import { DataSection } from './components/data-section/data-section';
import { MythsSection } from './components/myths-section/myths-section';
import { HeroSection } from './components/hero-section/hero-section';
import { NewsSection } from './components/news-section/news-section';
import { RiskSection } from './components/risk-section/risk-section';
import { SiteFooter } from './components/site-footer/site-footer';
import { SiteHeader } from './components/site-header/site-header';
import { SourcesSection } from './components/sources-section/sources-section';
import { TalkSection } from './components/talk-section/talk-section';

/** Página pública: carga los datos una vez y se los pasa a cada sección. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, SiteHeader, HeroSection, CrisisBar, DataSection, NewsSection, RiskSection, MythsSection, CareSection, TalkSection, SourcesSection, ClosingSection, SiteFooter],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  private readonly dataService = inject(DataService);
  private readonly router = inject(Router);
  protected readonly loadingData = signal(true);
  protected readonly isStandaloneRoute = signal(false);
  protected readonly nationalData = signal<NationalStat[]>([]);
  protected readonly departmentRows = signal<DepartmentStat[]>([]);
  protected readonly content = signal<ContentItem[]>([]);
  protected readonly resources = signal<Resource[]>([]);
  protected readonly news = signal<NewsItem[]>([]);

  constructor() {
    this.isStandaloneRoute.set(this.isStandaloneUrl(this.router.url));
    this.router.events.subscribe((event) => { if (event instanceof NavigationEnd) this.isStandaloneRoute.set(this.isStandaloneUrl(event.urlAfterRedirects)); });
    afterNextRender(() => this.loadPublicData());
  }

  private isStandaloneUrl(url: string): boolean {
    return ['/admin', '/login', '/register'].some((route) => url.startsWith(route));
  }

  protected loadPublicData(): void {
    this.dataService.getPublicData().subscribe({
      next: (data) => this.applyData(data),
      error: () => this.loadingData.set(false),
    });
  }

  private applyData(data: PublicData): void {
    this.nationalData.set(data.national);
    this.departmentRows.set(data.departments);
    this.content.set(data.content);
    this.resources.set(data.resources);
    this.news.set(data.news ?? []);
    this.loadingData.set(false);
  }
}
