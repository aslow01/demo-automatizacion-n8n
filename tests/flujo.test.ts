import { describe, expect, it } from "vitest";
import { procesarFactura } from "../src/validar.ts";
import { flujo, indice, leerFactura, type NodoCompleto as Nodo } from "./ayuda.ts";

// Emula lo justo de n8n para ejecutar los nodos Code del flujo exportado, tal como están en workflows/facturas.json,
// y comprueba que dan lo mismo que la función `procesarFactura` de src/validar.ts.

const facturas = indice.map((e) => leerFactura(e.archivo));

const nodo = (nombre: string): Nodo => {
  const n = flujo.nodes.find((x) => x.name === nombre);
  if (n === undefined) throw new Error(`Falta el nodo ${nombre}`);
  return n;
};

type Json = Record<string, unknown>;

function ejecutarCode(n: Nodo, json: Json, estatico: Json): Json {
  const jsCode = n.parameters["jsCode"] as string;
  const f = new Function("$input", "$getWorkflowStaticData", `"use strict";\n${jsCode}`);
  const salida = f({ first: () => ({ json }) }, () => estatico) as { json: Json }[];
  expect(salida).toHaveLength(1);
  return (salida[0] as { json: Json }).json;
}

/** Recorre el flujo como lo haría n8n: webhook → validar → IF → rama → responder. */
function ejecutarFlujo(body: unknown, estatico: Json): Json {
  const validado = ejecutarCode(nodo("Validar factura"), { body }, estatico);
  const siEsAprobada = nodo("¿Aprobada?").parameters["conditions"] as { conditions: { rightValue: string }[] };
  const aprobada = validado["estado"] === siEsAprobada.conditions[0]?.rightValue;
  const destinos = flujo.connections["¿Aprobada?"]?.main ?? [];
  const siguiente = (aprobada ? destinos[0] : destinos[1])?.[0]?.node as string;
  if (siguiente === "Marcar como aprobada") {
    const asignaciones = (nodo(siguiente).parameters["assignments"] as { assignments: { name: string; value: string }[] }).assignments;
    return { ...validado, ...Object.fromEntries(asignaciones.map((a) => [a.name, a.value])) };
  }
  return ejecutarCode(nodo(siguiente), validado, estatico);
}

describe("flujo exportado (workflows/facturas.json)", () => {
  it("tiene los nodos y las conexiones previstas", () => {
    expect(flujo.nodes.map((n) => n.type)).toEqual([
      "n8n-nodes-base.webhook",
      "n8n-nodes-base.code",
      "n8n-nodes-base.if",
      "n8n-nodes-base.set",
      "n8n-nodes-base.code",
      "n8n-nodes-base.respondToWebhook",
    ]);
    expect(nodo("Recibir factura").parameters["path"]).toBe("factura");
    expect(nodo("Recibir factura").parameters["httpMethod"]).toBe("POST");
    expect(nodo("Recibir factura").parameters["responseMode"]).toBe("responseNode");
  });

  it("no lleva credenciales ni llamadas de red", () => {
    const texto = JSON.stringify(flujo);
    expect(texto).not.toMatch(/credentials/i);
    expect(texto).not.toMatch(/https?:\/\//i);
    expect(texto).not.toMatch(/\b(fetch|XMLHttpRequest|require|eval)\s*\(/);
  });

  it("los nodos Code dan lo mismo que procesarFactura para las 12 facturas, en orden y con registro de aprobadas", () => {
    const estatico: Json = {};
    const registradas = new Set<string>();
    const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });
    for (const f of facturas) {
      const esperado = procesarFactura(f, { hoy, registradas });
      if (esperado.estado === "aprobada" && esperado.clave !== null) registradas.add(esperado.clave);
      expect(ejecutarFlujo(f, estatico)).toEqual(JSON.parse(JSON.stringify(esperado)));
    }
    expect(Object.keys((estatico["aprobadas"] ?? {}) as Json)).toHaveLength(registradas.size);
  });

  it("resiste un cuerpo vacío o que no es una factura", () => {
    for (const cuerpo of [undefined, null, "texto", 7, []]) {
      const r = ejecutarFlujo(cuerpo, {});
      expect(r["estado"]).toBe("con_errores");
      expect((r["errores"] as { codigo: string }[]).map((e) => e.codigo)).toEqual(["estructura"]);
    }
  });
});
