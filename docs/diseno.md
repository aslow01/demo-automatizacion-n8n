# Decisiones de diseño

Lo que la especificación del encargo no fijaba y se resolvió con lo más simple:

- **Modelo de la factura.** Cada línea de IVA lleva `alicuota`, `base` e `importe`, para poder controlar que las bases sumen el neto y que cada importe sea base × alícuota. La factura C no discrimina IVA (`iva: []`); la A y la B necesitan al menos una línea.
- **Duplicado.** Clave = CUIT del emisor (sin guiones) + punto de venta + número, sin el tipo, como pidió el encargo. Solo cuentan las facturas **aprobadas**: una rechazada puede reenviarse corregida.
- **Registro de aprobadas.** En el flujo, `$getWorkflowStaticData('global')`: persiste solo con el flujo activo. En la página, un `Set` en memoria de la pestaña, con botón para vaciarlo.
- **Tolerancia.** Un centavo (comparación en centavos enteros, no en flotantes).
- **CUIT.** Si el módulo 11 da 10, el cuerpo no admite dígito verificador y el CUIT se rechaza.
- **Fecha de hoy.** En horario de Argentina (`America/Argentina/Buenos_Aires`), tanto en el flujo como en la página.
- **Estructura primero.** Si la entrada no tiene forma de factura, se informa un único error de estructura y los otros ocho controles quedan «omitidos». `validarFactura` nunca lanza.
- **Cómo se inyecta la lógica.** El generador quita los `export` de `src/validar.ts`, lo transpila con la API de TypeScript (sin dependencias nuevas) y lo pega en los dos nodos Code; `npm run build` verifica que el JSON esté al día.
- **Diagrama.** Dibujado en SVG desde las posiciones y conexiones del JSON; en pantallas angostas se transpone a vertical.
- **Marca de n8n.** Texto «Hecho con n8n» con enlace a su sitio y un punto del color de marca; no se usa su logotipo (no se tiene el recurso oficial).
- **Sin tipografías propias.** Se usa la pila de fuentes del sistema, para no sumar archivos ni dependencias.
- **Aviso.** Es un borrador de texto, firmado por una empresa ficticia («Comercial Ejemplo S.A.»); no se envía.
- **Mensajes.** Los importes de los mensajes salen en formato argentino con separador de miles («$ 20.000,00»), armado a mano (sin `Intl`) para que dé lo mismo en el nodo Code de n8n. Cambiar un mensaje obliga a regenerar el flujo y volver a ejecutar las pruebas reales en n8n.
- **Textos de la entrada.** Todo texto que se repite en un mensaje tiene tope de largo: CUIT y fecha 20 caracteres, `tipo` y razones sociales 120 (`MAX_TEXTO`); más largo es un error de estructura, que no hace eco del texto. En el aviso, la razón social del emisor se normaliza (saltos de línea y espacios repetidos pasan a un solo espacio) y, si queda vacía, se usa el saludo genérico.
- **Rótulos del diagrama.** En la vista horizontal «verdadero» va encima de la flecha y «falso» debajo, fuera de la punta; en la vertical, a la derecha de la flecha (`posicionRotulo`, con test).
- **Metadatos de la página.** `canonical`, `og:title`, `og:description`, `og:url` y `og:type` apuntan a https://automatizacion.matiasormeno.com.ar/; no hay imagen para redes (no se hizo una a propósito).
