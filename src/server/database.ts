import { createClient, type Client, type ResultSet } from '@libsql/client/web';
import bcrypt from 'bcryptjs';

export type NationalStat = { year: number; cases: number; rate: number | null };
export type DepartmentStat = { department: string; year: number; cases: number | null; rate: number | null };
export type ContentItem = { id: number; section: string; title: string; body: string; sort_order: number; active: number; url: string | null };
export type Resource = { id: number; name: string; phone: string; description: string; priority: string; active: number };
export type NewsItem = { id: number; title: string; summary: string; body: string; published_at: string; active: number; image_url: string | null; image_alt: string | null; source_name: string | null; source_url: string | null };
export type NewsInput = { title: string; summary: string; body: string; publishedAt: string; sourceName: string | null; sourceUrl: string | null; imageAlt: string | null };
export type User = { id: number; username: string; display_name: string; role: 'owner' | 'admin'; status: 'pending' | 'approved' | 'deleted'; created_at: string; approved_at: string | null };

type Arg = string | number | null;
type Statement = { sql: string; args: Arg[] };

/**
 * Base de datos en Turso (libSQL). Se usa el cliente "web" (solo HTTP), que no necesita
 * módulos nativos y funciona en las funciones serverless de Vercel.
 * Variables de entorno: TURSO_DATABASE_URL, TURSO_AUTH_TOKEN, OWNER_PASSWORD.
 */
let client: Client | null = null;
let ready: Promise<void> | null = null;

function getClient(): Client {
  if (client) return client;
  const url = process.env['TURSO_DATABASE_URL'];
  if (!url) throw new Error('Falta la variable de entorno TURSO_DATABASE_URL.');
  client = createClient({ url, authToken: process.env['TURSO_AUTH_TOKEN'] });
  return client;
}

const toRows = <T>(result: ResultSet): T[] => result.rows.map((row) => ({ ...row })) as unknown as T[];

async function all<T>(sql: string, args: Arg[] = []): Promise<T[]> {
  return toRows<T>(await getClient().execute({ sql, args }));
}

async function first<T>(sql: string, args: Arg[] = []): Promise<T | undefined> {
  return (await all<T>(sql, args))[0];
}

async function run(sql: string, args: Arg[] = []): Promise<void> {
  await getClient().execute({ sql, args });
}

/** Inserta una fila y devuelve su id. */
async function insert(sql: string, args: Arg[] = []): Promise<number> {
  const result = await getClient().execute({ sql, args });
  return Number(result.lastInsertRowid);
}

async function transaction(statements: Statement[]): Promise<void> {
  if (statements.length) await getClient().batch(statements, 'write');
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

/**
 * Contenido informativo adicional (se carga una sola vez; después se edita desde el panel).
 * Secciones: myth (título = mito, descripción = realidad), talk_do, talk_avoid, source, note, date.
 */
const contentSeedV2: ReadonlyArray<readonly [string, string, string, string | null]> = [
  ['myth', 'Hablar del suicidio le da la idea a la persona.', 'Preguntar con respeto y sin juzgar no provoca el acto. Muchas veces alivia y abre la puerta a pedir ayuda.', null],
  ['myth', 'Quien lo dice solo quiere llamar la atención.', 'Toda expresión de sufrimiento o de deseo de morir merece atención y se toma en serio.', null],
  ['myth', 'Si alguien lo decidió, nada puede detenerlo.', 'El deseo de morir suele aparecer en momentos de crisis y puede cambiar. El apoyo a tiempo salva vidas.', null],
  ['myth', 'Solo les pasa a personas con un trastorno mental.', 'Muchas personas con trastornos mentales no tienen conductas suicidas, y no todas las que las tienen padecen uno. Influyen muchos factores a la vez.', null],
  ['myth', 'Si la persona ya mejoró, dejó de estar en riesgo.', 'El riesgo puede persistir. Los días posteriores a una crisis o a una internación necesitan acompañamiento.', null],
  ['myth', 'El suicidio no se puede prevenir.', 'Se puede prevenir: el acceso a atención, las redes de apoyo y las personas capacitadas para escuchar reducen el riesgo.', null],
  ['myth', 'Es un tema solo para profesionales.', 'Cualquier persona puede ofrecer una primera ayuda: escuchar, quedarse cerca y conectar con servicios de salud.', null],
  ['talk_do', 'Elegí un lugar tranquilo', 'Buscá un momento sin apuros ni interrupciones para conversar.', null],
  ['talk_do', 'Preguntá directamente', 'Podés decir: «¿Estás pensando en hacerte daño o en quitarte la vida?». Preguntar con calma no aumenta el riesgo.', null],
  ['talk_do', 'Escuchá sin juzgar', 'Dejá que cuente lo que siente. No hace falta tener respuestas ni resolverlo todo.', null],
  ['talk_do', 'Reconocé su sufrimiento', 'Frases como «me importa lo que te pasa» o «gracias por contármelo» ayudan a sentirse acompañado.', null],
  ['talk_do', 'Ayudá a pedir ayuda', 'Ofrecete a acompañarla a un servicio de salud o a llamar a la Línea Vida (0800 0767 o *0767).', null],
  ['talk_avoid', 'Minimizar o discutir', 'Evitá frases como «no es para tanto» o «pensá en tu familia»: pueden hacer sentir que no lo entienden.', null],
  ['talk_avoid', 'Prometer guardar el secreto', 'Si hay riesgo, es necesario involucrar a otras personas o a un servicio de salud.', null],
  ['talk_avoid', 'Sermonear o culpar', 'No es momento de juzgar ni de dar lecciones. Lo importante es que se sienta escuchada.', null],
  ['talk_avoid', 'Dejarla sola', 'Si hay peligro inmediato, quedate cerca y llamá al 911 o a la Línea Vida.', null],
  ['talk_avoid', 'Detallar cómo ocurrió', 'Al conversar o compartir información, no describas métodos. Centrate en la ayuda disponible.', null],
  ['source', 'MSP · 17 de julio, Día Nacional de Prevención del Suicidio', 'La Ley 18.097 (2007) declara el 17 de julio como Día Nacional para la Prevención del Suicidio.', 'https://www.gub.uy/ministerio-salud-publica/comunicacion/noticias/17-julio-dia-nacional-prevencion-suicidio'],
  ['source', 'MSP · Encuentro de trabajo por el Día Nacional de Prevención del Suicidio (2026)', '2025: 668 fallecimientos; tasa de 19,16 por 100.000 habitantes.', 'https://www.gub.uy/ministerio-salud-publica/comunicacion/noticias/encuentro-trabajo-dia-nacional-prevencion-del-suicidio'],
  ['source', 'MSP · Presentación de datos, Suicidio en Uruguay 2021', 'Tasas nacionales y por grupos de edad, 2015-2021.', 'https://www.gub.uy/ministerio-salud-publica/sites/ministerio-salud-publica/files/documentos/noticias/Datos%202021%20-JUNIO%202022.pdf'],
  ['source', 'INE · Anuario Estadístico Nacional 2025, tabla 3.2.7', 'Suicidios por departamento de residencia, 2022-2024.', 'https://www.gub.uy/instituto-nacional-estadistica/comunicacion/publicaciones/anuario-estadistico-nacional-2025-vol-102/32-salud/327-suicidios-ano'],
  ['source', 'MSP · Suicidios en Uruguay: nueva orientación de políticas públicas', 'Datos de 2024, tasas por sexo y contexto epidemiológico.', 'https://www.gub.uy/ministerio-salud-publica/comunicacion/noticias/suicidios-uruguay-nueva-orientacion-politicas-publicas-ante-evolucion'],
  ['source', 'MSP · Ordenanza 8045: registros estadísticos de intentos de autoeliminación', 'Intentos de autoeliminación con psicofármacos, 2015-2025.', 'https://www.gub.uy/ministerio-salud-publica/institucional/informacion-gestion/informes-sobre-solicitudes-acceso-informacion-publica-2026-206'],
  ['note', 'Alcance', 'La serie nacional 2015–2025 está completa. 2026 es un año en curso y no se presenta como total anual.', null],
  ['note', 'Intentos de autoeliminación', 'Dependen del registro sanitario y pueden estar subregistrados: no representan el total real de intentos.', null],
  ['note', 'Causas', 'El suicidio es multicausal. Los factores asociados no equivalen a una causa única ni permiten asignar porcentajes de causa.', null],
  ['note', 'Métodos', 'Este sitio no publica descripciones de métodos, por tratarse de información sensible.', null],
  ['note', 'El dato de 2021', 'La fuente departamental del INE registra 765 casos en 2021; algunas publicaciones anteriores muestran 758 como cifra preliminar. Aquí se usa 765, y la tasa nacional de 2021 queda sin completar porque no se verificó en la misma fuente.', null],
  ['date', '17 de julio', 'Día Nacional para la Prevención del Suicidio en Uruguay (Ley 18.097).', null],
  ['date', '10 de septiembre', 'Día Mundial para la Prevención del Suicidio.', null],
];

/** Contraseña que estuvo escrita en el código (y publicada en GitHub). Ya no se acepta. */
const LEGACY_OWNER_PASSWORD = 'PreveSUy-owner-2026!';

const schema = [
  'CREATE TABLE IF NOT EXISTS national_stats (year INTEGER PRIMARY KEY, cases INTEGER NOT NULL, rate REAL)',
  'CREATE TABLE IF NOT EXISTS department_stats (department TEXT NOT NULL, year INTEGER NOT NULL, cases INTEGER, rate REAL, PRIMARY KEY (department, year))',
  'CREATE TABLE IF NOT EXISTS content_items (id INTEGER PRIMARY KEY AUTOINCREMENT, section TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, sort_order INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1, url TEXT)',
  "CREATE TABLE IF NOT EXISTS resources (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, phone TEXT NOT NULL, description TEXT NOT NULL, priority TEXT NOT NULL DEFAULT 'normal', active INTEGER NOT NULL DEFAULT 1)",
  'CREATE TABLE IF NOT EXISTS news_items (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, summary TEXT NOT NULL, body TEXT NOT NULL, published_at TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, image_id INTEGER, image_alt TEXT, source_name TEXT, source_url TEXT)',
  'CREATE TABLE IF NOT EXISTS images (id INTEGER PRIMARY KEY AUTOINCREMENT, mime TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)',
  'CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)',
  "CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, display_name TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'admin', status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, approved_at TEXT)",
];

/** Crea las tablas y los datos iniciales. Se ejecuta una sola vez por instancia. */
export function initializeDatabase(): Promise<void> {
  ready ??= setup().catch((error) => { ready = null; throw error; });
  return ready;
}

async function setup(): Promise<void> {
  const db = getClient();
  await db.batch(schema, 'write');

  await ensureColumns();

  const [national, departmentsCount, contentCount, resourcesCount, seedFlag] = await db.batch([
    'SELECT COUNT(*) AS count FROM national_stats',
    'SELECT COUNT(*) AS count FROM department_stats',
    'SELECT COUNT(*) AS count FROM content_items',
    'SELECT COUNT(*) AS count FROM resources',
    "SELECT value FROM settings WHERE key = 'seed_content_v2'",
  ], 'read');
  const counts = [national, departmentsCount, contentCount, resourcesCount].map((result) => Number(result.rows[0]['count']));

  const seed: Statement[] = [];
  if (counts[0] === 0) nationalSeed.forEach((row) => seed.push({ sql: 'INSERT OR IGNORE INTO national_stats (year, cases, rate) VALUES (?, ?, ?)', args: [row.year, row.cases, row.rate] }));
  if (counts[1] === 0) {
    const sql = 'INSERT OR IGNORE INTO department_stats (department, year, cases, rate) VALUES (?, ?, ?, ?)';
    Object.entries(departmentCases).forEach(([department, years]) => Object.entries(years).forEach(([year, cases]) => seed.push({ sql, args: [department, Number(year), cases, null] })));
    Object.entries(departmentRates).forEach(([department, years]) => Object.entries(years).forEach(([year, rate]) => seed.push({ sql, args: [department, Number(year), null, rate] })));
  }
  if (counts[2] === 0) contentSeed.forEach((row) => seed.push({ sql: 'INSERT INTO content_items (section, title, body, sort_order) VALUES (?, ?, ?, ?)', args: [...row] }));
  if (counts[3] === 0) resourceSeed.forEach((row) => seed.push({ sql: 'INSERT INTO resources (name, phone, description, priority) VALUES (?, ?, ?, ?)', args: [...row] }));
  await transaction(seed);
  if (seedFlag.rows.length === 0) await seedContentV2();

  await ensureOwner();
}

/** Bases creadas con una versión anterior pueden no tener columnas nuevas. */
async function ensureColumns(): Promise<void> {
  const wanted: Array<[string, string, string]> = [
    ['users', 'approved_at', 'TEXT'],
    ['content_items', 'url', 'TEXT'],
    ['news_items', 'image_id', 'INTEGER'],
    ['news_items', 'image_alt', 'TEXT'],
    ['news_items', 'source_name', 'TEXT'],
    ['news_items', 'source_url', 'TEXT'],
  ];
  const tables = [...new Set(wanted.map(([table]) => table))];
  const results = await getClient().batch(tables.map((table) => `PRAGMA table_info(${table})`), 'read');
  const existing = new Map(tables.map((table, index) => [table, new Set(results[index].rows.map((row) => String(row['name'])))]));
  for (const [table, column, definition] of wanted) {
    if (!existing.get(table)?.has(column)) await run(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

/** Carga una sola vez el contenido informativo adicional. La marca en "settings" evita repetirlo. */
async function seedContentV2(): Promise<void> {
  const order: Record<string, number> = {};
  const statements: Statement[] = [{ sql: "INSERT INTO settings (key, value) VALUES ('seed_content_v2', '1')", args: [] }];
  for (const [section, title, body, url] of contentSeedV2) {
    order[section] = (order[section] ?? 0) + 1;
    statements.push({ sql: 'INSERT INTO content_items (section, title, body, sort_order, url) VALUES (?, ?, ?, ?, ?)', args: [section, title, body, order[section], url] });
  }
  try {
    await transaction(statements);
  } catch (error) {
    // Si otra instancia ya cargó el contenido, la marca existe y esta transacción se revierte completa.
    console.warn('No se cargó el contenido adicional (puede que ya exista):', error instanceof Error ? error.message : error);
  }
}

/**
 * La contraseña del owner sale de la variable OWNER_PASSWORD (nunca del código).
 * - Si no hay owner, se crea con esa contraseña.
 * - Si cambió OWNER_PASSWORD, se actualiza (así se rota la clave sin tocar la base).
 * - Si el owner conserva la clave que estuvo publicada y no hay OWNER_PASSWORD, se bloquea el acceso.
 */
async function ensureOwner(): Promise<void> {
  const password = process.env['OWNER_PASSWORD'];
  const usablePassword = password && password.length >= 12 ? password : undefined;
  if (password && !usablePassword) console.error('OWNER_PASSWORD debe tener al menos 12 caracteres; se ignora.');
  const owner = await first<{ id: number; password_hash: string; status: string }>('SELECT id, password_hash, status FROM users WHERE role = ? LIMIT 1', ['owner']);

  if (!owner) {
    if (!usablePassword) { console.warn('No existe un usuario owner. Definí OWNER_PASSWORD para crearlo.'); return; }
    await run('INSERT INTO users (username, password_hash, display_name, role, status, approved_at) VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)', [process.env['OWNER_USERNAME']?.trim().toLowerCase() || 'owner', bcrypt.hashSync(usablePassword, 12), 'Owner PreveSUy', 'owner', 'approved']);
    return;
  }
  if (usablePassword) {
    if (!bcrypt.compareSync(usablePassword, owner.password_hash) || owner.status !== 'approved') {
      await run("UPDATE users SET password_hash = ?, status = 'approved' WHERE id = ?", [bcrypt.hashSync(usablePassword, 12), owner.id]);
    }
    return;
  }
  if (owner.status === 'approved' && bcrypt.compareSync(LEGACY_OWNER_PASSWORD, owner.password_hash)) {
    console.error('El owner conserva la contraseña que estuvo publicada. Su acceso queda bloqueado hasta que definas OWNER_PASSWORD.');
    await run("UPDATE users SET status = 'pending' WHERE id = ?", [owner.id]);
  }
}

export async function getPublicData() {
  await initializeDatabase();
  const [national, departments, content, resources, news] = await getClient().batch([
    'SELECT year, cases, rate FROM national_stats ORDER BY year',
    'SELECT department, year, cases, rate FROM department_stats ORDER BY year, department',
    'SELECT id, section, title, body, sort_order, active, url FROM content_items WHERE active = 1 ORDER BY section, sort_order, id',
    'SELECT id, name, phone, description, priority, active FROM resources WHERE active = 1 ORDER BY id',
    "SELECT id, title, summary, body, published_at, active, CASE WHEN image_id IS NULL THEN NULL ELSE '/api/images/' || image_id END AS image_url, image_alt, source_name, source_url FROM news_items WHERE active = 1 ORDER BY published_at DESC, id DESC",
  ], 'read');
  return {
    national: toRows<NationalStat>(national),
    departments: toRows<DepartmentStat>(departments),
    content: toRows<ContentItem>(content),
    resources: toRows<Resource>(resources),
    news: toRows<NewsItem>(news),
  };
}

export async function getAdminData() { return getPublicData(); }

export async function upsertNationalStat(stat: NationalStat): Promise<void> {
  await initializeDatabase();
  await run('INSERT INTO national_stats (year, cases, rate) VALUES (?, ?, ?) ON CONFLICT(year) DO UPDATE SET cases=excluded.cases, rate=excluded.rate', [stat.year, stat.cases, stat.rate]);
}

export async function upsertDepartmentStat(stat: DepartmentStat): Promise<void> {
  await initializeDatabase();
  await run('INSERT INTO department_stats (department, year, cases, rate) VALUES (?, ?, ?, ?) ON CONFLICT(department, year) DO UPDATE SET cases=excluded.cases, rate=excluded.rate', [stat.department, stat.year, stat.cases, stat.rate]);
}

export async function deleteNationalStat(year: number): Promise<void> {
  await initializeDatabase();
  await run('DELETE FROM national_stats WHERE year = ?', [year]);
}

export async function deleteDepartmentStat(department: string, year: number): Promise<void> {
  await initializeDatabase();
  await run('DELETE FROM department_stats WHERE department = ? AND year = ?', [department, year]);
}

export async function insertContent(section: string, title: string, body: string, url: string | null): Promise<void> {
  await initializeDatabase();
  await run('INSERT INTO content_items (section, title, body, sort_order, url) VALUES (?, ?, ?, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM content_items WHERE section = ?), ?)', [section, title, body, section, url]);
}

export async function updateContent(id: number, title: string, body: string, active = 1, url: string | null = null): Promise<void> {
  await initializeDatabase();
  await run('UPDATE content_items SET title = ?, body = ?, active = ?, url = ? WHERE id = ?', [title, body, active, url, id]);
}

export async function deleteContent(id: number): Promise<void> {
  await initializeDatabase();
  await run('DELETE FROM content_items WHERE id = ?', [id]);
}

export async function insertResource(name: string, phone: string, description: string, priority: string): Promise<void> {
  await initializeDatabase();
  await run('INSERT INTO resources (name, phone, description, priority) VALUES (?, ?, ?, ?)', [name, phone, description, priority]);
}

export async function updateResource(id: number, name: string, phone: string, description: string, priority: string, active = 1): Promise<void> {
  await initializeDatabase();
  // Corregido: antes la consulta tenía 4 valores + id pero se pasaban 6 parámetros, y fallaba.
  await run('UPDATE resources SET name = ?, phone = ?, description = ?, priority = ?, active = ? WHERE id = ?', [name, phone, description, priority, active, id]);
}

export async function deleteResource(id: number): Promise<void> {
  await initializeDatabase();
  await run('DELETE FROM resources WHERE id = ?', [id]);
}

export async function insertNews(news: NewsInput, imageId: number | null): Promise<void> {
  await initializeDatabase();
  await run('INSERT INTO news_items (title, summary, body, published_at, image_id, image_alt, source_name, source_url) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [news.title, news.summary, news.body, news.publishedAt, imageId, imageId === null ? null : news.imageAlt, news.sourceName, news.sourceUrl]);
}

/** Actualiza los textos y la fuente. La imagen se cambia con setNewsImage. */
export async function updateNews(id: number, news: NewsInput, active = 1): Promise<void> {
  await initializeDatabase();
  await run('UPDATE news_items SET title = ?, summary = ?, body = ?, published_at = ?, active = ?, source_name = ?, source_url = ?, image_alt = CASE WHEN image_id IS NULL THEN NULL ELSE ? END WHERE id = ?',
    [news.title, news.summary, news.body, news.publishedAt, active, news.sourceName, news.sourceUrl, news.imageAlt, id]);
}

export async function setNewsImage(id: number, imageId: number | null, imageAlt: string | null): Promise<void> {
  await initializeDatabase();
  const previous = await first<{ image_id: number | null }>('SELECT image_id FROM news_items WHERE id = ?', [id]);
  await run('UPDATE news_items SET image_id = ?, image_alt = ? WHERE id = ?', [imageId, imageId === null ? null : imageAlt, id]);
  if (previous?.image_id) await deleteImageIfUnused(Number(previous.image_id));
}

export async function deleteNews(id: number): Promise<void> {
  await initializeDatabase();
  const previous = await first<{ image_id: number | null }>('SELECT image_id FROM news_items WHERE id = ?', [id]);
  await run('DELETE FROM news_items WHERE id = ?', [id]);
  if (previous?.image_id) await deleteImageIfUnused(Number(previous.image_id));
}

/** Guarda una imagen (en base64) y devuelve su id. También limpia subidas viejas que nunca se usaron. */
export async function insertImage(mime: string, base64: string): Promise<number> {
  await initializeDatabase();
  await run("DELETE FROM images WHERE created_at < datetime('now', '-1 day') AND id NOT IN (SELECT image_id FROM news_items WHERE image_id IS NOT NULL)");
  return insert('INSERT INTO images (mime, data) VALUES (?, ?)', [mime, base64]);
}

export async function getImage(id: number): Promise<{ mime: string; data: string } | undefined> {
  await initializeDatabase();
  return first<{ mime: string; data: string }>('SELECT mime, data FROM images WHERE id = ?', [id]);
}

export async function imageExists(id: number): Promise<boolean> {
  await initializeDatabase();
  return (await first('SELECT id FROM images WHERE id = ?', [id])) !== undefined;
}

async function deleteImageIfUnused(id: number): Promise<void> {
  await run('DELETE FROM images WHERE id = ? AND NOT EXISTS (SELECT 1 FROM news_items WHERE image_id = ?)', [id, id]);
}

export async function createUser(username: string, passwordHash: string, displayName: string): Promise<void> {
  await initializeDatabase();
  await run('INSERT INTO users (username, password_hash, display_name) VALUES (?, ?, ?)', [username, passwordHash, displayName]);
}

export async function findUser(username: string): Promise<(User & { password_hash: string }) | undefined> {
  await initializeDatabase();
  return first<User & { password_hash: string }>('SELECT id, username, password_hash, display_name, role, status, created_at, approved_at FROM users WHERE username = ?', [username]);
}

export async function findUserById(id: number): Promise<User | undefined> {
  await initializeDatabase();
  return first<User>('SELECT id, username, display_name, role, status, created_at, approved_at FROM users WHERE id = ?', [id]);
}

export async function listUsers(status?: string, page = 1, pageSize = 10): Promise<{ users: User[]; total: number; page: number; pageSize: number }> {
  await initializeDatabase();
  const validStatus = status && ['pending', 'approved', 'deleted'].includes(status) ? status : undefined;
  const where = validStatus ? 'WHERE status = ?' : '';
  const params: Arg[] = validStatus ? [validStatus] : [];
  const total = Number((await first<{ count: number }>(`SELECT COUNT(*) AS count FROM users ${where}`, params))?.count ?? 0);
  const offset = Math.max(0, (page - 1) * pageSize);
  const users = await all<User>(`SELECT id, username, display_name, role, status, created_at, approved_at FROM users ${where} ORDER BY approved_at DESC NULLS LAST, created_at DESC LIMIT ? OFFSET ?`, [...params, pageSize, offset]);
  return { users, total, page, pageSize };
}

export async function updateUserStatus(id: number, status: 'approved' | 'deleted'): Promise<void> {
  await initializeDatabase();
  await run(`UPDATE users SET status = ?, approved_at = CASE WHEN ? = 'approved' THEN CURRENT_TIMESTAMP ELSE approved_at END WHERE id = ? AND role = ?`, [status, status, id, 'admin']);
}

export async function bulkUpsert(national: NationalStat[], departments: DepartmentStat[]): Promise<void> {
  await initializeDatabase();
  await transaction([
    ...national.map((row): Statement => ({ sql: 'INSERT INTO national_stats (year, cases, rate) VALUES (?, ?, ?) ON CONFLICT(year) DO UPDATE SET cases=excluded.cases, rate=excluded.rate', args: [row.year, row.cases, row.rate] })),
    ...departments.map((row): Statement => ({ sql: 'INSERT INTO department_stats (department, year, cases, rate) VALUES (?, ?, ?, ?) ON CONFLICT(department, year) DO UPDATE SET cases=excluded.cases, rate=excluded.rate', args: [row.department, row.year, row.cases, row.rate] })),
  ]);
}
