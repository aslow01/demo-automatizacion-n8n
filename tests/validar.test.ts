import { describe, expect, it } from "vitest";
import { ACCIONES, armarAviso, cuitValido, normalizarCuit, procesarFactura, validarFactura } from "../src/validar.ts";

const HOY = "2026-12-09";
const SIN_REGISTRO = new Set<string>();

function base() {
  return {
    emisor: { cuit: "30-70000001-6", razonSocial: "Tornillos de Mentira S.R.L." },
    receptor: { cuit: "30-70000010-5", razonSocial: "Comercial Ejemplo S.A." },
    tipo: "A",
    puntoVenta: 3,
    numero: 1234,
    fecha: "2026-11-20",
    neto: 1000,
    iva: [{ alicuota: 21, base: 1000, importe: 210 }],
    total: 1210,
  };
}

const ctx = (registradas: ReadonlySet<string> = SIN_REGISTRO) => ({ hoy: HOY, registradas });
const codigosConError = (entrada: unknown, registradas?: ReadonlySet<string>) =>
  validarFactura(entrada, ctx(registradas)).errores.map((e) => e.codigo);

describe("CUIT", () => {
  it("acepta CUIT con dígito verificador correcto, con o sin guiones", () => {
    expect(cuitValido("30700000016")).toBe(true);
    expect(cuitValido("30-70000001-6")).toBe(true);
    expect(cuitValido("20123456786")).toBe(true);
  });
  it("rechaza dígito verificador equivocado, largo distinto y basura", () => {
    expect(cuitValido("30700000017")).toBe(false);
    expect(cuitValido("3070000001")).toBe(false);
    expect(cuitValido("307000000166")).toBe(false);
    expect(cuitValido("30-7000000a-6")).toBe(false);
    expect(cuitValido("")).toBe(false);
  });
  it("rechaza el cuerpo que no admite dígito (resto 10)", () => {
    expect(cuitValido("20333333300")).toBe(false);
    expect(cuitValido("20333333309")).toBe(false);
  });
  it("normaliza quitando guiones y espacios", () => {
    expect(normalizarCuit(" 30-70000001-6 ")).toBe("30700000016");
  });
});

describe("validarFactura: caso feliz", () => {
  it("aprueba una factura A correcta con 21 %", () => {
    const r = validarFactura(base(), ctx());
    expect(r.estado).toBe("aprobada");
    expect(r.errores).toEqual([]);
    expect(r.comprobante).toBe("Factura A 0003-00001234");
    expect(r.clave).toBe("30700000016-00003-00001234");
    expect(r.controles.every((c) => c.resultado === "ok")).toBe(true);
  });
  it("aprueba varias alícuotas (21, 10,5 y 27)", () => {
    const f = {
      ...base(),
      neto: 1000,
      iva: [
        { alicuota: 21, base: 500, importe: 105 },
        { alicuota: 10.5, base: 300, importe: 31.5 },
        { alicuota: 27, base: 200, importe: 54 },
      ],
      total: 1190.5,
    };
    expect(validarFactura(f, ctx()).estado).toBe("aprobada");
  });
  it("aprueba una factura C sin IVA discriminado", () => {
    const f = { ...base(), tipo: "C", iva: [], total: 1000 };
    expect(validarFactura(f, ctx()).estado).toBe("aprobada");
  });
});

describe("validarFactura: errores", () => {
  it("CUIT del emisor con dígito verificador equivocado", () => {
    const f = { ...base(), emisor: { ...base().emisor, cuit: "30-70000001-7" } };
    expect(codigosConError(f)).toEqual(["cuit_emisor"]);
  });
  it("CUIT del receptor inválido", () => {
    const f = { ...base(), receptor: { ...base().receptor, cuit: "12345" } };
    expect(codigosConError(f)).toEqual(["cuit_receptor"]);
  });
  it("neto + IVA distinto del total", () => {
    expect(codigosConError({ ...base(), total: 1300 })).toEqual(["total"]);
  });
  it("tolera un centavo de diferencia en el total y no dos", () => {
    expect(codigosConError({ ...base(), total: 1210.01 })).toEqual([]);
    expect(codigosConError({ ...base(), total: 1209.99 })).toEqual([]);
    expect(codigosConError({ ...base(), total: 1210.02 })).toEqual(["total"]);
  });
  it("alícuota que no es 21, 10,5 ni 27", () => {
    const f = { ...base(), iva: [{ alicuota: 19, base: 1000, importe: 190 }], total: 1190 };
    expect(codigosConError(f)).toEqual(["alicuotas"]);
  });
  it("importe de IVA que no corresponde a la base y la alícuota", () => {
    const f = { ...base(), iva: [{ alicuota: 21, base: 1000, importe: 100 }], total: 1100 };
    expect(codigosConError(f)).toEqual(["iva_calculo"]);
  });
  it("bases de IVA que no suman el neto", () => {
    const f = { ...base(), iva: [{ alicuota: 21, base: 900, importe: 189 }], total: 1189 };
    expect(codigosConError(f)).toEqual(["iva_calculo"]);
  });
  it("factura C con IVA discriminado", () => {
    expect(codigosConError({ ...base(), tipo: "C" })).toEqual(["iva_calculo"]);
  });
  it("factura A o B sin ninguna línea de IVA", () => {
    expect(codigosConError({ ...base(), iva: [], total: 1000 })).toEqual(["iva_calculo"]);
  });
  it("fecha futura, y hoy sí vale", () => {
    expect(codigosConError({ ...base(), fecha: "2026-12-10" })).toEqual(["fecha"]);
    expect(codigosConError({ ...base(), fecha: HOY })).toEqual([]);
  });
  it("fecha inexistente", () => {
    expect(codigosConError({ ...base(), fecha: "2026-02-30" })).toEqual(["fecha"]);
    expect(codigosConError({ ...base(), fecha: "20/11/2026" })).toEqual(["fecha"]);
  });
  it("tipo de comprobante, punto de venta y número fuera de rango", () => {
    expect(codigosConError({ ...base(), tipo: "Z" })).toContain("comprobante");
    expect(codigosConError({ ...base(), puntoVenta: 0 })).toEqual(["comprobante"]);
    expect(codigosConError({ ...base(), puntoVenta: 100000 })).toEqual(["comprobante"]);
    expect(codigosConError({ ...base(), numero: 0 })).toEqual(["comprobante"]);
    expect(codigosConError({ ...base(), numero: 1.5 })).toEqual(["comprobante"]);
  });
  it("duplicado por CUIT + punto de venta + número, aunque cambie el formato del CUIT", () => {
    const registradas = new Set(["30700000016-00003-00001234"]);
    const f = { ...base(), tipo: "B", fecha: "2026-11-25" };
    expect(codigosConError(f, registradas)).toEqual(["duplicado"]);
    expect(codigosConError({ ...f, numero: 1235 }, registradas)).toEqual([]);
  });
  it("acumula todos los errores, en el orden de los controles", () => {
    const f = {
      ...base(),
      receptor: { ...base().receptor, cuit: "1" },
      fecha: "2030-01-01",
      total: 5000,
    };
    expect(codigosConError(f)).toEqual(["cuit_receptor", "total", "fecha"]);
  });
});

describe("validarFactura: entradas hostiles", () => {
  it.each([
    ["null", null],
    ["un texto", "factura"],
    ["una lista", []],
    ["un objeto vacío", {}],
    ["un número", 42],
  ])("rechaza %s con un error de estructura y sin lanzar", (_n, entrada) => {
    const r = validarFactura(entrada, ctx());
    expect(r.estado).toBe("con_errores");
    expect(r.errores.map((e) => e.codigo)).toEqual(["estructura"]);
    expect(r.clave).toBeNull();
    expect(r.controles.filter((c) => c.resultado === "omitido")).toHaveLength(8);
  });
  it("rechaza tipos equivocados y números no finitos", () => {
    expect(codigosConError({ ...base(), neto: "1000" })).toEqual(["estructura"]);
    expect(codigosConError({ ...base(), neto: Number.NaN })).toEqual(["estructura"]);
    expect(codigosConError({ ...base(), total: Number.POSITIVE_INFINITY })).toEqual(["estructura"]);
    expect(codigosConError({ ...base(), neto: -5 })).toEqual(["estructura"]);
    expect(codigosConError({ ...base(), iva: "x" })).toEqual(["estructura"]);
  });
  it("limita la cantidad de líneas de IVA y el largo de los textos", () => {
    const muchas = Array.from({ length: 11 }, () => ({ alicuota: 21, base: 1, importe: 0.21 }));
    expect(codigosConError({ ...base(), iva: muchas })).toEqual(["estructura"]);
    const f = { ...base(), emisor: { cuit: "30-70000001-6", razonSocial: "x".repeat(500) } };
    expect(codigosConError(f)).toEqual(["estructura"]);
  });
  it("limita el largo de «tipo» y no hace eco de textos enormes", () => {
    const r = validarFactura({ ...base(), tipo: "Z".repeat(5000) }, ctx());
    expect(r.errores.map((e) => e.codigo)).toEqual(["estructura"]);
    expect(JSON.stringify(r).length).toBeLessThan(3000);
    expect(codigosConError({ ...base(), tipo: "A".repeat(121) })).toEqual(["estructura"]);
  });
  it("no se rompe con propiedades especiales ni modifica la entrada", () => {
    const f = JSON.parse('{"__proto__":{"x":1},"emisor":{"cuit":"1","razonSocial":"A"}}');
    expect(() => validarFactura(f, ctx())).not.toThrow();
    const original = base();
    const copia = structuredClone(original);
    validarFactura(original, ctx());
    expect(original).toEqual(copia);
  });
});

describe("armarAviso", () => {
  it("no arma aviso para una factura aprobada", () => {
    expect(armarAviso(validarFactura(base(), ctx()))).toBeNull();
  });
  it("arma un borrador con el comprobante y cada error", () => {
    const f = { ...base(), total: 1300, fecha: "2031-01-01" };
    const aviso = armarAviso(validarFactura(f, ctx()));
    expect(aviso).not.toBeNull();
    expect(aviso?.asunto).toBe("Observaciones sobre la Factura A 0003-00001234");
    expect(aviso?.destinatario).toBe("Tornillos de Mentira S.R.L.");
    expect(aviso?.cuerpo).toContain("Estimados Tornillos de Mentira S.R.L.:");
    expect(aviso?.cuerpo).toContain("1. ");
    expect(aviso?.cuerpo).toContain("2. ");
    expect(aviso?.cuerpo).not.toContain("3. ");
    expect(aviso?.cuerpo).toContain("borrador");
  });
  it("normaliza saltos de línea y espacios repetidos de la razón social en el saludo", () => {
    const f = { ...base(), total: 1300, emisor: { ...base().emisor, razonSocial: "  Tornillos\r\n\n  de   Mentira\tS.R.L.\n" } };
    const aviso = armarAviso(validarFactura(f, ctx()));
    expect(aviso?.cuerpo.split("\n")[0]).toBe("Estimados Tornillos de Mentira S.R.L.:");
    expect(aviso?.destinatario).toBe("Tornillos de Mentira S.R.L.");
  });
  it("una razón social de solo espacios usa el saludo genérico", () => {
    const f = { ...base(), total: 1300, emisor: { ...base().emisor, razonSocial: " \n\t " } };
    expect(armarAviso(validarFactura(f, ctx()))?.cuerpo.split("\n")[0]).toBe("Estimados proveedores:");
  });
  it("los importes de los mensajes llevan separador de miles: «$ 20.000,00»", () => {
    const f = { ...base(), neto: 20000, iva: [{ alicuota: 21, base: 20000, importe: 4200 }], total: 99999.5 };
    const total = validarFactura(f, ctx()).errores.find((e) => e.codigo === "total")?.mensaje ?? "";
    expect(total).toBe("El total no cierra: neto $ 20.000,00 + IVA $ 4.200,00 da $ 24.200,00 y la factura dice $ 99.999,50.");
    const g = { ...base(), neto: 1234567.89, iva: [{ alicuota: 21, base: 1000000, importe: 1 }], total: 5 };
    const iva = validarFactura(g, ctx()).errores.find((e) => e.codigo === "iva_calculo")?.mensaje ?? "";
    expect(iva).toContain("las bases suman $ 1.000.000,00 y el neto es $ 1.234.567,89");
    expect(iva).toContain("debería ser $ 210.000,00 y figura $ 1,00");
  });
  it("sin emisor legible usa un saludo genérico", () => {
    const aviso = armarAviso(validarFactura({}, ctx()));
    expect(aviso?.destinatario).toBeNull();
    expect(aviso?.cuerpo).toContain("Estimados proveedores:");
  });
});

describe("procesarFactura", () => {
  it("aprobada: sin aviso y con la acción de registrar", () => {
    const r = procesarFactura(base(), ctx());
    expect(r.estado).toBe("aprobada");
    expect(r.aviso).toBeNull();
    expect(r.accion).toBe(ACCIONES.aprobada);
  });
  it("con errores: con aviso y con la acción de avisar", () => {
    const r = procesarFactura({ ...base(), total: 1 }, ctx());
    expect(r.estado).toBe("con_errores");
    expect(r.aviso?.cuerpo).toContain("no cierra");
    expect(r.accion).toBe(ACCIONES.con_errores);
  });
});
