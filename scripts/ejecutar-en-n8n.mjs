// Manda las 12 facturas de datos/facturas/ (en el orden del índice) al webhook de un n8n que tenga el flujo activo,
// y guarda las respuestas reales en datos/ejecuciones-reales.json.
//
// Uso: node scripts/ejecutar-en-n8n.mjs [url] [--n8n=2.50.8] [--entorno="texto"]
// Por defecto la URL es http://127.0.0.1:5678/webhook/factura (n8n local). Solo se aceptan direcciones de esta máquina:
// la demo no manda datos a ningún otro lado.
import { readFileSync, writeFileSync } from "node:fs";

const raiz = new URL("../", import.meta.url);
const args = process.argv.slice(2);
const url = args.find((a) => !a.startsWith("--")) ?? "http://127.0.0.1:5678/webhook/factura";
const opcion = (nombre) => args.find((a) => a.startsWith(`--${nombre}=`))?.slice(nombre.length + 3) ?? null;

const destino = new URL(url);
if (!["127.0.0.1", "localhost"].includes(destino.hostname)) {
  console.error("Solo se admite 127.0.0.1 o localhost como destino.");
  process.exit(1);
}

const indice = JSON.parse(readFileSync(new URL("datos/indice.json", raiz), "utf8"));
const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });

async function enviar(cuerpoTexto) {
  const inicio = performance.now();
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: cuerpoTexto, signal: AbortSignal.timeout(15000) });
  const milisegundos = Math.round(performance.now() - inicio);
  const texto = await res.text();
  let respuesta;
  try {
    respuesta = JSON.parse(texto);
  } catch {
    respuesta = texto.slice(0, 300);
  }
  return { http: res.status, milisegundos, respuesta };
}

const ejecuciones = [];
for (const e of indice) {
  const cuerpo = readFileSync(new URL(`datos/facturas/${e.archivo}`, raiz), "utf8");
  ejecuciones.push({ archivo: e.archivo, ...(await enviar(cuerpo)) });
  console.log(`${e.archivo}: ${ejecuciones.at(-1).respuesta?.estado ?? "?"}`);
}

// Dos entradas hostiles, para dejar a la vista cómo responde el flujo.
const extras = [];
for (const [descripcion, cuerpo] of [
  ["Objeto vacío {}", "{}"],
  ["JSON roto", '{"emisor": '],
]) {
  extras.push({ descripcion, ...(await enviar(cuerpo)) });
}

const salida = {
  estado: "realizadas",
  fecha: new Date().toISOString(),
  hoy,
  n8n: opcion("n8n"),
  node: process.version,
  entorno: opcion("entorno") ?? "n8n local, solo en 127.0.0.1",
  endpoint: url,
  ejecuciones,
  extras,
};
writeFileSync(new URL("datos/ejecuciones-reales.json", raiz), `${JSON.stringify(salida, null, 2)}\n`);
console.log(`Se guardaron ${ejecuciones.length} ejecuciones en datos/ejecuciones-reales.json`);
