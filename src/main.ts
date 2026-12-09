import "./estilos.css";
import { dibujarDiagrama, type Diagrama } from "./diagrama.ts";
import { h, vaciar } from "./dom.ts";
import { coincide, contarCoincidencias, type EjecucionReal } from "./coincidencias.ts";
import { fechaCorta, fechaHoraArgentina, hoyArgentina, importe } from "./formato.ts";
import { recorrer, type Flujo, type Paso } from "./recorrido.ts";
import { procesarFactura, type Factura, type Respuesta } from "./validar.ts";
import flujoJson from "../workflows/facturas.json";
import flujoUrl from "../workflows/facturas.json?url";
import indiceJson from "../datos/indice.json";
import realesJson from "../datos/ejecuciones-reales.json";

const REPO = "https://github.com/aslow01/demo-automatizacion-n8n";
const flujo = flujoJson as unknown as Flujo;

// ---------- Datos ----------

interface EntradaIndice {
  archivo: string;
  titulo: string;
  esperado: "aprobada" | "con_errores";
  errores: string[];
  nota: string;
}
interface Ejemplo extends EntradaIndice {
  numero: string;
  datos: Factura;
}
interface EjecucionesReales {
  estado: "realizadas" | "pendiente";
  fecha: string | null;
  hoy: string | null;
  n8n: string | null;
  node: string | null;
  entorno: string;
  ejecuciones: EjecucionReal[];
}

const archivos = import.meta.glob<Factura>("../datos/facturas/*.json", { eager: true, import: "default" });
const ejemplos: Ejemplo[] = (indiceJson as EntradaIndice[]).map((e) => {
  const datos = archivos[`../datos/facturas/${e.archivo}`];
  if (datos === undefined) throw new Error(`Falta el archivo de ejemplo ${e.archivo}`);
  return { ...e, numero: e.archivo.slice(0, 2), datos };
});
const reales = realesJson as unknown as EjecucionesReales;

// ---------- Estado ----------

const registro = new Set<string>();
const ultimas = new Map<string, Respuesta>();
let seleccion = ejemplos.findIndex((e) => e.numero === "11");
if (seleccion < 0) seleccion = 0;
let marca = 0;
let diagrama: Diagrama | null = null;
let marcas = { visitados: new Set<string>(), activo: null as string | null, aristas: new Set<string>() };

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (el === null) throw new Error(`Falta #${id}`);
  return el as T;
};
const reducido = (): boolean => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- Selector y ficha ----------

function etiquetaEstado(r: Respuesta | undefined): { texto: string; clase: string } {
  if (r === undefined) return { texto: "Sin ejecutar", clase: "sin" };
  return r.estado === "aprobada" ? { texto: "Aprobada", clase: "ok" } : { texto: "Con errores", clase: "mal" };
}

function pintarSelector(): void {
  const cont = $("selector");
  vaciar(cont);
  ejemplos.forEach((e, i) => {
    const e1 = etiquetaEstado(ultimas.get(e.archivo));
    const radio = h("input", { type: "radio", name: "factura", id: `f${i}`, value: String(i), checked: i === seleccion });
    radio.addEventListener("change", () => {
      seleccion = i;
      limpiarEjecucion();
      pintarFicha();
    });
    cont.appendChild(
      h("div", { class: "opcion" }, radio,
        h("label", { for: `f${i}` },
          h("span", { class: "opcion-num" }, e.numero),
          h("span", { class: "opcion-titulo" }, e.titulo),
          h("span", { class: `etiqueta ${e1.clase}` }, e1.texto))),
    );
  });
}

function fila(rotulo: string, valor: string): HTMLElement {
  return h("div", { class: "dato" }, h("dt", {}, rotulo), h("dd", {}, valor));
}

function pintarFicha(): void {
  const e = ejemplos[seleccion];
  if (e === undefined) return;
  const f = e.datos;
  const ficha = $("ficha");
  vaciar(ficha);
  ficha.appendChild(h("h3", { class: "ficha-titulo" }, `Factura ${f.tipo} ${String(f.puntoVenta).padStart(4, "0")}-${String(f.numero).padStart(8, "0")}`));
  ficha.appendChild(h("p", { class: "nota" }, e.nota));
  ficha.appendChild(
    h("dl", { class: "datos" },
      fila("Emisor", f.emisor.razonSocial), fila("CUIT emisor", f.emisor.cuit),
      fila("Receptor", f.receptor.razonSocial), fila("CUIT receptor", f.receptor.cuit),
      fila("Fecha", fechaCorta(f.fecha)), fila("Neto", `$ ${importe(f.neto)}`)),
  );
  const cuerpo = h("tbody", {});
  if (f.iva.length === 0) cuerpo.appendChild(h("tr", {}, h("td", { colspan: "3" }, "Sin IVA discriminado")));
  for (const l of f.iva) {
    cuerpo.appendChild(h("tr", {}, h("td", {}, `${String(l.alicuota).replace(".", ",")} %`), h("td", { class: "num" }, importe(l.base)), h("td", { class: "num" }, importe(l.importe))));
  }
  ficha.appendChild(h("table", { class: "tabla-iva" }, h("caption", {}, "IVA por alícuota ($)"),
    h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Alícuota"), h("th", { scope: "col", class: "num" }, "Base"), h("th", { scope: "col", class: "num" }, "IVA"))), cuerpo));
  ficha.appendChild(h("p", { class: "total" }, h("span", {}, "Total"), h("strong", { class: "num" }, `$ ${importe(f.total)}`)));
  ficha.appendChild(h("p", { class: "nota" }, "Se admite 1 centavo de diferencia porque el IVA se redondea por alícuota."));
  ficha.appendChild(h("details", { class: "json" }, h("summary", {}, "Ver el JSON que recibe el webhook"), h("pre", {}, JSON.stringify(f, null, 2))));
}

// ---------- Diagrama ----------

function pintarDiagrama(): void {
  const vertical = window.matchMedia("(max-width: 720px)").matches;
  const cont = $("diagrama");
  vaciar(cont);
  diagrama = dibujarDiagrama(flujo, vertical);
  cont.appendChild(diagrama.svg);
  diagrama.marcar(marcas);
}

function marcarDiagrama(pasos: Paso[], hasta: number): void {
  const visitados = new Set(pasos.slice(0, hasta + 1).map((p) => p.nodo));
  const aristas = new Set<string>();
  for (let i = 1; i <= hasta; i++) aristas.add(`${pasos[i - 1]?.nodo}>${pasos[i]?.nodo}`);
  marcas = { visitados, activo: pasos[hasta]?.nodo ?? null, aristas };
  diagrama?.marcar(marcas);
}

// ---------- Ejecución ----------

function limpiarEjecucion(): void {
  marca++;
  marcas = { visitados: new Set(), activo: null, aristas: new Set() };
  diagrama?.marcar(marcas);
  vaciar($("pasos"));
  $("pasos").appendChild(h("li", { class: "vacio" }, "Elija una factura y pulse «Ejecutar»: aquí aparece cada nodo por el que pasa."));
  vaciar($("resultado"));
  $("resultado").appendChild(h("p", { class: "vacio" }, "Todavía no hay resultado."));
  $("estado-vivo").textContent = "";
}

function pintarPaso(paso: Paso, r: Respuesta): HTMLElement {
  const li = h("li", { class: "paso" },
    h("div", { class: "paso-cab" }, h("strong", {}, paso.nodo), h("span", { class: "tipo" }, paso.tipo.replace("n8n-nodes-base.", ""))),
    h("p", {}, paso.resumen));
  if (paso.nodo === "Validar factura") {
    li.appendChild(h("ul", { class: "controles" },
      ...r.controles.map((c) => {
        const glifo = c.resultado === "ok" ? "✓" : c.resultado === "error" ? "✕" : "–";
        const palabra = c.resultado === "ok" ? "correcto" : c.resultado === "error" ? "con error" : "omitido";
        return h("li", { class: `control ${c.resultado}` },
          h("span", { class: "glifo", "aria-hidden": "true" }, glifo),
          h("span", { class: "control-texto" }, h("strong", {}, c.titulo), h("span", { class: "solo-lectores" }, ` (${palabra}). `), h("span", { class: "control-detalle" }, c.detalle)));
      })));
  }
  return li;
}

function pintarResultado(r: Respuesta): void {
  const cont = $("resultado");
  vaciar(cont);
  const e = etiquetaEstado(r);
  cont.appendChild(h("p", { class: `veredicto ${e.clase}` }, h("span", { class: "glifo", "aria-hidden": "true" }, r.estado === "aprobada" ? "✓" : "!"), e.texto));
  cont.appendChild(h("p", {}, `${r.comprobante ?? "Comprobante sin identificar"}${r.emisor === null ? "" : ` · ${r.emisor}`}`));
  cont.appendChild(h("p", { class: "nota" }, r.accion));
  if (r.errores.length > 0) {
    cont.appendChild(h("h4", {}, `${r.errores.length === 1 ? "Error encontrado" : "Errores encontrados"} (${r.errores.length})`));
    cont.appendChild(h("ol", { class: "errores" }, ...r.errores.map((x) => h("li", {}, h("code", {}, x.codigo), " ", x.mensaje))));
  }
  if (r.aviso !== null) {
    cont.appendChild(h("h4", {}, "Borrador de aviso al proveedor"));
    cont.appendChild(h("p", { class: "nota" }, "El flujo solo arma el texto: no hay correo conectado ni se envía a nadie."));
    cont.appendChild(h("div", { class: "aviso" }, h("p", { class: "aviso-asunto" }, h("span", {}, "Asunto: "), r.aviso.asunto), h("pre", {}, r.aviso.cuerpo)));
  }
  cont.appendChild(h("details", { class: "json" }, h("summary", {}, "Ver la respuesta JSON completa"), h("pre", {}, JSON.stringify(r, null, 2))));
}

function actualizarRegistro(): void {
  $("registro-n").textContent = String(registro.size);
  $<HTMLButtonElement>("vaciar").disabled = registro.size === 0;
}

function ejecutar(): void {
  const e = ejemplos[seleccion];
  if (e === undefined) return;
  const mia = ++marca;
  const r = procesarFactura(e.datos, { hoy: hoyArgentina(), registradas: registro });
  if (r.estado === "aprobada" && r.clave !== null) registro.add(r.clave);
  ultimas.set(e.archivo, r);
  actualizarRegistro();
  pintarSelector();
  const pasos = recorrer(flujo, r);
  const lista = $("pasos");
  vaciar(lista);
  vaciar($("resultado"));
  marcas = { visitados: new Set(), activo: null, aristas: new Set() };
  const mostrar = (i: number): void => {
    if (mia !== marca) return;
    const paso = pasos[i];
    if (paso === undefined) {
      pintarResultado(r);
      irAlResultado(); // recién ahora la sección tiene su alto final; antes la página no llegaría hasta ahí
      $("estado-vivo").textContent = `${r.comprobante ?? "Factura"}: ${etiquetaEstado(r).texto}.`;
      return;
    }
    lista.appendChild(pintarPaso(paso, r));
    marcarDiagrama(pasos, i);
    if (reducido()) mostrar(i + 1);
    else window.setTimeout(() => mostrar(i + 1), 420);
  };
  mostrar(0);
}

/** Lleva la vista a «3. Resultado» y mueve el foco a su encabezado (sin animación si se pidió reducirla). */
function irAlResultado(): void {
  const t = $("t-res");
  t.scrollIntoView({ behavior: reducido() ? "auto" : "smooth", block: "start" });
  t.focus({ preventScroll: true });
}

function ejecutarTodas(): void {
  registro.clear();
  ultimas.clear();
  const hoy = hoyArgentina();
  for (const e of ejemplos) {
    const r = procesarFactura(e.datos, { hoy, registradas: registro });
    if (r.estado === "aprobada" && r.clave !== null) registro.add(r.clave);
    ultimas.set(e.archivo, r);
  }
  const aprobadas = [...ultimas.values()].filter((r) => r.estado === "aprobada").length;
  limpiarEjecucion();
  actualizarRegistro();
  pintarSelector();
  $("estado-vivo").textContent = `Las ${ejemplos.length} facturas, en orden: ${aprobadas} aprobadas y ${ejemplos.length - aprobadas} con errores.`;
  $("resumen-lote").textContent = `Las ${ejemplos.length} facturas, en orden: ${aprobadas} aprobadas y ${ejemplos.length - aprobadas} con errores. Elija una para ver su recorrido.`;
}

// ---------- Ejecuciones reales ----------

const leerEjemplo = (archivo: string): Factura | undefined => ejemplos.find((e) => e.archivo === archivo)?.datos;

function pintarReales(): void {
  const meta = $("reales-meta");
  const cuerpo = $("reales-cuerpo");
  vaciar(cuerpo);
  if (reales.estado !== "realizadas" || reales.ejecuciones.length === 0) {
    meta.textContent = "Todavía no hay ejecuciones reales registradas.";
    return;
  }
  meta.textContent = `Ejecutadas el ${reales.fecha === null ? "—" : fechaHoraArgentina(reales.fecha)} contra n8n ${reales.n8n ?? "—"} local, con Node ${(reales.node ?? "—").replace(/^v(\d+).*/, "$1")}. Cada fila es la respuesta que devolvió el webhook; la última columna la compara con la validación de esta página.`;
  const previas = new Set<string>();
  const hoyReal = reales.hoy ?? hoyArgentina();
  const { total, coinciden } = contarCoincidencias(reales.ejecuciones, leerEjemplo, hoyReal);
  $("cifra-coinciden").textContent = `${coinciden} de ${total}`;
  for (const x of reales.ejecuciones) {
    const ej = ejemplos.find((e) => e.archivo === x.archivo);
    const coincidio = coincide(x, previas, leerEjemplo, hoyReal);
    const e1 = etiquetaEstado(x.respuesta);
    cuerpo.appendChild(
      h("tr", {},
        h("td", { "data-rotulo": "N.º" }, ej?.numero ?? "—"),
        h("td", { "data-rotulo": "Factura" }, ej?.titulo ?? x.archivo),
        h("td", { "data-rotulo": "Resultado" }, h("span", { class: `etiqueta ${e1.clase}` }, e1.texto)),
        h("td", { "data-rotulo": "Errores" }, x.respuesta.errores.length === 0 ? "—" : x.respuesta.errores.map((er) => er.codigo).join(", ")),
        h("td", { "data-rotulo": "HTTP · tiempo", class: "num" }, `${x.http} · ${x.milisegundos} ms`),
        h("td", { "data-rotulo": "Coincide" }, coincidio ? "Sí" : "No")),
    );
  }
}

// ---------- Tema ----------

function aplicarModo(modo: string | null): void {
  if (modo === "claro" || modo === "oscuro") document.documentElement.setAttribute("data-modo", modo);
  else document.documentElement.removeAttribute("data-modo");
}

function iniciarTema(): void {
  let guardado: string | null = null;
  try {
    guardado = localStorage.getItem("modo");
  } catch {
    guardado = null;
  }
  aplicarModo(guardado);
  $("tema").addEventListener("click", () => {
    const actual = document.documentElement.getAttribute("data-modo") ?? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "oscuro" : "claro");
    const nuevo = actual === "oscuro" ? "claro" : "oscuro";
    aplicarModo(nuevo);
    try {
      localStorage.setItem("modo", nuevo);
    } catch {
      /* sin almacenamiento: el cambio vale solo para esta visita */
    }
  });
}

// ---------- Arranque ----------

function iniciar(): void {
  iniciarTema();
  $<HTMLAnchorElement>("enlace-flujo").href = flujoUrl;
  $<HTMLAnchorElement>("enlace-repo").href = REPO;
  $<HTMLAnchorElement>("enlace-repo-pie").href = REPO;
  $<HTMLAnchorElement>("enlace-json-repo").href = `${REPO}/blob/main/workflows/facturas.json`;
  $("ejecutar").addEventListener("click", ejecutar);
  $("ejecutar-todas").addEventListener("click", ejecutarTodas);
  $("vaciar").addEventListener("click", () => {
    registro.clear();
    actualizarRegistro();
  });
  window.matchMedia("(max-width: 720px)").addEventListener("change", pintarDiagrama);
  pintarSelector();
  pintarFicha();
  pintarDiagrama();
  limpiarEjecucion();
  actualizarRegistro();
  pintarReales();
}

iniciar();
