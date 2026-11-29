import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { join } from 'node:path';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import {
  getAdminData,
  getPublicData,
  initializeDatabase,
  deleteContent,
  deleteDepartmentStat,
  deleteNationalStat,
  deleteResource,
  deleteNews,
  insertNews,
  updateNews,
  bulkUpsert,
  insertContent,
  insertResource,
  updateContent,
  updateResource,
  upsertDepartmentStat,
  upsertNationalStat,
  createUser,
  findUser,
  listUsers,
  updateUserStatus,
} from './server/database';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
const angularApp = new AngularNodeAppEngine();
const sessions = new Map<string, { userId: number; role: 'owner' | 'admin'; username: string }>();

app.use(express.json({ limit: '100kb' }));

app.get('/api/public-data', (_req, res) => {
  res.json(getPublicData());
});

app.post('/api/auth/register', (req, res) => {
  const { username, password, displayName } = req.body as { username?: string; password?: string; displayName?: string };
  if (!username?.trim() || !password || password.length < 10 || !displayName?.trim()) { res.status(400).json({ message: 'Completá usuario, nombre y una contraseña de al menos 10 caracteres.' }); return; }
  try { createUser(username.trim().toLowerCase(), bcrypt.hashSync(password, 12), displayName.trim()); res.status(201).json({ message: 'Registro enviado. Un owner debe aprobar tu cuenta.' }); } catch { res.status(409).json({ message: 'Ese usuario ya existe.' }); }
});

app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body as { username?: string; password?: string };
  const user = username ? findUser(username.trim().toLowerCase()) : undefined;
  if (!user || !password || !bcrypt.compareSync(password, user.password_hash)) { res.status(401).json({ message: 'Usuario o contraseña incorrectos.' }); return; }
  if (user.status !== 'approved') { res.status(403).json({ message: user.status === 'pending' ? 'Tu cuenta está pendiente de aprobación.' : 'Tu cuenta no está habilitada.' }); return; }
  const token = randomBytes(32).toString('hex'); sessions.set(token, { userId: user.id, role: user.role, username: user.username });
  res.json({ token, user: publicUser(user) });
});

app.get('/api/auth/me', (req, res) => {
  const session = getSession(req);
  if (!session) { res.status(401).json({ message: 'Sesión no válida.' }); return; }
  const user = findUser(session.username);
  if (!user) { res.status(401).json({ message: 'Usuario no encontrado.' }); return; }
  res.json({ user: publicUser(user) });
});

app.post('/api/auth/logout', (req, res) => { const token = bearerToken(req); if (token) sessions.delete(token); res.status(204).send(); });

app.get('/api/admin/data', (req, res) => {
  if (!requireAdmin(req, res)) return;
  res.json(getAdminData());
});

app.get('/api/owner/users', (req, res) => {
  if (!requireOwner(req, res)) return;
  const status = typeof req.query['status'] === 'string' ? req.query['status'] : undefined;
  const page = Math.max(1, Number(req.query['page']) || 1);
  res.json(listUsers(status, page, 10));
});
app.patch('/api/owner/users/:id', (req, res) => {
  if (!requireOwner(req, res)) return;
  const status = req.body?.status;
  if (status !== 'approved' && status !== 'deleted') { res.status(400).json({ message: 'Estado inválido.' }); return; }
  updateUserStatus(Number(req.params['id']), status);
  res.json({ ok: true });
});

app.post('/api/admin/national', (req, res) => {
  if (!requireAdmin(req, res)) return;
  const { year, cases, rate } = req.body as { year?: number; cases?: number; rate?: number | null };
  if (!Number.isInteger(year) || (year as number) > new Date().getFullYear() || cases === undefined || !Number.isInteger(cases) || cases < 0 || (rate !== null && rate !== undefined && typeof rate !== 'number')) {
    res.status(400).json({ message: 'Los datos nacionales no son válidos.' });
    return;
  }
  upsertNationalStat({ year: year as number, cases: cases as number, rate: rate ?? null });
  res.json({ ok: true, data: getAdminData() });
});

app.post('/api/admin/department', (req, res) => {
  if (!requireAdmin(req, res)) return;
  const { department, year, cases, rate } = req.body as { department?: string; year?: number; cases?: number | null; rate?: number | null };
  if (!department || !Number.isInteger(year) || (year as number) > new Date().getFullYear() || (cases !== null && cases !== undefined && !Number.isInteger(cases)) || (rate !== null && rate !== undefined && typeof rate !== 'number')) {
    res.status(400).json({ message: 'Los datos departamentales no son válidos.' });
    return;
  }
  upsertDepartmentStat({ department, year: year as number, cases: cases ?? null, rate: rate ?? null });
  res.json({ ok: true, data: getAdminData() });
});

app.delete('/api/admin/national/:year', (req, res) => {
  if (!requireAdmin(req, res)) return;
  deleteNationalStat(Number(req.params['year']));
  res.json({ ok: true, data: getAdminData() });
});

app.post('/api/admin/bulk', (req, res) => {
  if (!requireAdmin(req, res)) return;
  const { national, departments } = req.body as { national?: unknown; departments?: unknown };
  if (!Array.isArray(national) || !Array.isArray(departments)) {
    res.status(400).json({ message: 'La carga masiva debe contener listas válidas.' });
    return;
  }
  const currentYear = new Date().getFullYear();
  if ([...(national as Array<{ year?: number }>), ...(departments as Array<{ year?: number }>)].some((row) => !Number.isInteger(row.year) || (row.year as number) > currentYear)) {
    res.status(400).json({ message: `No se permiten años posteriores a ${currentYear}.` });
    return;
  }
  bulkUpsert(national as Parameters<typeof bulkUpsert>[0], departments as Parameters<typeof bulkUpsert>[1]);
  res.json({ ok: true, data: getAdminData() });
});

app.delete('/api/admin/department/:department/:year', (req, res) => {
  if (!requireAdmin(req, res)) return;
  deleteDepartmentStat(decodeURIComponent(req.params['department']), Number(req.params['year']));
  res.json({ ok: true, data: getAdminData() });
});

app.post('/api/admin/content', (req, res) => {
  if (!requireAdmin(req, res)) return;
  const { section, title, body, sortOrder } = req.body as { section?: string; title?: string; body?: string; sortOrder?: number };
  if (!section?.trim() || !title?.trim() || !body?.trim()) {
    res.status(400).json({ message: 'El contenido no es válido.' });
    return;
  }
  insertContent(section.trim(), title.trim(), body.trim(), Number.isInteger(sortOrder) ? sortOrder as number : 1);
  res.json({ ok: true, data: getAdminData() });
});

app.put('/api/admin/content/:id', (req, res) => {
  if (!requireAdmin(req, res)) return;
  const id = Number(req.params['id']);
  const { title, body, active } = req.body as { title?: string; body?: string; active?: number };
  if (!Number.isInteger(id) || !title?.trim() || !body?.trim()) {
    res.status(400).json({ message: 'El contenido no es válido.' });
    return;
  }
  updateContent(id, title.trim(), body.trim(), active === 0 ? 0 : 1);
  res.json({ ok: true, data: getAdminData() });
});

app.delete('/api/admin/content/:id', (req, res) => {
  if (!requireAdmin(req, res)) return;
  deleteContent(Number(req.params['id']));
  res.json({ ok: true, data: getAdminData() });
});

app.post('/api/admin/resources', (req, res) => {
  if (!requireAdmin(req, res)) return;
  const { name, phone, description, priority } = req.body as { name?: string; phone?: string; description?: string; priority?: string };
  if (!name?.trim() || !phone?.trim() || !description?.trim()) {
    res.status(400).json({ message: 'El recurso no es válido.' });
    return;
  }
  insertResource(name.trim(), phone.trim(), description.trim(), priority || 'normal');
  res.json({ ok: true, data: getAdminData() });
});

app.put('/api/admin/resources/:id', (req, res) => {
  if (!requireAdmin(req, res)) return;
  const id = Number(req.params['id']);
  const { name, phone, description, priority, active } = req.body as { name?: string; phone?: string; description?: string; priority?: string; active?: number };
  if (!Number.isInteger(id) || !name?.trim() || !phone?.trim() || !description?.trim()) {
    res.status(400).json({ message: 'El recurso no es válido.' });
    return;
  }
  updateResource(id, name.trim(), phone.trim(), description.trim(), priority || 'normal', active === 0 ? 0 : 1);
  res.json({ ok: true, data: getAdminData() });
});

app.delete('/api/admin/resources/:id', (req, res) => {
  if (!requireAdmin(req, res)) return;
  deleteResource(Number(req.params['id']));
  res.json({ ok: true, data: getAdminData() });
});

app.post('/api/admin/news', (req, res) => {
  if (!requireAdmin(req, res)) return;
  const news = readNews(req.body);
  if (!news) { res.status(400).json({ message: 'La noticia no es válida. Revisá título, resumen, texto y fecha.' }); return; }
  insertNews(news.title, news.summary, news.body, news.publishedAt);
  res.json({ ok: true, data: getAdminData() });
});

app.put('/api/admin/news/:id', (req, res) => {
  if (!requireAdmin(req, res)) return;
  const id = Number(req.params['id']);
  const news = readNews(req.body);
  if (!Number.isInteger(id) || !news) { res.status(400).json({ message: 'La noticia no es válida. Revisá título, resumen, texto y fecha.' }); return; }
  updateNews(id, news.title, news.summary, news.body, news.publishedAt, req.body?.active === 0 ? 0 : 1);
  res.json({ ok: true, data: getAdminData() });
});

app.delete('/api/admin/news/:id', (req, res) => {
  if (!requireAdmin(req, res)) return;
  deleteNews(Number(req.params['id']));
  res.json({ ok: true, data: getAdminData() });
});

function bearerToken(req: express.Request): string | undefined { const header = req.header('authorization'); return header?.startsWith('Bearer ') ? header.slice(7) : undefined; }
function getSession(req: express.Request) { const token = bearerToken(req); return token ? sessions.get(token) : undefined; }
function requireAdmin(req: express.Request, res: express.Response): boolean { const session = getSession(req); if (session && (session.role === 'admin' || session.role === 'owner')) return true; res.status(401).json({ message: 'Debés iniciar sesión.' }); return false; }
function requireOwner(req: express.Request, res: express.Response): boolean { const session = getSession(req); if (session?.role === 'owner') return true; res.status(403).json({ message: 'Solo el owner puede realizar esta acción.' }); return false; }
function publicUser(user: { id: number; username: string; display_name: string; role: 'owner' | 'admin'; status: string; approved_at?: string | null }) { return { id: user.id, username: user.username, displayName: user.display_name, role: user.role, status: user.status, approvedAt: user.approved_at ?? null }; }
function readNews(body: { title?: string; summary?: string; body?: string; publishedAt?: string }): { title: string; summary: string; body: string; publishedAt: string } | null {
  const title = body?.title?.trim() ?? '';
  const summary = body?.summary?.trim() ?? '';
  const text = body?.body?.trim() ?? '';
  const publishedAt = body?.publishedAt?.trim() ?? '';
  if (!title || title.length > 180 || !summary || summary.length > 500 || !text || text.length > 5000 || !/^\d{4}-\d{2}-\d{2}$/.test(publishedAt) || Number.isNaN(Date.parse(publishedAt))) return null;
  return { title, summary, body: text, publishedAt };
}

/**
 * Example Express Rest API endpoints can be defined here.
 * Uncomment and define endpoints as necessary.
 *
 * Example:
 * ```ts
 * app.get('/api/{*splat}', (req, res) => {
 *   // Handle API request
 * });
 * ```
 */

/**
 * Serve static files from /browser
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then((response) => (response ? writeResponseToNodeResponse(response, res) : next()))
    .catch(next);
});

/**
 * Start the server if this module is the main entry point, or it is ran via PM2.
 * The server listens on the port defined by the `PORT` environment variable, or defaults to 4000.
 */
if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = process.env['PORT'] || 4000;
  initializeDatabase();
  app.listen(port, (error) => {
    if (error) {
      throw error;
    }

    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

/**
 * Request handler used by the Angular CLI (for dev-server and during build) or Firebase Cloud Functions.
 */
export const reqHandler = createNodeRequestHandler(app);
