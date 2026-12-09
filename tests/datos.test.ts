import { describe, expect, it } from "vitest";
import { cuitValido, validarFactura } from "../src/validar.ts";
import { indice, leerFactura } from "./ayuda.ts";


describe("las 12 facturas de ejemplo", () => {
  it("son 12, con mezcla de aprobadas y con errores", () => {
    expect(indice).toHaveLength(12);
    expect(indice.filter((e) => e.esperado === "aprobada").length).toBeGreaterThanOrEqual(5);
    expect(indice.filter((e) => e.esperado === "con_errores").length).toBeGreaterThanOrEqual(5);
  });

  it("procesadas en orden dan lo que dice el índice (registro de aprobadas incluido)", () => {
    const registradas = new Set<string>();
    for (const e of indice) {
      const r = validarFactura(leerFactura(e.archivo), { hoy: "2026-12-09", registradas });
      expect({ archivo: e.archivo, estado: r.estado, errores: r.errores.map((x) => x.codigo) }).toEqual({
        archivo: e.archivo,
        estado: e.esperado,
        errores: e.errores,
      });
      if (r.estado === "aprobada" && r.clave !== null) registradas.add(r.clave);
    }
  });

  it("el duplicado solo se detecta si la original ya se procesó", () => {
    const duplicada = leerFactura("10-duplicada");
    expect(validarFactura(duplicada, { hoy: "2026-12-09", registradas: new Set() }).estado).toBe("aprobada");
  });

  it("todos los CUIT de los ejemplos válidos son ficticios (30-700000xx o el de la persona de ejemplo) y los inválidos lo son a propósito", () => {
    for (const e of indice) {
      const f = leerFactura(e.archivo) as { emisor: { cuit: string }; receptor: { cuit: string } };
      for (const cuit of [f.emisor.cuit, f.receptor.cuit]) {
        expect(cuit.startsWith("30-700000") || cuit === "20-12345678-6").toBe(true);
      }
    }
    expect(cuitValido("30-70000006-8")).toBe(false);
  });
});
