// Armado de elementos sin innerHTML: todo texto entra por textContent, así que ningún dato puede inyectar HTML.

type Atributos = Record<string, string | boolean | undefined>;
type Hijo = Node | string | null | undefined | false;

function agregar(padre: Node, hijos: Hijo[]): void {
  for (const h of hijos) {
    if (h === null || h === undefined || h === false) continue;
    padre.appendChild(typeof h === "string" ? document.createTextNode(h) : h);
  }
}

export function h<K extends keyof HTMLElementTagNameMap>(etiqueta: K, atributos: Atributos = {}, ...hijos: Hijo[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(atributos)) {
    if (v === undefined || v === false) continue;
    el.setAttribute(k, v === true ? "" : v);
  }
  agregar(el, hijos);
  return el;
}

const SVG = "http://www.w3.org/2000/svg";

export function s<K extends keyof SVGElementTagNameMap>(etiqueta: K, atributos: Atributos = {}, ...hijos: Hijo[]): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG, etiqueta);
  for (const [k, v] of Object.entries(atributos)) {
    if (v === undefined || v === false) continue;
    el.setAttribute(k, v === true ? "" : v);
  }
  agregar(el, hijos);
  return el;
}

export function vaciar(el: Element): void {
  while (el.firstChild !== null) el.removeChild(el.firstChild);
}
