// Validación de una factura ya extraída (JSON). TypeScript puro, sin DOM ni dependencias:
// la misma lógica corre en las pruebas, en el navegador de la demo y, compilada, dentro del nodo Code del flujo de n8n
// (scripts/generar-flujo.mjs). Reglas del archivo para que esa inyección funcione: todo lo exportado va como
// `export function|const|interface|type` al comienzo de línea, y no hay `import`.

export const ALICUOTAS_VALIDAS: readonly number[] = [21, 10.5, 27];
export const TIPOS_VALIDOS: readonly string[] = ["A", "B", "C"];
/** Tolerancia de las comparaciones de importes: un centavo. */
export const TOLERANCIA_CENTAVOS = 1;
const MAX_LINEAS_IVA = 10;
const MAX_TEXTO = 120;

export interface LineaIva {
  alicuota: number;
  base: number;
  importe: number;
}

export interface Factura {
  emisor: { cuit: string; razonSocial: string };
  receptor: { cuit: string; razonSocial: string };
  tipo: string;
  puntoVenta: number;
  numero: number;
  fecha: string;
  neto: number;
  iva: LineaIva[];
  total: number;
}

export type CodigoControl =
  | "estructura"
  | "cuit_emisor"
  | "cuit_receptor"
  | "comprobante"
  | "alicuotas"
  | "iva_calculo"
  | "total"
  | "fecha"
  | "duplicado";

export interface Control {
  codigo: CodigoControl;
  titulo: string;
  resultado: "ok" | "error" | "omitido";
  detalle: string;
}

export interface ErrorFactura {
  codigo: CodigoControl;
  mensaje: string;
}

export interface Resultado {
  estado: "aprobada" | "con_errores";
  /** «Factura A 0003-00001234», o null si la estructura no permite armarlo. */
  comprobante: string | null;
  /** Razón social del emisor, si se pudo leer. */
  emisor: string | null;
  /** CUIT del emisor sin guiones + punto de venta + número: identifica la factura para detectar duplicados. */
  clave: string | null;
  controles: Control[];
  errores: ErrorFactura[];
}

export interface Contexto {
  /** Fecha de hoy, «AAAA-MM-DD». */
  hoy: string;
  /** Claves de las facturas ya aprobadas. */
  registradas: ReadonlySet<string>;
}

export interface Aviso {
  destinatario: string | null;
  asunto: string;
  cuerpo: string;
}

const TITULOS: Record<CodigoControl, string> = {
  estructura: "Estructura y tipos de datos",
  cuit_emisor: "CUIT del emisor",
  cuit_receptor: "CUIT del receptor",
  comprobante: "Tipo, punto de venta y número",
  alicuotas: "Alícuotas de IVA permitidas",
  iva_calculo: "IVA coherente con el neto",
  total: "Neto + IVA = total",
  fecha: "Fecha no futura",
  duplicado: "Factura no duplicada",
};

const ORDEN: readonly CodigoControl[] = [
  "estructura",
  "cuit_emisor",
  "cuit_receptor",
  "comprobante",
  "alicuotas",
  "iva_calculo",
  "total",
  "fecha",
  "duplicado",
];

// ---------- CUIT ----------

export function normalizarCuit(texto: string): string {
  return texto.replace(/[\s-]/g, "");
}

/** 11 dígitos y dígito verificador por módulo 11 (pesos 5,4,3,2,7,6,5,4,3,2). */
export function cuitValido(texto: string): boolean {
  const cuit = normalizarCuit(texto);
  if (!/^\d{11}$/.test(cuit)) return false;
  const pesos = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  let suma = 0;
  for (let i = 0; i < 10; i++) suma += Number(cuit[i]) * (pesos[i] ?? 0);
  const resto = 11 - (suma % 11);
  if (resto === 10) return false; // el cuerpo no admite dígito: no existe un CUIT con esos diez números
  const esperado = resto === 11 ? 0 : resto;
  return esperado === Number(cuit[10]);
}

function formatearCuit(texto: string): string {
  const c = normalizarCuit(texto);
  return /^\d{11}$/.test(c) ? `${c.slice(0, 2)}-${c.slice(2, 10)}-${c.slice(10)}` : texto;
}

// ---------- Utilidades ----------

function centavos(importe: number): number {
  return Math.round(importe * 100);
}

function iguales(a: number, b: number): boolean {
  return Math.abs(centavos(a) - centavos(b)) <= TOLERANCIA_CENTAVOS;
}

/** Formato argentino con separador de miles: 20000 → «20.000,00». A mano (sin Intl) para que sea idéntico dentro del nodo Code de n8n. */
function dinero(importe: number): string {
  const [entera = "0", decimales = "00"] = importe.toFixed(2).split(".");
  return `${entera.replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${decimales}`;
}

/** Une los espacios y saltos de línea repetidos: un texto de entrada no puede romper el formato del aviso. */
function sinEspaciosDeMas(texto: string): string {
  return texto.replace(/\s+/g, " ").trim();
}

function alicuotaTexto(alicuota: number): string {
  return String(alicuota).replace(".", ",");
}

function esObjeto(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

function esTexto(x: unknown): x is string {
  return typeof x === "string" && x.length > 0 && x.length <= MAX_TEXTO;
}

function esImporte(x: unknown): x is number {
  return typeof x === "number" && Number.isFinite(x) && x >= 0 && x < 1e13;
}

function fechaValida(texto: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);
  if (m === null) return false;
  const [anio, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(anio, mes - 1, dia));
  return d.getUTCFullYear() === anio && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia;
}

function comprobanteTexto(f: Factura): string {
  const pv = String(f.puntoVenta).padStart(4, "0");
  const num = String(f.numero).padStart(8, "0");
  return `Factura ${f.tipo} ${pv}-${num}`;
}

/** Revisa la forma de la entrada. Devuelve los problemas encontrados (lista vacía si es una Factura). */
function revisarEstructura(x: unknown): string[] {
  if (!esObjeto(x)) return ["La entrada no es un objeto JSON con los datos de la factura."];
  const problemas: string[] = [];
  for (const parte of ["emisor", "receptor"] as const) {
    const p = x[parte];
    if (!esObjeto(p)) {
      problemas.push(`Falta el bloque «${parte}».`);
      continue;
    }
    if (typeof p["cuit"] !== "string" || p["cuit"].length === 0 || p["cuit"].length > 20) {
      problemas.push(`«${parte}.cuit» tiene que ser un texto de hasta 20 caracteres.`);
    }
    if (!esTexto(p["razonSocial"])) {
      problemas.push(`«${parte}.razonSocial» tiene que ser un texto de 1 a ${MAX_TEXTO} caracteres.`);
    }
  }
  if (typeof x["tipo"] !== "string" || x["tipo"].length > MAX_TEXTO) {
    problemas.push(`«tipo» tiene que ser un texto de hasta ${MAX_TEXTO} caracteres.`);
  }
  if (typeof x["puntoVenta"] !== "number" || !Number.isFinite(x["puntoVenta"])) {
    problemas.push("«puntoVenta» tiene que ser un número.");
  }
  if (typeof x["numero"] !== "number" || !Number.isFinite(x["numero"])) problemas.push("«numero» tiene que ser un número.");
  if (typeof x["fecha"] !== "string" || x["fecha"].length > 20) problemas.push("«fecha» tiene que ser un texto «AAAA-MM-DD».");
  if (!esImporte(x["neto"])) problemas.push("«neto» tiene que ser un importe numérico mayor o igual que cero.");
  if (!esImporte(x["total"])) problemas.push("«total» tiene que ser un importe numérico mayor o igual que cero.");
  const iva = x["iva"];
  if (!Array.isArray(iva)) {
    problemas.push("«iva» tiene que ser una lista (vacía si no hay IVA discriminado).");
  } else if (iva.length > MAX_LINEAS_IVA) {
    problemas.push(`«iva» admite hasta ${MAX_LINEAS_IVA} líneas.`);
  } else {
    iva.forEach((linea: unknown, i: number) => {
      const ok =
        esObjeto(linea) &&
        typeof linea["alicuota"] === "number" &&
        Number.isFinite(linea["alicuota"]) &&
        esImporte(linea["base"]) &&
        esImporte(linea["importe"]);
      if (!ok) problemas.push(`La línea ${i + 1} de «iva» necesita «alicuota», «base» e «importe» numéricos.`);
    });
  }
  return problemas;
}

// ---------- Validación ----------

/**
 * Valida una factura y devuelve el resultado completo: cada control con su estado y la lista de errores.
 * No modifica la entrada ni lanza por entradas raras: una entrada que no tiene forma de factura da un único error de estructura.
 */
export function validarFactura(entrada: unknown, contexto: Contexto): Resultado {
  const controles = new Map<CodigoControl, Control>();
  const poner = (codigo: CodigoControl, resultado: Control["resultado"], detalle: string): void => {
    controles.set(codigo, { codigo, titulo: TITULOS[codigo], resultado, detalle });
  };
  const cerrar = (comprobante: string | null, emisor: string | null, clave: string | null): Resultado => {
    const lista = ORDEN.map((codigo) => controles.get(codigo) as Control);
    const errores = lista
      .filter((c) => c.resultado === "error")
      .map((c): ErrorFactura => ({ codigo: c.codigo, mensaje: c.detalle }));
    return { estado: errores.length === 0 ? "aprobada" : "con_errores", comprobante, emisor, clave, controles: lista, errores };
  };

  const problemas = revisarEstructura(entrada);
  if (problemas.length > 0) {
    poner("estructura", "error", problemas.join(" "));
    for (const codigo of ORDEN) if (codigo !== "estructura") poner(codigo, "omitido", "No se pudo evaluar: la estructura no es válida.");
    return cerrar(null, null, null);
  }
  poner("estructura", "ok", "Los campos están completos y con el tipo esperado.");
  const f = entrada as Factura;

  // CUIT
  for (const [codigo, rol, parte] of [
    ["cuit_emisor", "emisor", f.emisor],
    ["cuit_receptor", "receptor", f.receptor],
  ] as const) {
    if (cuitValido(parte.cuit)) poner(codigo, "ok", `El CUIT ${formatearCuit(parte.cuit)} es válido.`);
    else poner(codigo, "error", `El CUIT del ${rol} (${parte.cuit}) no es válido: el dígito verificador no coincide o el formato es incorrecto.`);
  }

  // Tipo, punto de venta y número
  const fallas: string[] = [];
  if (!TIPOS_VALIDOS.includes(f.tipo)) fallas.push(`el tipo «${f.tipo}» no es A, B ni C`);
  if (!Number.isInteger(f.puntoVenta) || f.puntoVenta < 1 || f.puntoVenta > 99999) {
    fallas.push("el punto de venta tiene que ser un entero entre 1 y 99999");
  }
  if (!Number.isInteger(f.numero) || f.numero < 1 || f.numero > 99999999) {
    fallas.push("el número tiene que ser un entero entre 1 y 99999999");
  }
  const comprobanteOk = fallas.length === 0;
  if (comprobanteOk) poner("comprobante", "ok", `Comprobante ${comprobanteTexto(f)}.`);
  else poner("comprobante", "error", `Comprobante mal identificado: ${fallas.join("; ")}.`);

  // Alícuotas
  const malas = f.iva.filter((l) => !ALICUOTAS_VALIDAS.includes(l.alicuota)).map((l) => `${alicuotaTexto(l.alicuota)} %`);
  const alicuotasOk = malas.length === 0;
  if (alicuotasOk) poner("alicuotas", "ok", "Todas las alícuotas son 21 %, 10,5 % o 27 %.");
  else poner("alicuotas", "error", `Alícuota no permitida (${malas.join(", ")}): solo se admiten 21 %, 10,5 % y 27 %.`);

  // IVA contra el neto
  if (!alicuotasOk) {
    poner("iva_calculo", "omitido", "No se pudo evaluar: hay alícuotas no permitidas.");
  } else if (f.tipo === "C") {
    if (f.iva.length === 0) poner("iva_calculo", "ok", "La factura C no discrimina IVA, como corresponde.");
    else poner("iva_calculo", "error", "Una factura C no puede discriminar IVA: la lista «iva» tiene que estar vacía.");
  } else if (f.iva.length === 0) {
    poner("iva_calculo", "error", `Una factura ${f.tipo} tiene que discriminar al menos una línea de IVA.`);
  } else {
    const detalles: string[] = [];
    const sumaBases = f.iva.reduce((acc, l) => acc + centavos(l.base), 0);
    if (Math.abs(sumaBases - centavos(f.neto)) > TOLERANCIA_CENTAVOS) {
      detalles.push(`las bases suman $ ${dinero(sumaBases / 100)} y el neto es $ ${dinero(f.neto)}`);
    }
    for (const l of f.iva) {
      const esperado = (centavos(l.base) * l.alicuota) / 100 / 100;
      if (!iguales(l.importe, esperado)) {
        detalles.push(`el IVA al ${alicuotaTexto(l.alicuota)} % sobre $ ${dinero(l.base)} debería ser $ ${dinero(esperado)} y figura $ ${dinero(l.importe)}`);
      }
    }
    if (detalles.length === 0) poner("iva_calculo", "ok", "Las bases suman el neto y cada importe de IVA corresponde a su alícuota.");
    else poner("iva_calculo", "error", `El IVA no es coherente con el neto: ${detalles.join("; ")}.`);
  }

  // Total
  const sumaIva = f.iva.reduce((acc, l) => acc + centavos(l.importe), 0);
  const calculado = (centavos(f.neto) + sumaIva) / 100;
  if (iguales(calculado, f.total)) poner("total", "ok", `Neto $ ${dinero(f.neto)} + IVA $ ${dinero(sumaIva / 100)} = $ ${dinero(f.total)}.`);
  else poner("total", "error", `El total no cierra: neto $ ${dinero(f.neto)} + IVA $ ${dinero(sumaIva / 100)} da $ ${dinero(calculado)} y la factura dice $ ${dinero(f.total)}.`);

  // Fecha
  if (!fechaValida(f.fecha)) poner("fecha", "error", `La fecha «${f.fecha}» no es una fecha válida con formato AAAA-MM-DD.`);
  else if (f.fecha > contexto.hoy) poner("fecha", "error", `La fecha ${f.fecha} es posterior a hoy (${contexto.hoy}).`);
  else poner("fecha", "ok", `La fecha ${f.fecha} no es futura.`);

  // Duplicado
  const emisorOk = controles.get("cuit_emisor")?.resultado === "ok";
  let clave: string | null = null;
  if (emisorOk && comprobanteOk) {
    clave = `${normalizarCuit(f.emisor.cuit)}-${String(f.puntoVenta).padStart(5, "0")}-${String(f.numero).padStart(8, "0")}`;
    if (contexto.registradas.has(clave)) {
      poner("duplicado", "error", `La factura ya fue recibida y aprobada antes: el CUIT ${formatearCuit(f.emisor.cuit)} con punto de venta ${f.puntoVenta} y número ${f.numero} figura en el registro.`);
    } else {
      poner("duplicado", "ok", "No hay otra factura aprobada con el mismo CUIT, punto de venta y número.");
    }
  } else {
    poner("duplicado", "omitido", "No se pudo evaluar: falta un CUIT de emisor o un número de comprobante válidos.");
  }

  return cerrar(comprobanteOk ? comprobanteTexto(f) : null, f.emisor.razonSocial, clave);
}

// ---------- Aviso al proveedor ----------

/** Borrador del aviso al proveedor. Devuelve null si la factura fue aprobada. No se envía a ningún lado. */
export function armarAviso(resultado: Resultado): Aviso | null {
  if (resultado.estado === "aprobada") return null;
  const limpio = resultado.emisor === null ? "" : sinEspaciosDeMas(resultado.emisor);
  const destinatario = limpio === "" ? null : limpio;
  const referencia = resultado.comprobante === null ? "la factura recibida" : `la ${resultado.comprobante}`;
  const lineas = resultado.errores.map((e, i) => `${i + 1}. ${e.mensaje}`);
  const saludo = destinatario === null ? "Estimados proveedores:" : `Estimados ${destinatario}:`;
  const cuerpo = [
    saludo,
    "",
    `Al revisar ${referencia} encontramos ${resultado.errores.length === 1 ? "una observación" : `${resultado.errores.length} observaciones`} que impiden registrarla:`,
    "",
    ...lineas,
    "",
    "Les pedimos que emitan nuevamente el comprobante con los datos corregidos y nos lo envíen. Mientras tanto no podremos incluirlo en el próximo pago.",
    "",
    "Saludos cordiales.",
    "Administración de Comercial Ejemplo S.A.",
    "",
    "(Texto generado como borrador: nadie lo envió. Una persona lo revisa antes de mandarlo.)",
  ].join("\n");
  return { destinatario, asunto: `Observaciones sobre ${referencia}`, cuerpo };
}

// ---------- Lo que responde el flujo ----------

/** Lo que el flujo hace con cada resultado. En el flujo lo escribe el nodo «Set» (aprobada) y el nodo «Code» del aviso (con errores). */
export const ACCIONES: Record<Resultado["estado"], string> = {
  aprobada: "Factura registrada para el pago (simulado: no hay sistema contable conectado).",
  con_errores: "Se arma un borrador de aviso al proveedor (no se envía a nadie).",
};

export interface Respuesta extends Resultado {
  aviso: Aviso | null;
  accion: string;
}

/** Todo el recorrido del flujo en una función: validar, clasificar y armar el aviso. Es lo que responde el webhook. */
export function procesarFactura(entrada: unknown, contexto: Contexto): Respuesta {
  const resultado = validarFactura(entrada, contexto);
  return { ...resultado, aviso: armarAviso(resultado), accion: ACCIONES[resultado.estado] };
}
