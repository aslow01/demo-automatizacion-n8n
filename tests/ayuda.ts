// Carga de los archivos del repo para los tests, sin tipos de Node: Vite los resuelve como JSON.
import indiceJson from "../datos/indice.json";
import flujoJson from "../workflows/facturas.json";
import type { Flujo, NodoFlujo } from "../src/recorrido.ts";

const archivos = import.meta.glob<unknown>("../datos/facturas/*.json", { eager: true, import: "default" });

export interface EntradaIndice {
  archivo: string;
  titulo: string;
  esperado: "aprobada" | "con_errores";
  errores: string[];
  nota: string;
}

export const indice = indiceJson as EntradaIndice[];
export interface NodoCompleto extends NodoFlujo {
  parameters: Record<string, unknown>;
}
export interface FlujoCompleto {
  nodes: NodoCompleto[];
  connections: Flujo["connections"];
}

export const flujo = flujoJson as unknown as FlujoCompleto;

/** «01-aprobada-a-21» o «01-aprobada-a-21.json». */
export function leerFactura(nombre: string): unknown {
  const archivo = nombre.endsWith(".json") ? nombre : `${nombre}.json`;
  const datos = archivos[`../datos/facturas/${archivo}`];
  if (datos === undefined) throw new Error(`No existe datos/facturas/${archivo}`);
  return datos;
}
