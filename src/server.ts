import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { join } from 'node:path';
import bcrypt from 'bcryptjs';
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
  findUserById,
  listUsers,
  updateUserStatus,
  type User,
} from './server/database';
import { createToken, readToken } from './server/session';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
const angularApp = new AngularNodeAppEngine();

app.use(express.json({ limit: '100kb' }));

// Las respuestas de la API nunca se guardan en caché (datos de administración y sesiones).
app.use('/api', (_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });

app.get('/api/public-data', async (_req, res) => {
  res.json(await getPublicData());
});

app.post('/api/auth/register', async (req, res) => {
  const { username, password, displayName } = req.body as { username?: string; password?: string; displayName?: string };
  if (!username?.trim() || !password || password.length < 10 || !displayName?.trim()) { res.status(400).json({ message: 'Completá usuario, nombre y una contraseña de al menos 10 caracteres.' }); return; }
  try { await createUser(username.trim().toLowerCase(), bcrypt.hashSync(password, 12), displayName.trim()); res.status(201).json({ message: 'Registro enviado. Un owner debe aprobar tu cuenta.' }); } catch { res.status(409).json({ message: 'Ese usuario ya existe.' }); }
});

app.post('/api/auth/login', async (req, res) => {
  const { username, password } = req.body as { username?: string; password?: string };
  const user = username ? await findUser(username.trim().toLowerCase()) : undefined;
  if (!user || !password || !bcrypt.compareSync(password, user.password_hash)) { res.status(401).json({ message: 'Usuario o contraseña incorrectos.' }); return; }
  if (user.status !== 'approved') { res.status(403).json({ message: user.status === 'pending' ? 'Tu cuenta está pendiente de aprobación.' : 'Tu cuenta no está habilitada.' }); return; }
  res.json({ token: createToken(user.id), user: publicUser(user) });
});

app.get('/api/auth/me', async (req, res) => {
  const user = await getSession(req);
  if (!user) { res.status(401).json({ message: 'Sesión no válida.' }); return; }
  res.json({ user: publicUser(user) });
});

// Las sesiones son tokens firmados sin estado en el servidor: cerrar sesión es descartar el token en el navegador.
app.post('/api/auth/logout', (_req, res) => { res.status(204).send(); });

app.get('/api/admin/data', async (req, res) => {
  if (!(await requireAdmin(req, res))) return;
  res.json(await getAdminData());
});

app.get('/api/owner/users', async (req, res) => {
  if (!(await requireOwner(req, res))) return;
  const status = typeof req.query['status'] === 'string' ? req.query['status'] : undefined;
  const page = Math.max(1, Number(req.query['page']) || 1);
  res.json(await listUsers(status, page, 10));
});
app.patch('/api/owner/users/:id', async (req, res) => {
  if (!(await requireOwner(req, res))) return;
  const status = req.body?.status;
  if (status !== 'approved' && status !== 'deleted') { res.status(400).json({ message: 'Estado inválido.' }); return; }
  await updateUserStatus(Number(req.params['id']), status);
  res.json({ ok: true });
});

app.post('/api/admin/national', async (req, res) => {
  if (!(await requireAdmin(req, res))) return;
  const { year, cases, rate } = req.body as { year?: number; cases?: number; rate?: number | null };
  if (!Number.isInteger(year) || (year as number) > new Date().getFullYear() || cases === undefined || !Number.isInteger(cases) || cases < 0 || (rate !== null && rate !== undefined && typeof rate !== 'number')) {
    res.status(400).json({ message: 'Los datos nacionales no son válidos.' });
    return;
  }
  await upsertNationalStat({ year: year as number, cases: cases as number, rate: rate ?? null });
  res.json({ ok: true, data: await getAdminData() });
});

app.post('/api/admin/department', async (req, res) => {
  if (!(await requireAdmin(req, res))) return;
  const { department, year, cases, rate } = req.body as { department?: string; year?: number; cases?: number | null; rate?: number | null };
  if (!department || !Number.isInteger(year) || (year as number) > new Date().getFullYear() || (cases !== null && cases !== undefined && !Number.isInteger(cases)) || (rate !== null && rate !== undefined && typeof rate !== 'number')) {
    res.status(400).json({ message: 'Los datos departamentales no son válidos.' });
    return;
  }
  await upsertDepartmentStat({ department, year: year as number, cases: cases ?? null, rate: rate ?? null });
  res.json({ ok: true, data: await getAdminData() });
});

app.delete('/api/admin/national/:year', async (req, res) => {
  if (!(await requireAdmin(req, res))) return;
  await deleteNationalStat(Number(req.params['year']));
  res.json({ ok: true, data: await getAdminData() });
});

app.post('/api/admin/bulk', async (req, res) => {
  if (!(await requireAdmin(req, res))) return;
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
  await bulkUpsert(national as Parameters<typeof bulkUpsert>[0], departments as Parameters<typeof bulkUpsert>[1]);
  res.json({ ok: true, data: await getAdminData() });
});

app.delete('/api/admin/department/:department/:year', async (req, res) => {
  if (!(await requireAdmin(req, res))) return;
  await deleteDepartmentStat(decodeURIComponent(req.params['department']), Number(req.params['year']));
  res.json({ ok: true, data: await getAdminData() });
});

app.post('/api/admin/content', async (req, res) => {
  if (!(await requireAdmin(req, res))) return;
  const { section, title, body, sortOrder } = req.body as { section?: string; title?: string; body?: string; sortOrder?: number };
  if (!section?.trim() || !title?.trim() || !body?.trim()) {
    res.status(400).json({ message: 'El contenido no es válido.' });
    return;
  }
  await insertContent(section.trim(), title.trim(), body.trim(), Number.isInteger(sortOrder) ? sortOrder as number : 1);
  res.json({ ok: true, data: await getAdminData() });
});

app.put('/api/admin/content/:id', async (req, res) => {
  if (!(await requireAdmin(req, res))) return;
  const id = Number(req.params['id']);
  const { title, body, active } = req.body as { title?: string; body?: string; active?: number };
  if (!Number.isInteger(id) || !title?.trim() || !body?.trim()) {
    res.status(400).json({ message: 'El contenido no es válido.' });
    return;
  }
  await updateContent(id, title.trim(), body.trim(), active === 0 ? 0 : 1);
  res.json({ ok: true, data: await getAdminData() });
});

app.delete('/api/admin/content/:id', async (req, res) => {
  if (!(await requireAdmin(req, res))) return;
  await deleteContent(Number(req.params['id']));
  res.json({ ok: true, data: await getAdminData() });
});

app.post('/api/admin/resources', async (req, res) => {
  if (!(await requireAdmin(req, res))) return;
  const { name, phone, description, priority } = req.body as { name?: string; phone?: string; description?: string; priority?: string };
  if (!name?.trim() || !phone?.trim() || !description?.trim()) {
    res.status(400).json({ message: 'El recurso no es válido.' });
    return;
  }
  await insertResource(name.trim(), phone.trim(), description.trim(), priority || 'normal');
  res.json({ ok: true, data: await getAdminData() });
});

app.put('/api/admin/resources/:id', async (req, res) => {
  if (!(await requireAdmin(req, res))) return;
  const id = Number(req.params['id']);
  const { name, phone, description, priority, active } = req.body as { name?: string; phone?: string; description?: string; priority?: string; active?: number };
  if (!Number.isInteger(id) || !name?.trim() || !phone?.trim() || !description?.trim()) {
    res.status(400).json({ message: 'El recurso no es válido.' });
    return;
  }
  await updateResource(id, name.trim(), phone.trim(), description.trim(), priority || 'normal', active === 0 ? 0 : 1);
  res.json({ ok: true, data: await getAdminData() });
});

app.delete('/api/admin/resources/:id', async (req, res) => {
  if (!(await requireAdmin(req, res))) return;
  await deleteResource(Number(req.params['id']));
  res.json({ ok: true, data: await getAdminData() });
});

app.post('/api/admin/news', async (req, res) => {
  if (!(await requireAdmin(req, res))) return;
  const news = readNews(req.body);
  if (!news) { res.status(400).json({ message: 'La noticia no es válida. Revisá título, resumen, texto y fecha.' }); return; }
  await insertNews(news.title, news.summary, news.body, news.publishedAt);
  res.json({ ok: true, data: await getAdminData() });
});

app.put('/api/admin/news/:id', async (req, res) => {
  if (!(await requireAdmin(req, res))) return;
  const id = Number(req.params['id']);
  const news = readNews(req.body);
  if (!Number.isInteger(id) || !news) { res.status(400).json({ message: 'La noticia no es válida. Revisá título, resumen, texto y fecha.' }); return; }
  await updateNews(id, news.title, news.summary, news.body, news.publishedAt, req.body?.active === 0 ? 0 : 1);
  res.json({ ok: true, data: await getAdminData() });
});

app.delete('/api/admin/news/:id', async (req, res) => {
  if (!(await requireAdmin(req, res))) return;
  await deleteNews(Number(req.params['id']));
  res.json({ ok: true, data: await getAdminData() });
});

// Manejo de errores de la API: respuesta JSON genérica, sin filtrar detalles internos.
app.use('/api', (error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(error);
  const status = (error as { status?: number })?.status;
  const clientError = typeof status === 'number' && status >= 400 && status < 500;
  res.status(clientError ? status : 500).json({ message: clientError ? 'Solicitud no válida.' : 'Error interno del servidor.' });
});

function bearerToken(req: express.Request): string | undefined { const header = req.header('authorization'); return header?.startsWith('Bearer ') ? header.slice(7) : undefined; }
/** Usuario de la sesión, releído de la base de datos: si lo borran o lo deshabilitan, pierde el acceso de inmediato. */
async function getSession(req: express.Request): Promise<User | undefined> {
  const token = bearerToken(req);
  const userId = token ? readToken(token) : undefined;
  const user = userId ? await findUserById(userId) : undefined;
  return user?.status === 'approved' ? user : undefined;
}
async function requireAdmin(req: express.Request, res: express.Response): Promise<boolean> { const user = await getSession(req); if (user && (user.role === 'admin' || user.role === 'owner')) return true; res.status(401).json({ message: 'Debés iniciar sesión.' }); return false; }
async function requireOwner(req: express.Request, res: express.Response): Promise<boolean> { const user = await getSession(req); if (user?.role === 'owner') return true; res.status(403).json({ message: 'Solo el owner puede realizar esta acción.' }); return false; }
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
  initializeDatabase().catch((error) => console.error('No se pudo inicializar la base de datos:', error));
  app.listen(port, (error) => {
    if (error) {
      throw error;
    }

    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

/**
 * Request handler used by the Angular CLI (for dev-server and during build), Vercel (api/index.mjs) or Firebase Cloud Functions.
 */
export const reqHandler = createNodeRequestHandler(app);
