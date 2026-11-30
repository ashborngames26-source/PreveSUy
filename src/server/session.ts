import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Sesiones sin estado: el token es un JWT HS256 firmado con SESSION_SECRET.
 * Sirve en Vercel (serverless), donde no hay memoria compartida entre peticiones.
 * Solo guarda el id del usuario y la expiración; el rol y el estado se leen
 * de la base de datos en cada petición.
 */
const TOKEN_TTL_SECONDS = 12 * 60 * 60;

function secret(): string {
  const value = process.env['SESSION_SECRET'];
  if (!value || value.length < 32) throw new Error('Falta la variable de entorno SESSION_SECRET (mínimo 32 caracteres).');
  return value;
}

function sign(data: string): string {
  return createHmac('sha256', secret()).update(data).digest('base64url');
}

export function createToken(userId: number): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ sub: userId, exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS })).toString('base64url');
  return `${header}.${payload}.${sign(`${header}.${payload}`)}`;
}

/** Devuelve el id del usuario si el token es válido y no venció; si no, undefined. */
export function readToken(token: string): number | undefined {
  const parts = token.split('.');
  if (parts.length !== 3) return undefined;
  const [header, payload, signature] = parts;
  const expected = Buffer.from(sign(`${header}.${payload}`));
  const received = Buffer.from(signature);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) return undefined;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { sub?: unknown; exp?: unknown };
    if (typeof data.sub !== 'number' || typeof data.exp !== 'number' || data.exp < Date.now() / 1000) return undefined;
    return data.sub;
  } catch {
    return undefined;
  }
}
