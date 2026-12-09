# Automatización de facturas con n8n

Demo con **datos 100 % ficticios**: un flujo de [n8n](https://n8n.io) que recibe una factura ya extraída (JSON), la valida, la clasifica y arma un borrador de aviso al proveedor. Sin credenciales, sin modelos de lenguaje y sin servicios externos.

Hecho con n8n. Concebida, diseñada y verificada por Matías Ariel Ormeño; desarrollada con IA.

- Demo en línea: https://automatizacion.matiasormeno.com.ar
- Repositorio: https://github.com/aslow01/demo-automatizacion-n8n
- Flujo importable: [`workflows/facturas.json`](workflows/facturas.json)

## Qué hace el flujo

```
Webhook POST /webhook/factura → Code «Validar factura» → IF «¿Aprobada?» ─┬─ sí → Set «Marcar como aprobada» ──────┐
                                                                          └─ no → Code «Armar aviso al proveedor» ─┴→ Respond to Webhook
```

La factura es un JSON con emisor y receptor (CUIT y razón social), tipo (A, B o C), punto de venta, número, fecha, neto, IVA por alícuota (`alicuota`, `base`, `importe`) y total. Nueve controles, siempre todos (si uno no se puede evaluar, se informa como «omitido»):

1. Estructura y tipos de datos (límites de tamaño y de cantidad de líneas).
2. CUIT del emisor: 11 dígitos y dígito verificador (módulo 11).
3. CUIT del receptor, igual.
4. Tipo A, B o C; punto de venta de 1 a 99999; número de 1 a 99999999.
5. Alícuotas permitidas: 21 %, 10,5 % y 27 %.
6. IVA coherente con el neto: las bases suman el neto y cada importe es base × alícuota; la factura C no discrimina IVA.
7. Neto + IVA = total, con tolerancia de un centavo.
8. Fecha válida y no futura (se compara con la de hoy en Argentina).
9. Duplicado por CUIT del emisor + punto de venta + número, contra las facturas ya aprobadas.

Resultado: `aprobada`, o `con_errores` con la lista de errores y un borrador de aviso. **El aviso no se envía a ningún lado**; el nodo de aprobación tampoco carga nada en un sistema contable: son los puntos donde, en un caso real, se conectaría un correo o un ERP.

El registro de facturas aprobadas (para el control 9) vive en los datos estáticos del flujo (`$getWorkflowStaticData`): persiste entre ejecuciones del flujo **activo**, no en las pruebas manuales del editor. Para empezar de cero, desactive el flujo, bórrelo y vuelva a importarlo. El registro crece con cada factura aprobada y no tiene límite: es adecuado para una demo local, no para producción.

## Una sola lógica, probada

La validación está escrita una vez, en TypeScript puro: [`src/validar.ts`](src/validar.ts), con sus tests. `scripts/generar-flujo.mjs` la compila y la inyecta en los nodos Code de `workflows/facturas.json`; la página de la demo importa ese mismo archivo. Un test ejecuta el código de los nodos tal como quedó en el JSON y comprueba que da lo mismo que la función probada. `npm run build` falla si el JSON no está al día.

```
npm install
npm test            # validación, 12 facturas, flujo exportado, recorrido y ejecuciones reales
npm run flujo       # regenera workflows/facturas.json desde src/validar.ts
npm run build       # comprueba el flujo, revisa tipos y arma dist/
npm run dev         # la página, en http://localhost:5173
```

## Importar el flujo en n8n

1. En n8n: *Workflows → Import from file* y elegir `workflows/facturas.json`.
2. Activar («Publish» / «Active»).
3. Enviar una factura de ejemplo:

```
curl -X POST -H "Content-Type: application/json" -d @datos/facturas/01-aprobada-a-21.json http://127.0.0.1:5678/webhook/factura
```

Recomendaciones para probarlo: ejecutar n8n solo en `127.0.0.1` (`N8N_LISTEN_ADDRESS=127.0.0.1`) y limitar el tamaño de lo que recibe (`N8N_PAYLOAD_SIZE_MAX=1`, en MB). No exponga el webhook a Internet.

## Datos de ejemplo

`datos/facturas/` tiene 12 facturas inventadas (empresas y CUIT ficticios; los inválidos lo son a propósito). `datos/indice.json` dice qué resultado se espera de cada una; procesadas en orden, 6 salen aprobadas y 6 con errores (la 10 es un reenvío de la 01 y solo se detecta como duplicada si la 01 ya se procesó). `scripts/cuit-ficticio.mjs` calcula el dígito verificador para armar otros.

## Ejecuciones reales en n8n

`datos/ejecuciones-reales.json` guarda las respuestas que devolvió un n8n real (versión 2.50.8, en una máquina local, solo en 127.0.0.1) a las 12 facturas, más dos entradas hostiles. Se generó con `node scripts/ejecutar-en-n8n.mjs --n8n=<versión>` (solo acepta destinos `127.0.0.1` o `localhost`). Un test comprueba que esas respuestas son idénticas a las de `src/validar.ts`.

## Licencias

- El código propio de este repositorio (TypeScript, scripts, página y el JSON del flujo) se publica bajo licencia **MIT** (ver `LICENSE`).
- **n8n** es una marca y un producto de n8n GmbH, con su propia licencia (*Sustainable Use License*). Este repositorio **solo publica el JSON de un flujo**: no incluye ni redistribuye el código de n8n, y n8n no se instala con este proyecto. Para ejecutar el flujo hace falta instalar n8n y aceptar su licencia.
- La página nombra a n8n como «Hecho con n8n» y enlaza a su sitio; no usa su logotipo.

## English (short)

A demo with fictitious data (live at https://automatizacion.matiasormeno.com.ar, code at https://github.com/aslow01/demo-automatizacion-n8n): an [n8n](https://n8n.io) workflow that takes an already-extracted Argentine invoice as JSON, runs nine checks (CUIT check digit, net + VAT = total within 0.01, allowed VAT rates 21 / 10.5 / 27 %, no future date, duplicate by tax ID + point of sale + number), classifies it as approved or with errors, and drafts a notice to the supplier (never sent). No credentials, no LLM, no external services.

The validation lives once in `src/validar.ts` (TypeScript, tested); `scripts/generar-flujo.mjs` compiles it into the Code nodes of `workflows/facturas.json`, and the demo page runs the same code in the browser. To use it: import `workflows/facturas.json` into n8n, activate it, and `POST` any file from `datos/facturas/` to `/webhook/factura`. `datos/ejecuciones-reales.json` holds the responses from a real local n8n 2.50.8 run. Code is MIT; n8n has its own license (Sustainable Use License) and only the workflow JSON is published here. Designed and verified by Matías Ariel Ormeño; developed with AI.
