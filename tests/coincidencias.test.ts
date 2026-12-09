import { describe, expect, it } from "vitest";
import realesJson from "../datos/ejecuciones-reales.json";
import { coincide, contarCoincidencias, type EjecucionReal } from "../src/coincidencias.ts";
import { leerFactura } from "./ayuda.ts";

const reales = realesJson as unknown as { hoy: string; ejecuciones: EjecucionReal[] };
const factura = (archivo: string) => leerFactura(archivo);

describe("coincidencias con n8n", () => {
  it("las 12 respuestas reales coinciden", () => {
    const r = contarCoincidencias(reales.ejecuciones, factura, reales.hoy);
    expect(r).toEqual({ total: 12, coinciden: 12 });
  });
  it("una respuesta alterada no coincide", () => {
    const copia = JSON.parse(JSON.stringify(reales.ejecuciones)) as EjecucionReal[];
    copia[0]!.respuesta.estado = "con_errores";
    expect(contarCoincidencias(copia, factura, reales.hoy)).toEqual({ total: 12, coinciden: 11 });
    expect(coincide(copia[0]!, [], factura, reales.hoy)).toBe(false);
  });
});
