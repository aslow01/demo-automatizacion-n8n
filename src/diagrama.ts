// Diagrama del flujo en SVG, dibujado a mano a partir del JSON exportado de n8n (posiciones y conexiones de los nodos).
import { s } from "./dom.ts";
import { etiquetaTipo, type Flujo } from "./recorrido.ts";

export const ANCHO = 184;
export const ALTO = 58;
const MARGEN = 16;
/** Tamaño de la punta de flecha dibujada (con el trazo de 3 px de una arista recorrida): largo y medio alto, en unidades del dibujo. */
export const PUNTA_LARGO = 21;
export const PUNTA_ALTO = 11;

export interface Marcas {
  /** Nodos por los que ya pasó la factura. */
  visitados: ReadonlySet<string>;
  /** Nodo que se está mostrando ahora. */
  activo: string | null;
  /** Conexiones recorridas, «origen>destino». */
  aristas: ReadonlySet<string>;
}

export interface Diagrama {
  svg: SVGSVGElement;
  marcar(marcas: Marcas): void;
}

interface Colocado {
  nombre: string;
  tipo: string;
  x: number;
  y: number;
}

/** En vertical (pantallas angostas) se transpone: el eje de las columnas pasa a ser el de las filas. */
function colocar(flujo: Flujo, vertical: boolean): Colocado[] {
  const minX = Math.min(...flujo.nodes.map((n) => n.position[0]));
  const minY = Math.min(...flujo.nodes.map((n) => n.position[1]));
  return flujo.nodes.map((n) => {
    const dx = n.position[0] - minX;
    const dy = n.position[1] - minY;
    return vertical
      ? { nombre: n.name, tipo: n.type, x: MARGEN + dy, y: MARGEN + dx * 0.55 }
      : { nombre: n.name, tipo: n.type, x: MARGEN + dx * 0.95, y: MARGEN + dy };
  });
}

export interface PosicionRotulo {
  x: number;
  y: number;
  ancla: "start" | "end";
}

/**
 * Dónde va el rótulo de una salida del IF, junto al nodo de destino y lejos de la punta de flecha.
 * Horizontal: la primera salida («verdadero») va encima de la flecha y la segunda («falso») debajo, porque la curva de
 * esa salida llega desde arriba y el texto encima chocaba con ella y con la punta. Vertical: a la derecha de la flecha.
 */
export function posicionRotulo(destino: { x: number; y: number }, vertical: boolean, salida: number): PosicionRotulo {
  if (vertical) return { x: destino.x + ANCHO / 2 + PUNTA_ALTO + 5, y: destino.y - 8, ancla: "start" };
  const centro = destino.y + ALTO / 2;
  return { x: destino.x - 10, y: salida === 0 ? centro - PUNTA_ALTO - 3 : centro + PUNTA_ALTO + 13, ancla: "end" };
}

export function dibujarDiagrama(flujo: Flujo, vertical: boolean): Diagrama {
  const nodos = colocar(flujo, vertical);
  const por = new Map(nodos.map((n) => [n.nombre, n]));
  const ancho = Math.max(...nodos.map((n) => n.x + ANCHO)) + MARGEN;
  const alto = Math.max(...nodos.map((n) => n.y + ALTO)) + MARGEN;

  const svg = s("svg", {
    viewBox: `0 0 ${ancho} ${alto}`,
    class: "diagrama",
    role: "img",
    "aria-label": `Diagrama del flujo con ${nodos.length} nodos: ${nodos.map((n) => n.nombre).join(", ")}. El detalle de cada paso está en la lista «Recorrido».`,
  });
  const marcador = s("marker", { id: "punta", viewBox: "0 0 10 10", refX: "9", refY: "5", markerWidth: "7", markerHeight: "7", orient: "auto-start-reverse" });
  marcador.appendChild(s("path", { d: "M0 0 L10 5 L0 10 z", class: "punta" }));
  svg.appendChild(s("defs", {}, marcador));

  const aristas = new Map<string, SVGPathElement>();
  for (const [origen, conex] of Object.entries(flujo.connections)) {
    const a = por.get(origen);
    if (a === undefined) continue;
    conex.main.forEach((salida, indice) => {
      for (const { node } of salida) {
        const b = por.get(node);
        if (b === undefined) continue;
        const d = vertical
          ? `M${a.x + ANCHO / 2} ${a.y + ALTO} C${a.x + ANCHO / 2} ${a.y + ALTO + 28} ${b.x + ANCHO / 2} ${b.y - 28} ${b.x + ANCHO / 2} ${b.y}`
          : `M${a.x + ANCHO} ${a.y + ALTO / 2} C${a.x + ANCHO + 36} ${a.y + ALTO / 2} ${b.x - 36} ${b.y + ALTO / 2} ${b.x} ${b.y + ALTO / 2}`;
        const camino = s("path", { d, class: "arista", "marker-end": "url(#punta)" });
        svg.appendChild(camino);
        aristas.set(`${origen}>${node}`, camino);
        if (flujo.nodes.find((n) => n.name === origen)?.type === "n8n-nodes-base.if") {
          const r = posicionRotulo(b, vertical, indice);
          svg.appendChild(s("text", { x: String(r.x), y: String(r.y), class: "rotulo-arista", "text-anchor": r.ancla }, indice === 0 ? "verdadero" : "falso"));
        }
      }
    });
  }

  const cajas = new Map<string, SVGGElement>();
  for (const n of nodos) {
    const g = s("g", { class: "nodo", transform: `translate(${n.x} ${n.y})` });
    g.appendChild(s("rect", { class: "nodo-caja", width: String(ANCHO), height: String(ALTO), rx: "3" }));
    g.appendChild(s("text", { class: "nodo-tipo", x: "12", y: "20" }, etiquetaTipo(n.tipo)));
    g.appendChild(s("text", { class: "nodo-nombre", x: "12", y: "42" }, n.nombre));
    svg.appendChild(g);
    cajas.set(n.nombre, g);
  }

  return {
    svg,
    marcar({ visitados, activo, aristas: recorridas }) {
      const sinPaso = visitados.size === 0;
      for (const [nombre, g] of cajas) {
        g.classList.toggle("visitado", visitados.has(nombre));
        g.classList.toggle("activo", nombre === activo);
        g.classList.toggle("apagado", !sinPaso && !visitados.has(nombre));
      }
      for (const [clave, camino] of aristas) {
        camino.classList.toggle("recorrida", recorridas.has(clave));
        camino.classList.toggle("apagado", !sinPaso && !recorridas.has(clave));
      }
    },
  };
}
