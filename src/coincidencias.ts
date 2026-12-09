// Compara las respuestas reales de n8n con la validación de esta página (puro).

import { procesarFactura, type Respuesta } from "./validar.ts";

export interface EjecucionReal {
  archivo: string;
  http: number;
  milisegundos: number;
  respuesta: Respuesta;
}

/** ¿La respuesta de n8n es idéntica a la de `procesarFactura`? Suma la clave a `previas` si se aprobó. */
export function coincide(
  x: EjecucionReal,
  previas: string[] | Set<string>,
  leer: (archivo: string) => unknown,
  hoy: string,
): boolean {
  const registradas = previas instanceof Set ? previas : new Set(previas);
  const local = procesarFactura(leer(x.archivo), { hoy, registradas });
  if (local.estado === "aprobada" && local.clave !== null && previas instanceof Set) previas.add(local.clave);
  return JSON.stringify(local) === JSON.stringify(x.respuesta);
}

/** Cuenta cuántas de las ejecuciones, en orden, coinciden. */
export function contarCoincidencias(
  ejecuciones: EjecucionReal[],
  leer: (archivo: string) => unknown,
  hoy: string,
): { total: number; coinciden: number } {
  const previas = new Set<string>();
  let coinciden = 0;
  for (const x of ejecuciones) if (coincide(x, previas, leer, hoy)) coinciden++;
  return { total: ejecuciones.length, coinciden };
}
