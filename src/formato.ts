// Formatos de presentación (puros).

const IMPORTE = new Intl.NumberFormat("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** «1.234,50», sin símbolo de moneda: los importes de la demo están en pesos. */
export function importe(n: number): string {
  return IMPORTE.format(n);
}

/** «2026-11-20» → «20/11/2026». Si no tiene ese formato, devuelve el texto tal cual. */
export function fechaCorta(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m === null ? iso : `${m[3]}/${m[2]}/${m[1]}`;
}

/** Fecha de hoy en Argentina, «AAAA-MM-DD». */
export function hoyArgentina(ahora: Date = new Date()): string {
  return ahora.toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });
}
