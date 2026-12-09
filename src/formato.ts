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

/** «2026-12-09T20:03:06Z» → «9/12/2026, 17:03 (hora de Argentina)». Si no es una fecha válida, devuelve el texto tal cual. */
export function fechaHoraArgentina(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("es-AR", {
      timeZone: "America/Argentina/Buenos_Aires",
      day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(d).map((x) => [x.type, x.value]),
  );
  return `${p.day}/${p.month}/${p.year}, ${p.hour}:${p.minute} (hora de Argentina)`;
}
