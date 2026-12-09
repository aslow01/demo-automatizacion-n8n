// Recorrido de una factura por el grafo del flujo (el mismo JSON que se importa en n8n). Puro, sin DOM.
import type { Respuesta } from "./validar.ts";

export interface NodoFlujo {
  name: string;
  type: string;
  position: [number, number];
  notes?: string;
}

export interface Flujo {
  nodes: NodoFlujo[];
  connections: Record<string, { main: { node: string }[][] }>;
}

export interface Paso {
  nodo: string;
  tipo: string;
  /** Salida elegida en un nodo que bifurca (IF): 0 verdadera, 1 falsa. null en los demás. */
  salida: number | null;
  resumen: string;
}

const TIPO_IF = "n8n-nodes-base.if";
const TIPO_WEBHOOK = "n8n-nodes-base.webhook";

/** Nombre corto del tipo de nodo, como lo nombra n8n en su editor. */
export function etiquetaTipo(tipo: string): string {
  const nombres: Record<string, string> = {
    "n8n-nodes-base.webhook": "Webhook",
    "n8n-nodes-base.code": "Code",
    "n8n-nodes-base.if": "IF",
    "n8n-nodes-base.set": "Set",
    "n8n-nodes-base.respondToWebhook": "Respond to Webhook",
  };
  return nombres[tipo] ?? tipo.replace("n8n-nodes-base.", "");
}

function plural(n: number, uno: string, varios: string): string {
  return `${n} ${n === 1 ? uno : varios}`;
}

function resumir(nodo: NodoFlujo, salida: number | null, r: Respuesta): string {
  if (nodo.type === TIPO_WEBHOOK) return "Recibe el POST con el JSON de la factura.";
  if (nodo.type === TIPO_IF) return `Estado «${r.estado === "aprobada" ? "aprobada" : "con errores"}»: sigue por la salida ${salida === 0 ? "verdadera" : "falsa"}.`;
  if (nodo.type === "n8n-nodes-base.set") return r.accion;
  if (nodo.type === "n8n-nodes-base.respondToWebhook") return `Responde con el resultado en JSON (${r.estado === "aprobada" ? "aprobada" : "con errores"}).`;
  if (nodo.type === "n8n-nodes-base.code" && nodo.name === "Validar factura") {
    const ok = r.controles.filter((c) => c.resultado === "ok").length;
    const mal = r.controles.filter((c) => c.resultado === "error").length;
    const omitidos = r.controles.filter((c) => c.resultado === "omitido").length;
    return `${plural(ok, "control correcto", "controles correctos")}, ${plural(mal, "con error", "con error")}${omitidos > 0 ? `, ${plural(omitidos, "omitido", "omitidos")}` : ""}.`;
  }
  if (nodo.type === "n8n-nodes-base.code") return `Borrador de aviso armado con ${plural(r.errores.length, "observación", "observaciones")}.`;
  return "";
}

/** Camino que sigue una factura por el flujo, desde el webhook hasta el último nodo. */
export function recorrer(flujo: Flujo, respuesta: Respuesta): Paso[] {
  const porNombre = new Map(flujo.nodes.map((n) => [n.name, n]));
  const llegan = new Set(Object.values(flujo.connections).flatMap((c) => c.main.flat().map((x) => x.node)));
  let actual = flujo.nodes.find((n) => !llegan.has(n.name));
  const pasos: Paso[] = [];
  const vistos = new Set<string>();
  while (actual !== undefined && !vistos.has(actual.name)) {
    vistos.add(actual.name);
    const salidas = flujo.connections[actual.name]?.main ?? [];
    const salida = actual.type === TIPO_IF ? (respuesta.estado === "aprobada" ? 0 : 1) : null;
    pasos.push({ nodo: actual.name, tipo: actual.type, salida, resumen: resumir(actual, salida, respuesta) });
    const siguiente: string | undefined = salidas[salida ?? 0]?.[0]?.node;
    actual = siguiente === undefined ? undefined : porNombre.get(siguiente);
  }
  return pasos;
}
