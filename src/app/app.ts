import { afterNextRender, ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { DataService, ContentItem, DepartmentStat, NationalStat, NewsItem, PublicData, Resource } from './data.service';
import { createUruguayMapShapes, DepartmentMapShape } from './uruguay-map';

type DepartmentView = { name: string; y2021: number; y2022: number; y2023: number; y2024: number };

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterOutlet],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  private readonly dataService = inject(DataService);
  private readonly router = inject(Router);
  protected readonly Math = Math;
  protected readonly mobileMenuOpen = signal(false);
  protected readonly dataView = signal<'national' | 'department'>('national');
  protected readonly dataPresentation = signal<'chart' | 'map'>('chart');
  protected readonly loadingData = signal(true);
  protected readonly isStandaloneRoute = signal(false);
  protected readonly nationalData = signal<NationalStat[]>([]);
  protected readonly departmentRows = signal<DepartmentStat[]>([]);
  protected readonly content = signal<ContentItem[]>([]);
  protected readonly resources = signal<Resource[]>([]);
  protected readonly news = signal<NewsItem[]>([]);
  protected readonly selectedDepartment = signal('Montevideo');
  protected readonly mapDepartment = signal<string | null>(null);
  protected readonly mapShapes = signal<DepartmentMapShape[]>([]);
  protected readonly mapLoading = signal(false);
  protected readonly mapError = signal('');

  protected readonly departmentData = computed<DepartmentView[]>(() => {
    const grouped = new Map<string, DepartmentView>();
    for (const row of this.departmentRows()) {
      const department = grouped.get(row.department) ?? { name: row.department, y2021: 0, y2022: 0, y2023: 0, y2024: 0 };
      if (row.year === 2021) department.y2021 = row.cases ?? 0;
      if (row.year === 2022) department.y2022 = row.cases ?? 0;
      if (row.year === 2023) department.y2023 = row.cases ?? 0;
      if (row.year === 2024) department.y2024 = row.cases ?? 0;
      grouped.set(row.department, department);
    }
    return [...grouped.values()];
  });
  protected readonly selectedDepartmentData = computed(() =>
    this.departmentData().find((department) => department.name === this.selectedDepartment()) ?? this.departmentData()[0] ?? { name: 'Montevideo', y2021: 0, y2022: 0, y2023: 0, y2024: 0 },
  );
  protected readonly dataBoardTitle = computed(() => this.dataPresentation() === 'map' ? 'Mapa de Uruguay' : this.dataView() === 'national' ? 'Evolución nacional' : 'Detalle departamental');
  protected readonly selectedMapRows = computed(() => this.departmentRows().filter((row) => row.department === this.mapDepartment()).sort((a, b) => b.year - a.year));
  protected readonly topDepartments = computed(() => [...this.departmentData()].sort((a, b) => b.y2024 - a.y2024).slice(0, 6));
  protected readonly riskItems = computed(() => this.content().filter((item) => item.section === 'risk'));
  protected readonly protectiveItems = computed(() => this.content().filter((item) => item.section === 'protective'));
  protected readonly responseItems = computed(() => this.content().filter((item) => item.section === 'response'));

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

  protected barHeight(cases: number): number {
    const max = Math.max(...this.nationalData().map((item) => item.cases), 1);
    return Math.round((cases / max) * 100);
  }

  protected newsDate(value: string): string {
    const date = new Date(`${value}T12:00:00`);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('es-UY', { day: '2-digit', month: 'long', year: 'numeric' });
  }

  protected rateLabel(rate: number | null): string {
    return rate === null ? 'Sin dato' : rate.toLocaleString('es-UY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  protected setView(view: 'national' | 'department'): void { this.dataView.set(view); }
  protected setDataPresentation(presentation: 'chart' | 'map'): void {
    this.dataPresentation.set(presentation);
    if (presentation === 'map') {
      this.dataView.set('department');
      if (this.mapShapes().length === 0 && !this.mapLoading()) this.loadMapShapes();
    }
  }
  protected openDepartmentMap(name: string): void { this.mapDepartment.set(name); }
  protected closeDepartmentMap(): void { this.mapDepartment.set(null); }
  protected toggleMobileMenu(): void { this.mobileMenuOpen.update((isOpen) => !isOpen); }
  protected closeMobileMenu(): void { this.mobileMenuOpen.set(false); }

  private loadMapShapes(): void {
    this.mapLoading.set(true);
    this.mapError.set('');
    this.dataService.getUruguayTopology().subscribe({
      next: (raw) => {
        try { this.mapShapes.set(createUruguayMapShapes(raw)); this.mapLoading.set(false); }
        catch { this.mapError.set('No se pudo interpretar la geometría departamental.'); this.mapLoading.set(false); }
      },
      error: () => { this.mapError.set('No se pudo cargar el mapa territorial.'); this.mapLoading.set(false); },
    });
  }
}
