// Copia los datos de la base local (data/prevesuy.db) a tu base de Turso.
// Uso:  npm run migrar-a-turso      (con TURSO_DATABASE_URL y TURSO_AUTH_TOKEN definidos en .env)
// Antes: detené el servidor local y hacé una copia de la carpeta "data".
// Requiere Node 22.5 o superior (usa el módulo integrado node:sqlite).
import { DatabaseSync } from 'node:sqlite';
import { existsSync } from 'node:fs';
import { createClient } from '@libsql/client/web';

const url = process.env.TURSO_DATABASE_URL;
if (!url) { console.error('Falta TURSO_DATABASE_URL (definila en el archivo .env).'); process.exit(1); }
const sourcePath = process.argv[2] ?? 'data/prevesuy.db';
if (!existsSync(sourcePath)) { console.error(`No encuentro ${sourcePath}.`); process.exit(1); }

const source = new DatabaseSync(sourcePath);
const target = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });

const read = (sql) => source.prepare(sql).all();
const tableExists = (name) => read(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = '${name}'`).length > 0;

// Las tablas las crea la aplicación al arrancar por primera vez con las variables de Turso.
const missing = (await target.execute("SELECT name FROM sqlite_master WHERE type = 'table'")).rows.map((row) => row.name);
if (!missing.includes('national_stats') || !missing.includes('users')) {
  console.error('La base de Turso todavía no tiene las tablas. Ejecutá primero "npm start", abrí http://127.0.0.1:4200 una vez y volvé a correr este script.');
  process.exit(1);
}

const statements = [];
const copy = (table, columns, { deleteWhere = null, where = '' } = {}) => {
  if (!tableExists(table)) { console.log(`- ${table}: no existe en la base local, se omite.`); return 0; }
  const available = read(`PRAGMA table_info(${table})`).map((column) => column.name);
  const used = columns.filter((column) => available.includes(column));
  const rows = read(`SELECT ${used.join(', ')} FROM ${table} ${where}`);
  if (deleteWhere !== null) statements.push({ sql: `DELETE FROM ${table}${deleteWhere ? ` WHERE ${deleteWhere}` : ''}`, args: [] });
  const sql = `INSERT OR REPLACE INTO ${table} (${used.join(', ')}) VALUES (${used.map(() => '?').join(', ')})`;
  for (const row of rows) statements.push({ sql, args: used.map((column) => row[column] ?? null) });
  console.log(`- ${table}: ${rows.length} filas`);
  return rows.length;
};

console.log(`Leyendo ${sourcePath}...`);
copy('national_stats', ['year', 'cases', 'rate']);
copy('department_stats', ['department', 'year', 'cases', 'rate']);
// Estas tablas se reemplazan para no duplicar los datos iniciales que ya cargó la aplicación (el contenido nuevo —mitos, fuentes, etc.— se conserva).
copy('content_items', ['id', 'section', 'title', 'body', 'sort_order', 'active', 'url'], { deleteWhere: "section IN ('risk', 'protective', 'response')", where: "WHERE section IN ('risk', 'protective', 'response')" });
copy('resources', ['id', 'name', 'phone', 'description', 'priority', 'active'], { deleteWhere: '' });
copy('news_items', ['id', 'title', 'summary', 'body', 'published_at', 'active'], { deleteWhere: '' });
// El owner NO se copia: su contraseña antigua estaba publicada. Se crea con OWNER_PASSWORD.
copy('users', ['id', 'username', 'password_hash', 'display_name', 'role', 'status', 'created_at', 'approved_at'], { where: "WHERE role <> 'owner'" });

await target.batch(statements, 'write');
console.log(`Listo: ${statements.length} operaciones aplicadas en Turso.`);
source.close();
