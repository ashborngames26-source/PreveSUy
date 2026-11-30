/** Texto para una tasa por 100.000 habitantes (o "Sin dato"). */
export function rateLabel(rate: number | null): string {
  return rate === null ? 'Sin dato' : rate.toLocaleString('es-UY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Fecha larga en español (por ejemplo "10 de octubre de 2026"). Si no es válida, devuelve el texto original. */
export function newsDate(value: string): string {
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('es-UY', { day: '2-digit', month: 'long', year: 'numeric' });
}
