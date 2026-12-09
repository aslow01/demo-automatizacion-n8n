import { describe, expect, it } from "vitest";
import { fechaCorta, hoyArgentina, importe } from "../src/formato.ts";

describe("formato", () => {
  it("importe con miles y coma decimal", () => {
    expect(importe(1234.5)).toBe("1.234,50");
    expect(importe(0)).toBe("0,00");
  });
  it("fecha corta", () => {
    expect(fechaCorta("2026-11-20")).toBe("20/11/2026");
    expect(fechaCorta("mañana")).toBe("mañana");
  });
  it("hoy en Argentina cambia de día a las 03:00 UTC", () => {
    expect(hoyArgentina(new Date("2026-12-09T02:59:00Z"))).toBe("2026-12-08");
    expect(hoyArgentina(new Date("2026-12-09T03:00:00Z"))).toBe("2026-12-09");
  });
});

import { fechaHoraArgentina } from "../src/formato.ts";

describe("fecha y hora de Argentina", () => {
  it("convierte el ISO en UTC a UTC-3", () => {
    expect(fechaHoraArgentina("2026-12-09T20:03:06.577Z")).toBe("9/12/2026, 17:03 (hora de Argentina)");
  });
  it("cruza de día hacia atrás", () => {
    expect(fechaHoraArgentina("2026-01-01T01:05:00Z")).toBe("31/12/2025, 22:05 (hora de Argentina)");
  });
  it("si no es una fecha válida devuelve el texto tal cual", () => {
    expect(fechaHoraArgentina("ayer")).toBe("ayer");
  });
});
