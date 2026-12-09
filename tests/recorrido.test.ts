import { describe, expect, it } from "vitest";
import { etiquetaTipo, recorrer, type Flujo } from "../src/recorrido.ts";
import { flujo, leerFactura as leer } from "./ayuda.ts";
import { procesarFactura } from "../src/validar.ts";

const ctx = { hoy: "2026-12-09", registradas: new Set<string>() };

describe("recorrer", () => {
  it("una factura aprobada pasa por la rama del Set", () => {
    const pasos = recorrer(flujo, procesarFactura(leer("01-aprobada-a-21"), ctx));
    expect(pasos.map((p) => p.nodo)).toEqual(["Recibir factura", "Validar factura", "¿Aprobada?", "Marcar como aprobada", "Responder"]);
    expect(pasos[2]?.salida).toBe(0);
    expect(pasos[1]?.resumen).toBe("9 controles correctos, 0 con error.");
  });
  it("una factura con errores pasa por la rama del aviso", () => {
    const pasos = recorrer(flujo, procesarFactura(leer("11-varios-errores"), ctx));
    expect(pasos.map((p) => p.nodo)).toEqual(["Recibir factura", "Validar factura", "¿Aprobada?", "Armar aviso al proveedor", "Responder"]);
    expect(pasos[2]?.salida).toBe(1);
    expect(pasos[3]?.resumen).toBe("Borrador de aviso armado con 3 observaciones.");
  });
  it("un cuerpo sin forma de factura omite controles y se dice", () => {
    const pasos = recorrer(flujo, procesarFactura({}, ctx));
    expect(pasos[1]?.resumen).toBe("0 controles correctos, 1 con error, 8 omitidos.");
  });
  it("no se cuelga si el grafo tiene un ciclo", () => {
    const ciclico: Flujo = {
      nodes: [
        { name: "A", type: "n8n-nodes-base.webhook", position: [0, 0] },
        { name: "B", type: "n8n-nodes-base.set", position: [1, 0] },
      ],
      connections: { A: { main: [[{ node: "B" }]] }, B: { main: [[{ node: "B" }]] } },
    };
    expect(recorrer(ciclico, procesarFactura({}, ctx))).toHaveLength(2);
  });
  it("nombra los tipos como n8n", () => {
    expect(etiquetaTipo("n8n-nodes-base.respondToWebhook")).toBe("Respond to Webhook");
    expect(etiquetaTipo("n8n-nodes-base.otra")).toBe("otra");
  });
});
