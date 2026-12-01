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
  insertImage,
  getImage,
  imageExists,
  setNewsImage,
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
  type NewsInput,
  type User,
} from './server/database';
import { createToken, readToken } from './server/session';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
const angularApp = new AngularNodeAppEngine();

// La subida de imágenes admite cuerpos más grandes; este parser debe ir antes del general.
app.use('/api/admin/images', express.json({ limit: '2mb' }));
app.use(express.json({ limit: '100kb' }));

// Las respuestas de la API nunca se guardan en caché (datos de administración y sesiones).
app.use('/api', (_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });

app.get('/api/public-data', async (_req, res) => {
  res.json(await getPublicData());
});

const IMAGE_TYPES = new Map<string, (bytes: Buffer) => boolean>([
  ['image/jpeg', (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  ['image/png', (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))],
  ['image/webp', (b) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP'],
]);
const IMAGE_MAX_BYTES = 1_200_000;

app.get('/api/images/:id', async (req, res) => {
  const id = Number(req.params['id']);
  const image = Number.isInteger(id) ? await getImage(id) : undefined;
  if (!image) { res.status(404).json({ message: 'Imagen no encontrada.' }); return; }
  res.setHeader('Content-Type', image.mime);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'");
  res.setHeader('Cache-Control', 'public, max-age=31536000, s-maxage=31536000, immutable');
  res.send(Buffer.from(image.data, 'base64'));
});

app.post('/api/admin/images', async (req, res) => {
  if (!(await requireAdmin(req, res))) return;
  const { mime, data } = req.body as { mime?: string; data?: string };
  const check = typeof mime === 'string' ? IMAGE_TYPES.get(mime) : undefined;
  if (!check || typeof data !== 'string' || data.length > 1_700_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) { res.status(400).json({ message: 'La imagen debe ser JPG, PNG o WebP.' }); return; }
  const bytes = Buffer.from(data, 'base64');
  if (bytes.length === 0 || bytes.length > IMAGE_MAX_BYTES) { res.status(413).json({ message: 'La imagen es demasiado grande (máximo 1,2 MB).' }); return; }
  if (!check(bytes)) { res.status(400).json({ message: 'El archivo no es una imagen válida.' }); return; }
  const id = await insertImage(mime as string, data);
  res.status(201).json({ id, url: `/api/images/${id}` });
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

const CONTENT_SECTIONS = ['risk', 'protective', 'response', 'myth', 'talk_do', 'talk_avoid', 'source', 'note', 'date'];

app.post('/api/admin/content', async (req, res) => {
  if (!(await requireAdmin(req, res))) return;
  const { section, title, body, url } = req.body as { section?: string; title?: string; body?: string; url?: string | null };
  const link = cleanUrl(url);
  if (!section || !CONTENT_SECTIONS.includes(section) || !title?.trim() || !body?.trim() || title.length > 300 || body.length > 2000 || link === undefined) {
    res.status(400).json({ message: 'El contenido no es válido. Revisá la sección, el texto y el enlace (debe empezar con http:// o https://).' });
    return;
  }
  await insertContent(section, title.trim(), body.trim(), link);
  res.json({ ok: true, data: await getAdminData() });
});

app.put('/api/admin/content/:id', async (req, res) => {
  if (!(await requireAdmin(req, res))) return;
  const id = Number(req.params['id']);
  const { title, body, active, url } = req.body as { title?: string; body?: string; active?: number; url?: string | null };
  const link = cleanUrl(url);
  if (!Number.isInteger(id) || !title?.trim() || !body?.trim() || title.length > 300 || body.length > 2000 || link === undefined) {
    res.status(400).json({ message: 'El contenido no es válido. Revisá el texto y el enlace (debe empezar con http:// o https://).' });
    return;
  }
  await updateContent(id, title.trim(), body.trim(), active === 0 ? 0 : 1, link);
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

const NEWS_ERROR = 'La noticia no es válida. Revisá título, resumen, fecha y el enlace de la fuente (debe empezar con http:// o https://). Sin enlace a una fuente, el texto es obligatorio.';

app.post('/api/admin/news', async (req, res) => {
  if (!(await requireAdmin(req, res))) return;
  const news = readNews(req.body);
  if (!news) { res.status(400).json({ message: NEWS_ERROR }); return; }
  const imageId = Number.isInteger(req.body?.imageId) ? Number(req.body.imageId) : null;
  if (imageId !== null && !(await imageExists(imageId))) { res.status(400).json({ message: 'La imagen subida ya no existe. Volvé a cargarla.' }); return; }
  if (imageId !== null && !news.imageAlt) { res.status(400).json({ message: 'Agregá una descripción breve de la imagen para lectores de pantalla.' }); return; }
  await insertNews(news, imageId);
  res.json({ ok: true, data: await getAdminData() });
});

app.put('/api/admin/news/:id', async (req, res) => {
  if (!(await requireAdmin(req, res))) return;
  const id = Number(req.params['id']);
  const news = readNews(req.body);
  if (!Number.isInteger(id) || !news) { res.status(400).json({ message: NEWS_ERROR }); return; }
  await updateNews(id, news, req.body?.active === 0 ? 0 : 1);
  res.json({ ok: true, data: await getAdminData() });
});

// Cambia o quita la imagen de una noticia ya publicada.
app.patch('/api/admin/news/:id/image', async (req, res) => {
  if (!(await requireAdmin(req, res))) return;
  const id = Number(req.params['id']);
  const imageId = req.body?.imageId === null ? null : Number(req.body?.imageId);
  const imageAlt = typeof req.body?.imageAlt === 'string' ? req.body.imageAlt.trim().slice(0, 200) : '';
  if (!Number.isInteger(id) || (imageId !== null && !Number.isInteger(imageId))) { res.status(400).json({ message: 'Solicitud no válida.' }); return; }
  if (imageId !== null && !(await imageExists(imageId))) { res.status(400).json({ message: 'La imagen subida ya no existe. Volvé a cargarla.' }); return; }
  if (imageId !== null && !imageAlt) { res.status(400).json({ message: 'Agregá una descripción breve de la imagen para lectores de pantalla.' }); return; }
  await setNewsImage(id, imageId, imageAlt || null);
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
/** Devuelve la URL normalizada, null si está vacía, o undefined si no es una dirección http(s) válida. */
function cleanUrl(value: unknown): string | null | undefined {
  if (value === undefined || value === null || (typeof value === 'string' && !value.trim())) return null;
  if (typeof value !== 'string' || value.length > 500) return undefined;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}
function readNews(body: { title?: string; summary?: string; body?: string; publishedAt?: string; sourceName?: string; sourceUrl?: string; imageAlt?: string }): NewsInput | null {
  const title = body?.title?.trim() ?? '';
  const summary = body?.summary?.trim() ?? '';
  const text = body?.body?.trim() ?? '';
  const publishedAt = body?.publishedAt?.trim() ?? '';
  const sourceName = body?.sourceName?.trim() || null;
  const sourceUrl = cleanUrl(body?.sourceUrl);
  const imageAlt = body?.imageAlt?.trim() || null;
  if (!title || title.length > 180 || !summary || summary.length > 500 || text.length > 5000 || !/^\d{4}-\d{2}-\d{2}$/.test(publishedAt) || Number.isNaN(Date.parse(publishedAt))) return null;
  if (sourceUrl === undefined || (sourceName?.length ?? 0) > 120 || (imageAlt?.length ?? 0) > 200) return null;
  if (!text && !sourceUrl) return null;
  return { title, summary, body: text, publishedAt, sourceName, sourceUrl, imageAlt };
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
