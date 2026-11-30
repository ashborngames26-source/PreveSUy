// Punto de entrada de Vercel: toda petición que no sea un archivo estático
// (la API /api/* y las rutas de Angular) la atiende el servidor Express de src/server.ts.
export default async function handler(req, res) {
  const { reqHandler } = await import('../dist/prevesuy/server/server.mjs');
  return reqHandler(req, res);
}
