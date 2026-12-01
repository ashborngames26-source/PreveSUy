import { afterNextRender, ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthUser, ContentItem, DataService, DepartmentStat, NationalStat, NewsItem, NewsPayload, PublicData, Resource } from './data.service';
import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';

type NationalDraft = { id: number; year: string; cases: string; rate: string };
type DepartmentDraft = { id: number; department: string; year: string; cases: string; rate: string };
type AdminSection = 'national' | 'departments' | 'content' | 'resources' | 'news' | 'users';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, DatePipe, RouterLink],
  selector: 'app-admin',
  styleUrl: './admin.scss',
  templateUrl: './admin.html',
})
export class AdminComponent {
  private readonly dataService = inject(DataService);
  protected key = '';
  protected readonly user = signal<{ username: string; role: string } | null>(null);
  protected readonly users = signal<AuthUser[]>([]);
  protected readonly userFilter = signal<'approved' | 'pending' | 'deleted'>('pending');
  protected readonly userPage = signal(1);
  protected readonly userTotal = signal(0);
  protected readonly userPageSize = 10;
  protected readonly userPages = computed(() => Math.max(1, Math.ceil(this.userTotal() / this.userPageSize)));
  protected readonly currentYear = new Date().getFullYear();
  protected readonly authenticated = signal(false);
  protected readonly openSection = signal<AdminSection | null>(null);
  protected readonly message = signal('');
  protected readonly errorMessage = signal('');
  protected readonly data = signal<PublicData | null>(null);
  protected readonly national = computed(() => this.data()?.national ?? []);
  protected readonly departments = computed(() => this.data()?.departments ?? []);
  protected readonly departmentNames = computed(() => [...new Set(this.departments().map((item) => item.department))].sort((a, b) => a.localeCompare(b, 'es')));
  protected readonly content = computed(() => this.data()?.content ?? []);
  protected readonly resources = computed(() => this.data()?.resources ?? []);
  protected readonly news = computed(() => this.data()?.news ?? []);
  protected readonly today = new Date().toLocaleDateString('en-CA');
  protected readonly newsImage = signal<{ id: number; url: string } | null>(null);
  protected readonly imageBusy = signal(false);
  protected readonly sectionOptions = [
    { value: 'risk', label: 'Factor de riesgo' },
    { value: 'protective', label: 'Factor protector' },
    { value: 'response', label: 'Qué hacer ante el riesgo' },
    { value: 'myth', label: 'Mito y realidad' },
    { value: 'talk_do', label: 'Cómo conversar: qué decir y hacer' },
    { value: 'talk_avoid', label: 'Cómo conversar: qué evitar' },
    { value: 'source', label: 'Fuente oficial (con enlace)' },
    { value: 'note', label: 'Nota para leer los datos' },
    { value: 'date', label: 'Fecha para recordar' },
  ];
  protected readonly nationalDrafts = signal<NationalDraft[]>([{ id: 1, year: '', cases: '', rate: '' }]);
  protected readonly departmentDrafts = signal<DepartmentDraft[]>([{ id: 1, department: '', year: '', cases: '', rate: '' }]);

  constructor() { afterNextRender(() => { const token = localStorage.getItem('prevesuy_token'); const storedUser = localStorage.getItem('prevesuy_user'); if (storedUser) this.user.set(JSON.parse(storedUser)); if (token) { this.key = token; this.authenticate(); } }); }

  protected login(): void {
    this.authenticate();
  }

  private authenticate(): void {
    if (!this.key.trim()) return;
    this.message.set('Verificando acceso...');
    this.dataService.getAdminData(this.key).subscribe({
      next: (data) => { this.data.set(data); this.authenticated.set(true); this.message.set(''); this.loadUsers(); },
      error: () => { this.message.set('Clave inválida o API no disponible.'); this.showError('La clave es inválida o el servidor no está disponible.'); },
    });
  }

  protected loadUsers(): void { if (this.user()?.role === 'owner') this.dataService.getUsers(this.key, this.userFilter(), this.userPage()).subscribe((response) => { this.users.set(response.users); this.userTotal.set(response.total); }); }
  protected openAdminSection(section: AdminSection): void {
    this.openSection.set(section);
    if (section === 'users') this.loadUsers();
  }
  protected closeAdminSection(): void { this.openSection.set(null); }
  protected setUserFilter(filter: 'approved' | 'pending' | 'deleted'): void { this.userFilter.set(filter); this.userPage.set(1); this.loadUsers(); }
  protected changeUserPage(page: number): void { if (page < 1 || page > this.userPages()) return; this.userPage.set(page); this.loadUsers(); }
  protected decideUser(id: number, status: 'approved' | 'deleted'): void { this.dataService.updateUserStatus(this.key, id, status).subscribe(() => { this.loadUsers(); this.message.set(status === 'approved' ? 'Usuario aprobado.' : 'Usuario enviado a eliminados.'); }); }

  protected saveNational(event: Event): void {
    event.preventDefault();
    const fields = new FormData(event.target as HTMLFormElement);
    const rate = String(fields.get('rate') ?? '').replace(',', '.');
    this.dataService.saveNational(this.key, { year: Number(fields.get('year')), cases: Number(fields.get('cases')), rate: rate ? Number(rate) : null }).subscribe((response) => this.complete(response.data, 'Registro nacional guardado.'));
  }

  protected updateNational(row: NationalStat, event: Event): void {
    event.preventDefault();
    const fields = new FormData(event.target as HTMLFormElement);
    const rate = String(fields.get('rate') ?? '').replace(',', '.');
    this.dataService.saveNational(this.key, { year: row.year, cases: Number(fields.get('cases')), rate: rate ? Number(rate) : null }).subscribe((response) => this.complete(response.data, `Serie ${row.year} actualizada.`));
  }

  protected removeNational(year: number): void {
    this.dataService.deleteNational(this.key, year).subscribe((response) => this.complete(response.data, `Serie ${year} eliminada.`));
  }

  protected saveDepartment(event: Event): void {
    event.preventDefault();
    const fields = new FormData(event.target as HTMLFormElement);
    const cases = String(fields.get('cases') ?? '');
    const rate = String(fields.get('rate') ?? '').replace(',', '.');
    this.dataService.saveDepartment(this.key, { department: String(fields.get('department')), year: Number(fields.get('year')), cases: cases ? Number(cases) : null, rate: rate ? Number(rate) : null }).subscribe((response) => this.complete(response.data, 'Registro departamental guardado.'));
  }

  protected updateDepartment(row: DepartmentStat, event: Event): void {
    event.preventDefault();
    const fields = new FormData(event.target as HTMLFormElement);
    const cases = String(fields.get('cases') ?? '');
    const rate = String(fields.get('rate') ?? '').replace(',', '.');
    this.dataService.saveDepartment(this.key, { department: String(fields.get('department')), year: Number(fields.get('year')), cases: cases ? Number(cases) : null, rate: rate ? Number(rate) : null }).subscribe((response) => this.complete(response.data, 'Registro departamental actualizado.'));
  }

  protected removeDepartment(row: DepartmentStat): void {
    this.dataService.deleteDepartment(this.key, row.department, row.year).subscribe((response) => this.complete(response.data, 'Registro departamental eliminado.'));
  }

  protected sectionLabel(section: string): string {
    return this.sectionOptions.find((option) => option.value === section)?.label ?? section;
  }

  protected addContent(event: Event): void {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    const fields = new FormData(form);
    this.dataService.addContent(this.key, String(fields.get('section')), String(fields.get('title')), String(fields.get('body')), String(fields.get('url') ?? '')).subscribe({
      next: (response) => { form.reset(); this.complete(response.data, 'Contenido agregado.'); },
      error: this.requestError('No se pudo guardar el contenido.'),
    });
  }

  protected updateContent(item: ContentItem, title: string, body: string, url: string): void {
    this.dataService.saveContent(this.key, { id: item.id, title, body, active: item.active, url }).subscribe({
      next: (response) => this.complete(response.data, 'Contenido actualizado.'),
      error: this.requestError('No se pudo actualizar el contenido.'),
    });
  }

  protected removeContent(id: number): void {
    this.dataService.deleteContent(this.key, id).subscribe((response) => this.complete(response.data, 'Contenido eliminado.'));
  }

  protected addResource(event: Event): void {
    event.preventDefault();
    const fields = new FormData(event.target as HTMLFormElement);
    this.dataService.addResource(this.key, String(fields.get('name')), String(fields.get('phone')), String(fields.get('description')), String(fields.get('priority'))).subscribe((response) => this.complete(response.data, 'Recurso agregado.'));
  }

  protected updateResource(item: Resource, name: string, phone: string, description: string): void {
    this.dataService.saveResource(this.key, { ...item, name, phone, description }).subscribe((response) => this.complete(response.data, 'Recurso actualizado.'));
  }

  protected removeResource(id: number): void {
    this.dataService.deleteResource(this.key, id).subscribe((response) => this.complete(response.data, 'Recurso eliminado.'));
  }

  protected addNews(event: Event): void {
    event.preventDefault();
    const form = event.target as HTMLFormElement;
    const fields = new FormData(form);
    const news: NewsPayload = {
      title: String(fields.get('title') ?? ''),
      summary: String(fields.get('summary') ?? ''),
      body: String(fields.get('body') ?? ''),
      publishedAt: String(fields.get('publishedAt') || this.today),
      sourceName: String(fields.get('sourceName') ?? ''),
      sourceUrl: String(fields.get('sourceUrl') ?? ''),
      imageAlt: String(fields.get('imageAlt') ?? ''),
    };
    this.dataService.addNews(this.key, news, this.newsImage()?.id ?? null).subscribe({
      next: (response) => {
        form.reset();
        const date = form.elements.namedItem('publishedAt');
        if (date instanceof HTMLInputElement) date.value = this.today;
        this.newsImage.set(null);
        this.complete(response.data, 'Noticia publicada.');
      },
      error: this.requestError('No se pudo guardar la noticia.'),
    });
  }

  protected updateNews(item: NewsItem, title: string, summary: string, body: string, publishedAt: string, sourceName: string, sourceUrl: string, imageAlt: string): void {
    this.dataService.saveNews(this.key, item.id, { title, summary, body, publishedAt, sourceName, sourceUrl, imageAlt }, item.active).subscribe({
      next: (response) => this.complete(response.data, 'Noticia actualizada.'),
      error: this.requestError('No se pudo actualizar la noticia.'),
    });
  }

  protected removeNews(id: number): void {
    this.dataService.deleteNews(this.key, id).subscribe((response) => this.complete(response.data, 'Noticia eliminada.'));
  }

  /** Imagen para una noticia nueva: se reduce en el navegador, se sube y queda lista para publicarse con la noticia. */
  protected async onNewsImage(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.imageBusy.set(true);
    try {
      this.newsImage.set(await this.uploadImageFile(file));
    } catch (error) {
      this.fail(error, 'No se pudo cargar la imagen.');
    } finally {
      this.imageBusy.set(false);
    }
  }

  protected clearNewsImage(): void {
    this.newsImage.set(null);
  }

  /** Cambia la imagen de una noticia ya publicada. */
  protected async replaceNewsImage(item: NewsItem, event: Event, imageAlt: string): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!imageAlt.trim()) { this.showError('Escribí primero una descripción breve de la imagen.'); return; }
    this.imageBusy.set(true);
    try {
      const image = await this.uploadImageFile(file);
      this.dataService.setNewsImage(this.key, item.id, image.id, imageAlt.trim()).subscribe({
        next: (response) => this.complete(response.data, 'Imagen actualizada.'),
        error: this.requestError('No se pudo actualizar la imagen.'),
      });
    } catch (error) {
      this.fail(error, 'No se pudo cargar la imagen.');
    } finally {
      this.imageBusy.set(false);
    }
  }

  protected removeNewsImage(item: NewsItem): void {
    this.dataService.setNewsImage(this.key, item.id, null, '').subscribe({
      next: (response) => this.complete(response.data, 'Imagen quitada.'),
      error: this.requestError('No se pudo quitar la imagen.'),
    });
  }

  private async uploadImageFile(file: File): Promise<{ id: number; url: string }> {
    const { mime, data } = await this.prepareImage(file);
    const response = await firstValueFrom(this.dataService.uploadImage(this.key, mime, data));
    return { id: response.id, url: response.url };
  }

  /** Reduce la imagen a un máximo de 1600 px y la convierte a JPG liviano (menos de 1 MB). */
  private async prepareImage(file: File): Promise<{ mime: string; data: string }> {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Elegí una imagen JPG, PNG o WebP.');
    const bitmap = await createImageBitmap(file);
    try {
      for (const [maxSide, quality] of [[1600, 0.82], [1400, 0.72], [1200, 0.62]] as const) {
        const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Tu navegador no puede procesar la imagen.');
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
        if (blob && blob.size <= 1_000_000) return { mime: 'image/jpeg', data: await this.toBase64(blob) };
      }
    } finally {
      bitmap.close();
    }
    throw new Error('La imagen sigue siendo demasiado pesada. Probá con una más pequeña.');
  }

  private async toBase64(blob: Blob): Promise<string> {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = '';
    for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
    return btoa(binary);
  }

  private requestError(fallback: string): (error: { error?: { message?: string } }) => void {
    return (error) => this.fail(error, fallback);
  }

  private fail(error: unknown, fallback: string): void {
    const message = error instanceof Error ? error.message : ((error as { error?: { message?: string } })?.error?.message ?? fallback);
    this.message.set(message);
    this.showError(message);
  }

  protected addNationalDraft(): void { this.nationalDrafts.update((rows) => [...rows, { id: Date.now(), year: '', cases: '', rate: '' }]); }
  protected removeNationalDraft(id: number): void { this.nationalDrafts.update((rows) => rows.length > 1 ? rows.filter((row) => row.id !== id) : rows); }
  protected saveAllNational(): void {
    const national = this.nationalDrafts().filter((row) => row.year && row.cases).map((row) => ({ year: Number(row.year), cases: Number(row.cases), rate: row.rate ? Number(row.rate.replace(',', '.')) : null }));
    if (national.some((row) => row.year > this.currentYear)) { this.showError(`No se pueden cargar años posteriores a ${this.currentYear}.`); return; }
    if (!national.length) { this.message.set('Agregá al menos una fila nacional completa.'); return; }
      this.dataService.saveBulk(this.key, national, []).subscribe({ next: (response) => { this.complete(response.data, `${national.length} registros nacionales guardados.`); this.nationalDrafts.set([{ id: Date.now(), year: '', cases: '', rate: '' }]); }, error: (error: { error?: { message?: string } }) => { const message = error.error?.message ?? 'No se pudieron guardar los registros nacionales.'; this.message.set(message); this.showError(message); } });
  }
  protected addDepartmentDraft(): void { this.departmentDrafts.update((rows) => [...rows, { id: Date.now(), department: '', year: '', cases: '', rate: '' }]); }
  protected removeDepartmentDraft(id: number): void { this.departmentDrafts.update((rows) => rows.length > 1 ? rows.filter((row) => row.id !== id) : rows); }
  protected saveAllDepartments(): void {
    const departments = this.departmentDrafts().filter((row) => row.department && row.year && (row.cases || row.rate)).map((row) => ({ department: row.department, year: Number(row.year), cases: row.cases ? Number(row.cases) : null, rate: row.rate ? Number(row.rate.replace(',', '.')) : null }));
    if (departments.some((row) => row.year > this.currentYear)) { this.showError(`No se pueden cargar años posteriores a ${this.currentYear}.`); return; }
    if (!departments.length) { this.message.set('Agregá al menos una fila territorial completa.'); return; }
      this.dataService.saveBulk(this.key, [], departments).subscribe({ next: (response) => { this.complete(response.data, `${departments.length} registros departamentales guardados.`); this.departmentDrafts.set([{ id: Date.now(), department: '', year: '', cases: '', rate: '' }]); }, error: (error: { error?: { message?: string } }) => { const message = error.error?.message ?? 'No se pudieron guardar los registros departamentales.'; this.message.set(message); this.showError(message); } });
  }

  private complete(data: PublicData, message: string): void { this.data.set(data); this.message.set(message); }
  protected showError(message: string): void { this.errorMessage.set(message); }
  protected clearError(): void { this.errorMessage.set(''); }
}
