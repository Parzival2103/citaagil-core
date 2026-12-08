# Plantillas de documentos por instalación desde la consola — diseño

> **For agentic workers:** cambia DCM-RN-20 («textos fijos») y amplía §8.2 y D-29. Aprobado en chat el 2026-11-15: se edita el **texto con variables** de contrato, recibo y estado de cuenta de cada instalación desde la consola; el diseño base (logo, colores, tipografía) sigue fijo. El 2026-11-16 el usuario dio un contrato de referencia (sistema anterior, folio de ejemplo) y pidió que lo que no sale de la base viaje en un **JSON junto con la plantilla**. Spec de producto: `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` §8.2, §8.2.1, D-24, D-29. Consola: `docs/superpowers/specs/2026-11-06-consola-operador-design.md`, `2026-11-12-consola-landing-design.md` (mismo patrón de carpeta de trabajo). Plan: `docs/superpowers/plans/2026-11-16-plantillas-documentos-implementation.md`. Entra en la **1.2.0**.

**Goal:** que el operador, desde la ficha de una instalación, descargue la plantilla actual de cada documento, suba una nueva (texto + `datos.json`), vea un PDF de prueba y la publique como versión nueva, sin tocar los documentos ya emitidos.

**Architecture:** cada plantilla es un par **`plantilla.txt`** (texto con marcadores y bloques) + **`datos.json`** (valores que no están en la base: WiFi, depósito de garantía, contenido de cada paquete, tablas, pie de página). Se guarda como una versión nueva de `DocumentTemplate` (columna nueva `data`) con `layoutVersion = 2`. Un layout v2 por tipo arma el PDF recorriendo el texto: los párrafos van tal cual y los **bloques** (`{{bloque:…}}`) pintan tablas con datos de la foto (snapshot) o del JSON. Lo emitido antes sigue con su plantilla y su layout (I-05, I-06). La consola usa una carpeta de trabajo en el VPS y un CLI nuevo `templates`, igual que la página pública.

## Estado actual

- Tabla `document_templates` con versiones: una activa por tipo (`activeKind` único), `body` con marcadores `{{grupo.campo}}`, `layoutVersion` (hoy 1). La sembró la migración `20261019215238_v4a_documents`.
- Cada documento emitido guarda `templateId` + `templateVersion` y su `dataSnapshot`; el render usa solo eso (§8.2 fase 2). Cambiar la plantilla no altera lo emitido.
- `MARKERS` (`src/modules/documents/domain/markers.ts`) es la lista cerrada de variables; un marcador desconocido lanza error.
- Layouts `contract.v1`, `receipt.v1`, `statement.v1`: diseño fijo, el `body` va en párrafos.
- DCM-RN-20: textos fijos, sin editor. §7.2 preveía un editor dentro de la app; esta entrega lo pone en la consola, no en la app.

## Decisiones (usuario, 2026-11-15 y 2026-11-16)

| Pregunta | Respuesta |
|---|---|
| ¿Qué se edita? | El texto con variables de contrato, recibo y estado de cuenta. El diseño base sigue fijo. |
| ¿Dónde? | En la consola del operador, por instalación. La app no tiene editor. |
| ¿Lo que no está en la base? | Un `datos.json` que viaja con la plantilla. |
| ¿Referencia? | El contrato del sistema anterior: datos del evento, contenido del paquete, extras, 17 cláusulas, tabulador de daños, historial de abonos, firmas y pie de página en cada hoja. Sus cláusulas quedan como plantilla de ejemplo. |

## 1. El contrato de referencia, parte por parte

| Parte del contrato | De dónde sale en Cita Ágil |
|---|---|
| Folio | `{{documento.folio}}` (base) |
| Título «Contrato de prestación de servicios» | `datos.json` → `titulo` |
| Nombre del cliente | `{{cliente.nombre}}` |
| Fecha y horario | `{{evento.fecha}}`, `{{evento.horario}}` |
| Organizador | `{{evento.vendedor}}` |
| Total (paquete + extras) | `{{saldo.contratado}}`, `{{saldo.paquete}}` y `{{saldo.extras}}` (nuevos, ver §3) |
| Paquete | `{{evento.paquete}}` (nuevo: nombre de la línea de paquete) |
| Tipo | `{{evento.tipo}}` |
| Abonos / Restante | `{{saldo.cobrado}}`, `{{saldo.pendiente}}` |
| WiFi | `datos.json` → `campos.wifi` → `{{extra.wifi}}` |
| Depósito de garantía | `datos.json` → `campos.deposito` → `{{extra.deposito}}` |
| Contenido del paquete | `datos.json` → `paquetes["<nombre del paquete>"]` (el catálogo no tiene descripción) |
| Extras del evento (artículo, precio, cantidad, total) | Líneas de servicio de la foto (base) |
| Cláusulas 1 a 17 | El texto de `plantilla.txt` |
| Tabulador de daños | `datos.json` → `tablas.tabulador` |
| Historial de abonos (fecha, comentario, monto) | Abonos de la foto (base; nuevo en la foto del contrato, ver §3) |
| Firmas «Organizador del evento» / «Firma del cliente» | `datos.json` → `firmas` |
| Pie en cada hoja («Este contrato invalida… {fecha}», dirección y teléfono) y «Página X de Y» | `datos.json` → `piePagina` con marcadores (`{{documento.emitido}}`, `{{empresa.direccion}}`, `{{empresa.telefono}}`); el número de página lo pone el layout |

Los datos del cliente del contrato de referencia no se copian a ningún archivo del repositorio: solo su estructura y sus cláusulas.

## 2. Formato de la plantilla

### 2.1 `plantilla.txt`

Texto UTF-8, ≤ 64 KB.

- **Párrafo:** bloque separado por una línea vacía. Un salto de línea simple dentro del párrafo se respeta.
- **Título de sección:** línea que empieza con `# ` (centrado, negrita), p. ej. `# CLÁUSULAS DE CONTRATACIÓN Y REGLAMENTO DE USO`.
- **Negrita:** `**texto**` dentro de un párrafo (p. ej. `**2. Reserva y anticipos:**`).
- **Lista:** líneas que empiezan con `- `.
- **Variable:** `{{grupo.campo}}`, de la lista cerrada (`MARKERS` más los nuevos de §3) o `{{extra.<clave>}}` de `datos.json → campos`. Una variable desconocida o una clave `extra` que no esté en `campos` se rechaza al validar.
- **Bloque:** una línea sola con `{{bloque:<nombre>}}`. Pinta una parte armada por el layout, en el lugar donde aparece:

| Bloque | Qué pinta | Tipos |
|---|---|---|
| `datosEvento` | Tabla de dos columnas con `datos.json → datosEvento` (etiqueta y valor con variables) | los tres |
| `paquete` | «Contenido del paquete» con el texto de `paquetes[<paquete del evento>]`; si no hay entrada, no pinta nada | contrato |
| `extras` | Tabla de líneas de servicio y, si el evento tiene paquete, de importe libre (artículo, precio, cantidad, total); sin ellas, la fila «Sin extras» | contrato, estado de cuenta |
| `lineas` | Todas las líneas (paquete y servicios) con su total | contrato, estado de cuenta |
| `abonos` | Historial de abonos (fecha, comentario, monto) | contrato, estado de cuenta |
| `abono` | Datos del abono del recibo (importe, importe con letra, método, fecha, referencia, estado Pendiente/Aceptado/Rechazado) | recibo |
| `movimientos` | Movimientos del estado de cuenta con su total | estado de cuenta |
| `tabla:<clave>` | Una tabla de `datos.json → tablas.<clave>` | los tres |
| `firmas` | Las líneas de firma de `datos.json → firmas` | los tres |
| `salto` | Salto de página | los tres |

Un bloque que no aplica al tipo, o una `tabla:<clave>` que no existe en `datos.json`, se rechaza al validar.

### 2.2 `datos.json`

```json
{
  "titulo": "Contrato de prestación de servicios",
  "campos": { "wifi": "Red - contraseña", "deposito": "$1,000.00" },
  "datosEvento": [
    { "etiqueta": "Nombre", "valor": "{{cliente.nombre}}" },
    { "etiqueta": "Fecha", "valor": "{{evento.fecha}} ({{evento.horario}})" },
    { "etiqueta": "WiFi", "valor": "{{extra.wifi}}" }
  ],
  "paquetes": { "Para 50 personas": "14 mesas con 50 sillas…" },
  "tablas": {
    "tabulador": {
      "titulo": "Tabulador de daños",
      "columnas": ["Concepto", "Criterio de cobro", "Tarifa"],
      "filas": [["Cristalería / vasos", "Reemplazo equivalente según inventario.", "$50+"]]
    }
  },
  "firmas": ["Organizador del evento", "Firma del cliente"],
  "piePagina": "Este contrato invalida cualquier contrato anterior a la fecha {{documento.emitido}}\n{{empresa.direccion}}. Tel. {{empresa.telefono}}"
}
```

- Esquema Zod cerrado (claves desconocidas se rechazan), ≤ 256 KB. Todo es opcional salvo `titulo`.
- Textos ≤ 2 000 caracteres; `datosEvento` ≤ 20 filas; tablas ≤ 5, con 1 a 6 columnas y ≤ 60 filas, y cada fila con tantas celdas como columnas.
- Añadido en la ejecución (2026-11-17): `piePagina` ≤ 6 renglones y cada encabezado de columna ≤ 100 caracteres y ≤ 3 renglones. Un pie o un encabezado repetido más alto que la hoja deja colgado al generador de PDF (medido con react-pdf 4.9).
- Los valores de `campos` son texto plano (sin variables dentro). `datosEvento`, `firmas`, `piePagina` y las celdas de tablas sí admiten variables.

## 3. Cambios en la foto (snapshot) y variables nuevas

- `snapshotVersion: 2` para documentos con plantilla v2 (la v1 se sigue leyendo igual).
- `lines[]` suma `kind`, con los valores de `EventLineKind`: `BASE` (precio único de Starter o «Importe libre»), `PACKAGE`, `SERVICE` o `DISCOUNT`. Si el evento tiene una línea `PACKAGE`, las líneas `BASE` se guardan en la foto como `SERVICE`: son extras del paquete. Sin paquete siguen como `BASE`, la renta base. La línea del evento no cambia y las fotos ya emitidas conservan su `kind` (cambio aprobado por el usuario, 2026-12-07).
- El contrato y el recibo suman `payments: { dateLabel, concept, amount }[]` (abonos no anulados a la fecha de emisión; `concept` = método y referencia). El estado de cuenta ya trae `movements`.
- Variables nuevas: `evento.paquete` (descripción de la primera línea `PACKAGE`, o `sin paquete`), `saldo.paquete` (suma de líneas `BASE` y `PACKAGE`), `saldo.extras` (suma de líneas `SERVICE`) y `saldo.descuentos` (suma de líneas `DISCOUNT`, en positivo). El bloque `extras` pinta solo las líneas `SERVICE` de la foto.
- La foto se arma igual que hoy, bajo el candado del evento (§8.2 fase 1). `datos.json` no va en la foto: va con la plantilla, que es inmutable por versión.

## 4. Base de datos

- Migración: `document_templates.data JSONB NULL`. Las plantillas v1 quedan con `data = NULL`.
- Publicar = insertar `(kind, version = max + 1, layoutVersion = 2, body, data)` y moverle `activeKind` en la misma transacción (la anterior queda inactiva, no se borra). Lo emitido con la versión anterior sigue apuntando a ella.
- El render elige el layout por `(kind, layoutVersion)`: v1 como hoy; v2 el nuevo.

## 5. Layout v2

- Un componente por tipo (`contract.v2`, `receipt.v2`, `statement.v2`) con la misma marca que v1: logo, color primario de la empresa, tipografía y márgenes.
- Encabezado: logo, `titulo` y folio. Pie fijo en cada hoja: `piePagina` y «Página X de Y».
- Cuerpo: recorre `plantilla.txt` en orden; párrafos, títulos, negritas y listas con estilos fijos; cada `{{bloque:…}}` pinta su tabla. Las tablas largas se parten entre hojas y repiten su encabezado.
- Importes con `formatMoney` (centavos `bigint`), fechas ya resueltas en la foto (zona congelada).

## 6. CLI `templates`

`pnpm cli templates <status|export|check|preview|load>`:

| Subcomando | Qué hace |
|---|---|
| `status [--json]` | Por tipo: versión activa, layout, fecha. |
| `export --kind <k> --dir <d>` | Escribe `plantilla.txt` y `datos.json` de la versión activa. Una v1 sale con su texto y un `datos.json` mínimo (`titulo`), para que el operador parta de ahí. |
| `check --kind <k> --dir <d> [--json]` | Valida formato, variables, bloques y esquema del JSON. Salida 0 válida, 1 con errores (lista en lenguaje llano, con línea). |
| `preview --kind <k> --dir <d> --out <pdf>` | Valida y renderiza con una **foto de muestra** fija (empresa real de la instalación, cliente y evento ficticios, dos servicios, dos abonos), sin tocar la base. |
| `load --kind <k> --dir <d> (--dry-run\|--apply) --operator <n>` | `--dry-run` = `check`. `--apply` publica la versión nueva y la registra en `AuditLog` (actor `cli:<operador>`). |

`<k>` = `contract`, `receipt` o `statement`. Fuera del plan con documentos (Starter), `load --apply` se rechaza.

## 7. Consola

Carpeta de trabajo `/root/plantillas-work/<cliente>/<tipo>/` (0700) con `plantilla.txt` y `datos.json`; `<tipo>` ∈ `contrato`, `recibo`, `estado-de-cuenta`.

En la ficha de cada instalación, sección **Documentos**, una fila por tipo con la versión activa (`cli_web templates status --json`) y:

- **Traer la actual:** trabajo que corre `templates export` dentro del contenedor y la copia a la carpeta de trabajo.
- **Descargar** `plantilla.txt` / `datos.json` de la carpeta de trabajo, y **Descargar ejemplo** (el ejemplo del repositorio, §8).
- **Subir** `plantilla.txt` (≤ 64 KB, UTF-8) y `datos.json` (≤ 256 KB, JSON válido). Multipart como en la página pública.
- **Vista previa:** trabajo `plantillas-remote.sh <cliente> <tipo> preview` → deja el PDF en la carpeta de trabajo y ofrece **Descargar PDF de prueba**.
- **Publicar:** revisión con `--dry-run` obligatoria (errores en pantalla); si pasa, **Ejecutar** = `--apply`.

`plantillas-remote.sh` copia la carpeta de trabajo a una corrida temporal, la monta en un contenedor de un solo uso (`docker compose run --rm --no-deps -v <corrida>:/plantilla:ro web …`) y llama al CLI, como `landing-remote.sh`. Usa el candado de `cli_web` de la instalación para no sumar memoria a la vez que la consola o el healthcheck.

## 8. Plantillas de ejemplo

En `scripts/ops/consola/plantillas-ejemplo/<tipo>/` (llegan al VPS con `subir-ops.sh`):

- `contrato/`: las 17 cláusulas y el tabulador del contrato de referencia, con `datosEvento` igual al de la referencia (nombre, fecha, organizador, total, paquete, abonos, tipo, restante, WiFi, depósito) y `{{extra.wifi}}` como marcador de ejemplo. Ya está en la rama de este diseño.
- `recibo/` y `estado-de-cuenta/`: el texto de la v1 llevado al formato nuevo, con `{{bloque:abono}}` o `{{bloque:movimientos}}`, `{{bloque:firmas}}` y el mismo pie.
- Una prueba de ops comprueba que los tres ejemplos pasan `templates check`.

## 9. Fuera de alcance

- Editor dentro de la app, y que el Propietario cambie plantillas.
- Cambiar el diseño base (fuentes, colores fuera del primario, acomodo del encabezado), subir HTML o imágenes en la plantilla.
- Plantillas distintas por salón o por paquete (el contenido por paquete va en `paquetes`).
- Volver a emitir automáticamente los documentos viejos con la plantilla nueva.

## 10. Criterios de aceptación

1. `templates check` rechaza una variable desconocida, una `{{extra.x}}` sin `campos.x`, un bloque que no aplica al tipo y un `datos.json` con claves de más, con mensajes que dicen la línea.
2. Publicar crea la versión `n+1` con layout 2 y la deja activa; un contrato emitido antes se sigue descargando igual (mismo hash).
3. Un contrato emitido con la plantilla de ejemplo muestra datos del evento, contenido del paquete según el paquete del evento, extras, las 17 cláusulas, el tabulador, el historial de abonos, las firmas y el pie con «Página X de Y» en cada hoja.
4. Recibo y estado de cuenta con plantilla v2 muestran su bloque (`abono`, `movimientos`) y el pie.
5. Desde la consola: traer la actual, subir, vista previa (PDF descargable) y publicar con revisión. Los archivos solo se escriben dentro de la carpeta de trabajo del cliente validado.
6. En Starter, `load --apply` se rechaza y la consola lo dice.
7. Revisión del PDF de ejemplo en un visor (dos o más hojas, tablas partidas con encabezado repetido).
