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
