import { describe, expect, it } from "vitest";
import realesJson from "../datos/ejecuciones-reales.json";
import { procesarFactura, type Respuesta } from "../src/validar.ts";
import { indice, leerFactura } from "./ayuda.ts";

interface Reales {
  estado: string;
  hoy: string | null;
  ejecuciones: { archivo: string; http: number; respuesta: Respuesta }[];
}
const reales = realesJson as unknown as Reales;

describe("ejecuciones reales en n8n (datos/ejecuciones-reales.json)", () => {
  it("están las 12, en el orden del índice, todas con HTTP 200", () => {
    expect(reales.estado).toBe("realizadas");
    expect(reales.ejecuciones.map((e) => e.archivo)).toEqual(indice.map((e) => e.archivo));
    expect(reales.ejecuciones.every((e) => e.http === 200)).toBe(true);
  });

  it("lo que respondió n8n es idéntico a lo que da src/validar.ts con la fecha de aquel día", () => {
    const registradas = new Set<string>();
    for (const e of reales.ejecuciones) {
      const local = procesarFactura(leerFactura(e.archivo), { hoy: reales.hoy ?? "", registradas });
      if (local.estado === "aprobada" && local.clave !== null) registradas.add(local.clave);
      expect(e.respuesta, e.archivo).toEqual(JSON.parse(JSON.stringify(local)));
    }
  });
});
