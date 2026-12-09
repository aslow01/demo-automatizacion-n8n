// Arma workflows/facturas.json (el flujo importable en n8n) con la validación de src/validar.ts compilada adentro.
// Así la lógica que prueban los tests y la que corre en el navegador de la demo es, literalmente, la que ejecuta el nodo Code.
//
// Uso:  node scripts/generar-flujo.mjs              escribe workflows/facturas.json
//       node scripts/generar-flujo.mjs --verificar  falla si el archivo no coincide con lo que se generaría hoy
import { readFileSync, writeFileSync } from "node:fs";
import ts from "typescript";

const raiz = new URL("../", import.meta.url);
const SALIDA = new URL("workflows/facturas.json", raiz);

/** TypeScript → JavaScript sin `export` (el nodo Code no es un módulo). */
function compilarValidacion() {
  const fuente = readFileSync(new URL("src/validar.ts", raiz), "utf8").replace(/^export /gm, "");
  if (/^\s*import\s/m.test(fuente)) throw new Error("src/validar.ts no puede tener imports: se inyecta tal cual en el nodo Code.");
  const { outputText } = ts.transpileModule(fuente, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, removeComments: true },
  });
  return outputText.trim();
}

const CABECERA = "// ---- Generado desde src/validar.ts por scripts/generar-flujo.mjs: no editar a mano ----";
const PIE = "// ---- Fin de la lógica compartida ----";

function codigoValidar(logica) {
  return [
    CABECERA,
    logica,
    PIE,
    "",
    "// Registro de facturas aprobadas: persiste entre ejecuciones del flujo activo (no en las pruebas manuales del editor).",
    "const registro = $getWorkflowStaticData('global');",
    "if (typeof registro.aprobadas !== 'object' || registro.aprobadas === null) registro.aprobadas = {};",
    "// Fecha de hoy en Argentina, formato AAAA-MM-DD.",
    "const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' });",
    "// El cuerpo del POST llega en `body`; se trata como entrada hostil: validarFactura no lanza ante datos raros.",
    "const entrada = $input.first().json.body;",
    "const resultado = validarFactura(entrada, { hoy, registradas: new Set(Object.keys(registro.aprobadas)) });",
    "if (resultado.estado === 'aprobada' && resultado.clave !== null) registro.aprobadas[resultado.clave] = hoy;",
    "return [{ json: { ...resultado, aviso: null } }];",
  ].join("\n");
}

function codigoAviso(logica) {
  return [
    CABECERA,
    logica,
    PIE,
    "",
    "const resultado = $input.first().json;",
    "return [{ json: { ...resultado, aviso: armarAviso(resultado), accion: ACCIONES[resultado.estado] } }];",
  ].join("\n");
}

export function armarFlujo() {
  const logica = compilarValidacion();
  const { ACCIONES } = new Function(`${logica}\nreturn { ACCIONES };`)();

  const nodos = [
    {
      parameters: { httpMethod: "POST", path: "factura", responseMode: "responseNode", options: {} },
      id: "5b0c1f6e-0001-4a10-9c11-000000000001",
      name: "Recibir factura",
      type: "n8n-nodes-base.webhook",
      typeVersion: 2,
      position: [0, 200],
      webhookId: "5b0c1f6e-0001-4a10-9c11-0000000000aa",
      notes: "POST /webhook/factura con el JSON de la factura ya extraída.",
    },
    {
      parameters: { jsCode: codigoValidar(logica) },
      id: "5b0c1f6e-0002-4a10-9c11-000000000002",
      name: "Validar factura",
      type: "n8n-nodes-base.code",
      typeVersion: 2,
      position: [280, 200],
      notes: "Nueve controles: estructura, CUIT de emisor y receptor, comprobante, alícuotas, IVA contra el neto, total, fecha y duplicado.",
    },
    {
      parameters: {
        conditions: {
          options: { caseSensitive: true, leftValue: "", typeValidation: "strict", version: 2 },
          conditions: [
            {
              id: "5b0c1f6e-0003-4a10-9c11-0000000000c1",
              leftValue: "={{ $json.estado }}",
              rightValue: "aprobada",
              operator: { type: "string", operation: "equals" },
            },
          ],
          combinator: "and",
        },
        options: {},
      },
      id: "5b0c1f6e-0003-4a10-9c11-000000000003",
      name: "¿Aprobada?",
      type: "n8n-nodes-base.if",
      typeVersion: 2.2,
      position: [560, 200],
      notes: "Clasifica: sin errores va arriba; con algún error, abajo.",
    },
    {
      parameters: {
        assignments: {
          assignments: [
            { id: "5b0c1f6e-0004-4a10-9c11-0000000000a1", name: "accion", value: ACCIONES.aprobada, type: "string" },
          ],
        },
        includeOtherFields: true,
        options: {},
      },
      id: "5b0c1f6e-0004-4a10-9c11-000000000004",
      name: "Marcar como aprobada",
      type: "n8n-nodes-base.set",
      typeVersion: 3.4,
      position: [840, 80],
      notes: "Agrega la acción. En un caso real aquí iría la carga al sistema contable.",
    },
    {
      parameters: { jsCode: codigoAviso(logica) },
      id: "5b0c1f6e-0005-4a10-9c11-000000000005",
      name: "Armar aviso al proveedor",
      type: "n8n-nodes-base.code",
      typeVersion: 2,
      position: [840, 320],
      notes: "Arma el borrador con la lista de errores. No se envía: no hay correo conectado.",
    },
    {
      parameters: { respondWith: "firstIncomingItem", options: {} },
      id: "5b0c1f6e-0006-4a10-9c11-000000000006",
      name: "Responder",
      type: "n8n-nodes-base.respondToWebhook",
      typeVersion: 1.1,
      position: [1120, 200],
      notes: "Devuelve el resultado como JSON a quien hizo el POST.",
    },
  ];
  const enlace = (node, index = 0) => ({ node, type: "main", index });
  const conexiones = {
    "Recibir factura": { main: [[enlace("Validar factura")]] },
    "Validar factura": { main: [[enlace("¿Aprobada?")]] },
    "¿Aprobada?": { main: [[enlace("Marcar como aprobada")], [enlace("Armar aviso al proveedor")]] },
    "Marcar como aprobada": { main: [[enlace("Responder")]] },
    "Armar aviso al proveedor": { main: [[enlace("Responder")]] },
  };
  return {
    name: "Automatización de facturas (demo)",
    nodes: nodos,
    pinData: {},
    connections: conexiones,
    active: false,
    settings: { executionOrder: "v1" },
    versionId: "5b0c1f6e-0000-4a10-9c11-00000000ffff",
    meta: { templateCredsSetupCompleted: true },
    id: "demoFacturasFicticias",
    tags: [],
  };
}

const texto = `${JSON.stringify(armarFlujo(), null, 2)}\n`;

if (process.argv.includes("--verificar")) {
  const actual = readFileSync(SALIDA, "utf8");
  if (actual !== texto) {
    console.error("workflows/facturas.json no coincide con src/validar.ts. Ejecute `npm run flujo` y revise el cambio.");
    process.exit(1);
  }
  console.log("workflows/facturas.json está al día con src/validar.ts.");
} else {
  writeFileSync(SALIDA, texto);
  console.log("Se escribió workflows/facturas.json");
}
