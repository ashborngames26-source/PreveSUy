import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import bcrypt from 'bcryptjs';

export type NationalStat = { year: number; cases: number; rate: number | null };
export type DepartmentStat = { department: string; year: number; cases: number | null; rate: number | null };
export type ContentItem = { id: number; section: string; title: string; body: string; sort_order: number; active: number };
export type Resource = { id: number; name: string; phone: string; description: string; priority: string; active: number };
export type NewsItem = { id: number; title: string; summary: string; body: string; published_at: string; active: number };
export type User = { id: number; username: string; display_name: string; role: 'owner' | 'admin'; status: 'pending' | 'approved' | 'deleted'; created_at: string; approved_at: string | null };

const require = createRequire(import.meta.url);
let database: import('better-sqlite3').Database | null = null;

function getDatabase(): import('better-sqlite3').Database {
  if (database) return database;
  const dataDirectory = join(process.cwd(), 'data');
  mkdirSync(dataDirectory, { recursive: true });
  const BetterSqlite3 = require('better-sqlite3') as typeof import('better-sqlite3');
  database = new BetterSqlite3(join(dataDirectory, 'prevesuy.db'));
  database.pragma('journal_mode = WAL');
  return database;
}

const nationalSeed: NationalStat[] = [
  { year: 2015, cases: 643, rate: 18.55 }, { year: 2016, cases: 715, rate: 20.54 },
  { year: 2017, cases: 688, rate: 19.7 }, { year: 2018, cases: 710, rate: 20.25 },
  { year: 2019, cases: 723, rate: 20.55 }, { year: 2020, cases: 718, rate: 20.3 },
  { year: 2021, cases: 765, rate: null }, { year: 2022, cases: 823, rate: 23.2 },
  { year: 2023, cases: 763, rate: 21.39 }, { year: 2024, cases: 764, rate: 21.35 },
  { year: 2025, cases: 668, rate: 19.16 },
];

const departmentCases: Record<string, Record<number, number>> = {
  'Montevideo': { 2021: 243, 2022: 260, 2023: 237, 2024: 247 }, 'Artigas': { 2021: 8, 2022: 19, 2023: 23, 2024: 20 },
  'Canelones': { 2021: 119, 2022: 128, 2023: 104, 2024: 126 }, 'Cerro Largo': { 2021: 25, 2022: 26, 2023: 23, 2024: 20 },
  'Colonia': { 2021: 34, 2022: 42, 2023: 39, 2024: 32 }, 'Durazno': { 2021: 16, 2022: 19, 2023: 21, 2024: 17 },
  'Flores': { 2021: 9, 2022: 9, 2023: 2, 2024: 8 }, 'Florida': { 2021: 14, 2022: 13, 2023: 14, 2024: 18 },
  'Lavalleja': { 2021: 21, 2022: 23, 2023: 23, 2024: 14 }, 'Maldonado': { 2021: 45, 2022: 63, 2023: 45, 2024: 41 },
  'Paysandú': { 2021: 29, 2022: 27, 2023: 45, 2024: 26 }, 'Río Negro': { 2021: 11, 2022: 16, 2023: 16, 2024: 21 },
  'Rivera': { 2021: 20, 2022: 24, 2023: 24, 2024: 25 }, 'Rocha': { 2021: 33, 2022: 23, 2023: 28, 2024: 26 },
  'Salto': { 2021: 29, 2022: 32, 2023: 31, 2024: 28 }, 'San José': { 2021: 29, 2022: 30, 2023: 33, 2024: 32 },
  'Soriano': { 2021: 23, 2022: 27, 2023: 13, 2024: 18 }, 'Tacuarembó': { 2021: 28, 2022: 23, 2023: 26, 2024: 25 },
  'Treinta y Tres': { 2021: 27, 2022: 19, 2023: 16, 2024: 19 },
};

const departmentRates: Record<string, Record<number, number>> = {
  'Artigas': { 2015: 13.29, 2016: 4 }, 'Canelones': { 2015: 16.59, 2016: 21.25 }, 'Cerro Largo': { 2015: 23.47, 2016: 21.22 },
  'Colonia': { 2015: 22.46, 2016: 27.01 }, 'Durazno': { 2015: 27.12, 2016: 27.12 }, 'Flores': { 2015: 18.86, 2016: 11.32 },
  'Florida': { 2015: 18.76, 2016: 20.2 }, 'Lavalleja': { 2015: 23.53, 2016: 23.6 }, 'Maldonado': { 2015: 19.73, 2016: 25.94 },
  'Montevideo': { 2015: 15.51, 2016: 15.94 }, 'Paysandú': { 2015: 11.82, 2016: 26.09 }, 'Río Negro': { 2015: 17.5, 2016: 12.19 },
  'Rivera': { 2015: 10.21, 2016: 9.25 }, 'Rocha': { 2015: 32.5, 2016: 27.06 }, 'Salto': { 2015: 22.86, 2016: 12.9 },
  'San José': { 2015: 22.85, 2016: 30.52 }, 'Soriano': { 2015: 22.56, 2016: 32.09 }, 'Tacuarembó': { 2015: 13.96, 2016: 25.78 },
  'Treinta y Tres': { 2015: 31.66, 2016: 25.73 },
};

const contentSeed = [
  ['risk', 'Desesperanza persistente', 'Sentir que nada puede mejorar o que no hay salida.', 1],
  ['risk', 'Aislamiento o pérdida reciente', 'Alejamiento de vínculos, duelos, rupturas o cambios bruscos.', 2],
  ['risk', 'Cambios intensos en el ánimo', 'Tristeza profunda, ansiedad, irritabilidad o agotamiento sostenido.', 3],
  ['risk', 'Antecedentes de crisis', 'Intentos previos, autolesiones o situaciones de sufrimiento psíquico.', 4],
  ['risk', 'Consumo problemático', 'El alcohol u otras sustancias pueden aumentar la impulsividad y el riesgo.', 5],
  ['protective', 'Una persona de confianza', 'Alguien que escucha, acompaña y ayuda a pedir apoyo.', 1],
  ['protective', 'Acceso a atención', 'Contacto con un equipo de salud o servicio de orientación.', 2],
  ['protective', 'Redes y pertenencia', 'Vínculos, comunidad, estudio, trabajo o espacios significativos.', 3],
  ['protective', 'Habilidades para afrontar', 'Recursos para regular emociones y atravesar momentos difíciles.', 4],
  ['response', 'Preguntá', 'Hablá de forma directa y tranquila sobre cómo se siente. Preguntar no aumenta el riesgo.', 1],
  ['response', 'Quedate cerca', 'Escuchá sin juzgar y, si hay peligro inmediato, no dejes sola a la persona.', 2],
  ['response', 'Conectá ayuda', 'Contactá a la Línea Vida, a un servicio de salud o a emergencias.', 3],
] as const;

const resourceSeed = [
  ['Línea Vida', '0800 0767', 'Atención y escucha las 24 horas. Gratuita en todo Uruguay.', 'urgent'],
  ['Línea Vida celular', '*0767', 'Acceso desde celulares en todo el país.', 'urgent'],
  ['Emergencias', '911', 'Para situaciones de riesgo inmediato.', 'urgent'],
] as const;

export function initializeDatabase(): void {
  const database = getDatabase();
  database.exec(`
    CREATE TABLE IF NOT EXISTS national_stats (year INTEGER PRIMARY KEY, cases INTEGER NOT NULL, rate REAL);
    CREATE TABLE IF NOT EXISTS department_stats (department TEXT NOT NULL, year INTEGER NOT NULL, cases INTEGER, rate REAL, PRIMARY KEY (department, year));
    CREATE TABLE IF NOT EXISTS content_items (id INTEGER PRIMARY KEY AUTOINCREMENT, section TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, sort_order INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE IF NOT EXISTS resources (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, phone TEXT NOT NULL, description TEXT NOT NULL, priority TEXT NOT NULL DEFAULT 'normal', active INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE IF NOT EXISTS news_items (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, summary TEXT NOT NULL, body TEXT NOT NULL, published_at TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, display_name TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'admin', status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
  `);
  const userColumns = database.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
  if (!userColumns.some((column) => column.name === 'approved_at')) database.exec('ALTER TABLE users ADD COLUMN approved_at TEXT');
  const owner = database.prepare('SELECT id FROM users WHERE role = ? LIMIT 1').get('owner');
  if (!owner) database.prepare('INSERT INTO users (username, password_hash, display_name, role, status) VALUES (?, ?, ?, ?, ?)').run('owner', bcrypt.hashSync('PreveSUy-owner-2026!', 12), 'Owner PreveSUy', 'owner', 'approved');
  if ((database.prepare('SELECT COUNT(*) as count FROM national_stats').get() as { count: number }).count === 0) {
    const insert = database.prepare('INSERT INTO national_stats (year, cases, rate) VALUES (?, ?, ?)');
    database.transaction(() => nationalSeed.forEach((row) => insert.run(row.year, row.cases, row.rate)))();
  }
  if ((database.prepare('SELECT COUNT(*) as count FROM department_stats').get() as { count: number }).count === 0) {
    const insert = database.prepare('INSERT INTO department_stats (department, year, cases, rate) VALUES (?, ?, ?, ?)');
    database.transaction(() => {
      Object.entries(departmentCases).forEach(([department, years]) => Object.entries(years).forEach(([year, cases]) => insert.run(department, Number(year), cases, null)));
      Object.entries(departmentRates).forEach(([department, years]) => Object.entries(years).forEach(([year, rate]) => insert.run(department, Number(year), null, rate)));
    })();
  }
  if ((database.prepare('SELECT COUNT(*) as count FROM content_items').get() as { count: number }).count === 0) {
    const insert = database.prepare('INSERT INTO content_items (section, title, body, sort_order) VALUES (?, ?, ?, ?)');
    database.transaction(() => contentSeed.forEach((row) => insert.run(...row)))();
  }
  if ((database.prepare('SELECT COUNT(*) as count FROM resources').get() as { count: number }).count === 0) {
    const insert = database.prepare('INSERT INTO resources (name, phone, description, priority) VALUES (?, ?, ?, ?)');
    database.transaction(() => resourceSeed.forEach((row) => insert.run(...row)))();
  }
}

export function getPublicData() {
  initializeDatabase();
  const database = getDatabase();
  return {
    national: database.prepare('SELECT year, cases, rate FROM national_stats ORDER BY year').all() as NationalStat[],
    departments: database.prepare(`SELECT department, year, cases, rate FROM department_stats ORDER BY year, department`).all() as DepartmentStat[],
    content: database.prepare('SELECT id, section, title, body, sort_order, active FROM content_items WHERE active = 1 ORDER BY section, sort_order').all() as ContentItem[],
    resources: database.prepare('SELECT id, name, phone, description, priority, active FROM resources WHERE active = 1 ORDER BY id').all() as Resource[],
    news: database.prepare('SELECT id, title, summary, body, published_at, active FROM news_items WHERE active = 1 ORDER BY published_at DESC, id DESC').all() as NewsItem[],
  };
}

export function getAdminData() { return getPublicData(); }

export function upsertNationalStat(stat: NationalStat): void {
  initializeDatabase();
  const database = getDatabase();
  database.prepare('INSERT INTO national_stats (year, cases, rate) VALUES (?, ?, ?) ON CONFLICT(year) DO UPDATE SET cases=excluded.cases, rate=excluded.rate').run(stat.year, stat.cases, stat.rate);
}

export function upsertDepartmentStat(stat: DepartmentStat): void {
  initializeDatabase();
  const database = getDatabase();
  database.prepare('INSERT INTO department_stats (department, year, cases, rate) VALUES (?, ?, ?, ?) ON CONFLICT(department, year) DO UPDATE SET cases=excluded.cases, rate=excluded.rate').run(stat.department, stat.year, stat.cases, stat.rate);
}

export function deleteNationalStat(year: number): void {
  initializeDatabase();
  getDatabase().prepare('DELETE FROM national_stats WHERE year = ?').run(year);
}

export function deleteDepartmentStat(department: string, year: number): void {
  initializeDatabase();
  getDatabase().prepare('DELETE FROM department_stats WHERE department = ? AND year = ?').run(department, year);
}

export function insertContent(section: string, title: string, body: string, sortOrder: number): void {
  initializeDatabase();
  getDatabase().prepare('INSERT INTO content_items (section, title, body, sort_order) VALUES (?, ?, ?, ?)').run(section, title, body, sortOrder);
}

export function updateContent(id: number, title: string, body: string, active = 1): void {
  initializeDatabase();
  const database = getDatabase();
  database.prepare('UPDATE content_items SET title = ?, body = ?, active = ? WHERE id = ?').run(title, body, active, id);
}

export function deleteContent(id: number): void {
  initializeDatabase();
  getDatabase().prepare('DELETE FROM content_items WHERE id = ?').run(id);
}

export function insertResource(name: string, phone: string, description: string, priority: string): void {
  initializeDatabase();
  getDatabase().prepare('INSERT INTO resources (name, phone, description, priority) VALUES (?, ?, ?, ?)').run(name, phone, description, priority);
}

export function updateResource(id: number, name: string, phone: string, description: string, priority: string, active = 1): void {
  initializeDatabase();
  const database = getDatabase();
  database.prepare('UPDATE resources SET name = ?, phone = ?, description = ?, priority = ? WHERE id = ?').run(name, phone, description, priority, active, id);
}

export function deleteResource(id: number): void {
  initializeDatabase();
  getDatabase().prepare('DELETE FROM resources WHERE id = ?').run(id);
}

export function insertNews(title: string, summary: string, body: string, publishedAt: string): void {
  initializeDatabase();
  getDatabase().prepare('INSERT INTO news_items (title, summary, body, published_at) VALUES (?, ?, ?, ?)').run(title, summary, body, publishedAt);
}

export function updateNews(id: number, title: string, summary: string, body: string, publishedAt: string, active = 1): void {
  initializeDatabase();
  getDatabase().prepare('UPDATE news_items SET title = ?, summary = ?, body = ?, published_at = ?, active = ? WHERE id = ?').run(title, summary, body, publishedAt, active, id);
}

export function deleteNews(id: number): void {
  initializeDatabase();
  getDatabase().prepare('DELETE FROM news_items WHERE id = ?').run(id);
}

export function createUser(username: string, passwordHash: string, displayName: string): void {
  initializeDatabase();
  getDatabase().prepare('INSERT INTO users (username, password_hash, display_name) VALUES (?, ?, ?)').run(username, passwordHash, displayName);
}

export function findUser(username: string): (User & { password_hash: string }) | undefined {
  initializeDatabase();
  return getDatabase().prepare('SELECT id, username, password_hash, display_name, role, status, created_at, approved_at FROM users WHERE username = ?').get(username) as (User & { password_hash: string }) | undefined;
}

export function listUsers(status?: string, page = 1, pageSize = 10): { users: User[]; total: number; page: number; pageSize: number } {
  initializeDatabase();
  const database = getDatabase();
  const validStatus = status && ['pending', 'approved', 'deleted'].includes(status) ? status : undefined;
  const where = validStatus ? 'WHERE status = ?' : '';
  const params = validStatus ? [validStatus] : [];
  const total = (database.prepare(`SELECT COUNT(*) AS count FROM users ${where}`).get(...params) as { count: number }).count;
  const offset = Math.max(0, (page - 1) * pageSize);
  const users = database.prepare(`SELECT id, username, display_name, role, status, created_at, approved_at FROM users ${where} ORDER BY approved_at DESC NULLS LAST, created_at DESC LIMIT ? OFFSET ?`).all(...params, pageSize, offset) as User[];
  return { users, total, page, pageSize };
}

export function updateUserStatus(id: number, status: 'approved' | 'deleted'): void {
  initializeDatabase();
  getDatabase().prepare(`UPDATE users SET status = ?, approved_at = CASE WHEN ? = 'approved' THEN CURRENT_TIMESTAMP ELSE approved_at END WHERE id = ? AND role = ?`).run(status, status, id, 'admin');
}

export function bulkUpsert(national: NationalStat[], departments: DepartmentStat[]): void {
  initializeDatabase();
  const database = getDatabase();
  const saveNational = database.prepare('INSERT INTO national_stats (year, cases, rate) VALUES (?, ?, ?) ON CONFLICT(year) DO UPDATE SET cases=excluded.cases, rate=excluded.rate');
  const saveDepartment = database.prepare('INSERT INTO department_stats (department, year, cases, rate) VALUES (?, ?, ?, ?) ON CONFLICT(department, year) DO UPDATE SET cases=excluded.cases, rate=excluded.rate');
  database.transaction(() => {
    national.forEach((row) => saveNational.run(row.year, row.cases, row.rate));
    departments.forEach((row) => saveDepartment.run(row.department, row.year, row.cases, row.rate));
  })();
}
