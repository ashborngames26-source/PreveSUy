import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { map, Observable, shareReplay } from 'rxjs';
import { createUruguayMapShapes, DepartmentMapShape } from './uruguay-map';

export type NationalStat = { year: number; cases: number; rate: number | null };
export type DepartmentStat = { department: string; year: number; cases: number | null; rate: number | null };
export type ContentItem = { id: number; section: string; title: string; body: string; sort_order: number; active: number };
export type Resource = { id: number; name: string; phone: string; description: string; priority: string; active: number };
export type NewsItem = { id: number; title: string; summary: string; body: string; published_at: string; active: number };
export type PublicData = { national: NationalStat[]; departments: DepartmentStat[]; content: ContentItem[]; resources: Resource[]; news: NewsItem[] };
export type AuthUser = { id: number; username: string; displayName: string; role: 'owner' | 'admin'; status: string; approvedAt?: string | null };
export type UserPage = { users: AuthUser[]; total: number; page: number; pageSize: number };

@Injectable({ providedIn: 'root' })
export class DataService {
  private readonly http = inject(HttpClient);
  private mapShapes$?: Observable<DepartmentMapShape[]>;

  getPublicData(): Observable<PublicData> {
    return this.http.get<PublicData>('/api/public-data');
  }

  getUruguayTopology(): Observable<unknown> {
    return this.http.get<unknown>('/uruguay-departments.topo.json');
  }

  /** Formas de los departamentos para el mapa. Se descargan una sola vez y se reutilizan. */
  getUruguayMapShapes(): Observable<DepartmentMapShape[]> {
    this.mapShapes$ ??= this.getUruguayTopology().pipe(map((raw) => createUruguayMapShapes(raw)), shareReplay(1));
    return this.mapShapes$;
  }

  getAdminData(key: string): Observable<PublicData> {
    return this.http.get<PublicData>('/api/admin/data', { headers: this.headers(key) });
  }

  login(username: string, password: string): Observable<{ token: string; user: AuthUser }> { return this.http.post<{ token: string; user: AuthUser }>('/api/auth/login', { username, password }); }
  register(username: string, password: string, displayName: string): Observable<{ message: string }> { return this.http.post<{ message: string }>('/api/auth/register', { username, password, displayName }); }
  getMe(token: string): Observable<{ user: AuthUser }> { return this.http.get<{ user: AuthUser }>('/api/auth/me', { headers: this.headers(token) }); }
  getUsers(token: string, status: string, page: number): Observable<UserPage> { return this.http.get<UserPage>(`/api/owner/users?status=${encodeURIComponent(status)}&page=${page}`, { headers: this.headers(token) }); }
  updateUserStatus(token: string, id: number, status: 'approved' | 'deleted'): Observable<{ ok: boolean }> { return this.http.patch<{ ok: boolean }>(`/api/owner/users/${id}`, { status }, { headers: this.headers(token) }); }

  saveNational(key: string, stat: NationalStat): Observable<{ ok: boolean; data: PublicData }> {
    return this.http.post<{ ok: boolean; data: PublicData }>('/api/admin/national', stat, { headers: this.headers(key) });
  }

  saveDepartment(key: string, stat: DepartmentStat): Observable<{ ok: boolean; data: PublicData }> {
    return this.http.post<{ ok: boolean; data: PublicData }>('/api/admin/department', stat, { headers: this.headers(key) });
  }

  deleteNational(key: string, year: number): Observable<{ ok: boolean; data: PublicData }> {
    return this.http.delete<{ ok: boolean; data: PublicData }>(`/api/admin/national/${year}`, { headers: this.headers(key) });
  }

  saveBulk(key: string, national: NationalStat[], departments: DepartmentStat[]): Observable<{ ok: boolean; data: PublicData }> {
    return this.http.post<{ ok: boolean; data: PublicData }>('/api/admin/bulk', { national, departments }, { headers: this.headers(key) });
  }

  deleteDepartment(key: string, department: string, year: number): Observable<{ ok: boolean; data: PublicData }> {
    return this.http.delete<{ ok: boolean; data: PublicData }>(`/api/admin/department/${encodeURIComponent(department)}/${year}`, { headers: this.headers(key) });
  }

  addContent(key: string, section: string, title: string, body: string): Observable<{ ok: boolean; data: PublicData }> {
    return this.http.post<{ ok: boolean; data: PublicData }>('/api/admin/content', { section, title, body, sortOrder: 1 }, { headers: this.headers(key) });
  }

  saveContent(key: string, item: Pick<ContentItem, 'id' | 'title' | 'body' | 'active'>): Observable<{ ok: boolean; data: PublicData }> {
    return this.http.put<{ ok: boolean; data: PublicData }>(`/api/admin/content/${item.id}`, item, { headers: this.headers(key) });
  }

  deleteContent(key: string, id: number): Observable<{ ok: boolean; data: PublicData }> {
    return this.http.delete<{ ok: boolean; data: PublicData }>(`/api/admin/content/${id}`, { headers: this.headers(key) });
  }

  addResource(key: string, name: string, phone: string, description: string, priority = 'normal'): Observable<{ ok: boolean; data: PublicData }> {
    return this.http.post<{ ok: boolean; data: PublicData }>('/api/admin/resources', { name, phone, description, priority }, { headers: this.headers(key) });
  }

  saveResource(key: string, item: Resource): Observable<{ ok: boolean; data: PublicData }> {
    return this.http.put<{ ok: boolean; data: PublicData }>(`/api/admin/resources/${item.id}`, item, { headers: this.headers(key) });
  }

  deleteResource(key: string, id: number): Observable<{ ok: boolean; data: PublicData }> {
    return this.http.delete<{ ok: boolean; data: PublicData }>(`/api/admin/resources/${id}`, { headers: this.headers(key) });
  }

  addNews(key: string, title: string, summary: string, body: string, publishedAt: string): Observable<{ ok: boolean; data: PublicData }> {
    return this.http.post<{ ok: boolean; data: PublicData }>('/api/admin/news', { title, summary, body, publishedAt }, { headers: this.headers(key) });
  }

  saveNews(key: string, item: Pick<NewsItem, 'id' | 'title' | 'summary' | 'body' | 'published_at' | 'active'>): Observable<{ ok: boolean; data: PublicData }> {
    return this.http.put<{ ok: boolean; data: PublicData }>(`/api/admin/news/${item.id}`, { title: item.title, summary: item.summary, body: item.body, publishedAt: item.published_at, active: item.active }, { headers: this.headers(key) });
  }

  deleteNews(key: string, id: number): Observable<{ ok: boolean; data: PublicData }> {
    return this.http.delete<{ ok: boolean; data: PublicData }>(`/api/admin/news/${id}`, { headers: this.headers(key) });
  }

  private headers(key: string): HttpHeaders {
    return new HttpHeaders({ Authorization: `Bearer ${key}` });
  }
}
