# V4 Documentos — alcance y diseño

> **For agentic workers:** este documento fija alcance, módulos, modelo de datos y decisiones de diseño. Los planes TDD ejecutables se escriben aparte (`writing-plans`) una vez aprobado este documento: **dos planes en secuencia, V4a y V4b**, cada uno con su rama, su puerta y su merge antes de empezar el siguiente. REQUIRED SUB-SKILL al implementar: `superpowers:subagent-driven-development` o `superpowers:executing-plans`.

**Goal:** Emitir recibo, contrato y estado de cuenta en dos fases (snapshot inmutable en la transacción del negocio, PDF en el worker), con folio, descarga autorizada que detecta archivos faltantes o alterados, y un botón para compartir el PDF por WhatsApp desde el celular.

**Architecture:** Un módulo nuevo, `src/modules/documents/`, dueño de `DocumentTemplate` e `IssuedDocument`. Su `domain/` tiene el formato de folio, la resolución de marcadores, el importe con letra y el tipo del snapshot; sus `layouts/` tienen el render con `@react-pdf/renderer`, uno por tipo y versión. El snapshot lo arma `src/usecases/document-snapshot.ts` leyendo con `tx` (dirección permitida `documents → events/payments/customers`, §6.3). Los casos de uso emiten bajo el candado del evento y encolan `documents.render` con `fromPrisma(tx)`; el worker renderiza fuera de transacción.

**Tech Stack:** El de V0–V3 más `@react-pdf/renderer` **4.9.0 exacto** (D-10, §6.2). Sin otros paquetes.

**Spec:** `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` (r4) §1.3 (D-24), §2.1 (Documentos), §3.6, §4.3 (filas de documentos), §4.4, §5.1, §5.2 (I-05, I-09, I-10, I-11), §5.4 (`registerPayment`, `issueDocument`), §5.5, §7.2 (Detalle, Registrar abono, Configuración), §8.2, §8.3 (`documents.render`, `maintenance.cleanup`), §9.2 (CA-1, CA-4, CA-6, CA-11, CA-16, CA-20, CA-23, CA-25), §11.2 (O-02, O-04). D-27 en `docs/decisions.md`. Depende de V3a y V3b (en `main` desde `5ebb3df`).

## Decisiones de alcance (acordadas con el usuario el 2026-10-19)

Las marcadas **[spec]** precisan o se apartan del texto del spec; el coordinador las anota en el spec con aprobación del usuario antes de cerrar V4a.

1. **Plantillas fijas [spec].** V4 no trae editor. La migración siembra una `v1` por tipo; el editor (texto con variables y vista previa, solo P, §7.2 Configuración) queda para una entrega posterior y solo tendrá que insertar versiones nuevas.
2. **Texto en la base, layout en código congelado.** `DocumentTemplate.body` guarda el texto con marcadores; el layout de react-pdf vive en `src/modules/documents/layouts/<tipo>.v<N>.tsx`. **Un layout publicado no se edita nunca**: un cambio de diseño es `v<N+1>` y una plantilla nueva que lo apunte. Una prueba con hash fijo por layout lo vigila.
3. **O-02: contrato automático al confirmar.** `Settings.autoIssueContract` pasa a `true` por defecto (y la migración actualiza la fila existente; no hay instalaciones reales). P lo apaga en Configuración.
4. **O-04: folio `C-000123`, `R-000123`, `E-000123`.** Prefijo por tipo, seis dígitos rellenados a la izquierda, sin reinicio anual; pasado `999999` crece a siete. Puede tener huecos (§8.2).
5. **Módulo `documents` apagado: se emite igual, solo se oculta [spec].** Igual que las comisiones en V3 (decisión 1 de V3): recibo y contrato automático se crean siempre, con el snapshot de ese momento, y se renderizan. Apagado oculta la pestaña Documentos, los recibos de la pestaña Pagos y las descargas; las emisiones manuales y la descarga reciben `Forbidden`. Motivo: el snapshot de un abono no se puede reconstruir después.
6. **Compartir nativo con respaldo [spec].** "Compartir" usa Web Share con archivo (`navigator.canShare({ files })`) y el PDF va directo a WhatsApp. Sin soporte: descarga el PDF y abre `wa.me/<teléfono del cliente sin +>?text=<mensaje>`; sin teléfono, solo descarga. Amplía §8.2 "Compartir".
7. **Tamaño carta.** Contrato y estado de cuenta en carta; recibo en media carta (mitad superior de una hoja carta). Sin formato de ticket.
8. **Recibo re-emitible en V6 [spec].** La unicidad del recibo pasa de `UNIQUE(payment_id)` a "un recibo **original** por pago": índice único `(payment_id) WHERE kind = 'RECEIPT' AND supersedes_id IS NULL`. V6 emite la versión con "Aceptado"/"Rechazado" con `supersedesId` y folio nuevo, sin migrar (D-27). En V4 todos los recibos dicen "Revisión del abono: Pendiente".
9. **Scope de idempotencia `document.reissue` [spec].** Nuevo en §5.5 para la nueva versión del contrato; `document.issue` cubre contrato manual y estado de cuenta.
10. **Contrato: en qué estados.** Automático cuando el evento queda `CONFIRMED` (por anticipo o por `confirmWithoutDeposit`). Manual (P/A/V) en `CONFIRMED` o `COMPLETED` si no hay contrato original. Nueva versión solo P/A con motivo en `CONFIRMED` (§4.3).
11. **Estado de cuenta en cualquier estado salvo `DRAFT`.** Cada solicitud es un documento nuevo con folio nuevo; la misma clave de formulario devuelve el mismo.
12. **Logo inmutable por contenido.** Apariencia guarda además `FILES_DIR/documents/assets/<sha256>.<ext>` (nunca se borra) y `Company.logoSha256`; el snapshot referencia el hash. El worker rellena `logoSha256` al arrancar si hay logo y falta el hash. react-pdf no lee WebP: con logo WebP el PDF muestra solo el nombre y Apariencia avisa "Usa PNG o JPEG para que el logo salga en los documentos".
13. **Importe con letra en el recibo** ("CINCO MIL PESOS 00/100 M.N."), función pura en `documents/domain`.
14. **Pagos anteriores a V4 sin recibo.** No hay respaldo: en producción no existen; staging se vuelve a sembrar. La pestaña Pagos muestra "Sin recibo" para esos abonos.
15. **Re-render tras actualizar la app.** Con la misma versión de la app, un re-render produce el mismo hash (CA-20). Si un `MISSING` se re-renderiza con otra versión de react-pdf y el hash difiere, se guarda el nuevo y se audita `document.rerender_hash_changed`; el contenido sigue saliendo del mismo snapshot y layout.

## Modelo de datos

**Migración de V4a** (una, en la tarea de esquema):

- **`DocumentTemplate`** (`document_templates`): `id`, `kind` (`DocumentKind`: `CONTRACT | RECEIPT | STATEMENT`), `version Int`, `layoutVersion Int`, `body Text`, `isActive Boolean`, `createdAt`, `archivedAt?` (archivable, I-10). `@@unique([kind, version])`; índice único parcial `(kind) WHERE is_active` (una activa por tipo). Trigger: rechaza `UPDATE` de `kind`, `version`, `layout_version`, `body` y todo `DELETE`. Siembra de `v1` para los tres tipos; el contrato es un texto genérico en español (partes, evento, precio y líneas, anticipo, liquidación, cancelación con cargo manual, firmas).
- **`IssuedDocument`** (`issued_documents`):
  - Inmutable (I-05): `id`, `kind`, `eventId` (FK), `paymentId?` (FK), `templateId` (FK), `templateVersion`, `layoutVersion`, `dataSnapshot Json`, `folio @unique`, `issuedAt`, `issuedById` (FK `users`), `supersedesId? @unique` (FK propia), `reason?`.
  - Estado técnico: `renderStatus` (`RenderStatus`: `PENDING | READY | FAILED | MISSING`, default `PENDING`), `renderAttempts Int @default(0)`, `lastRenderError?`, `pdfPath?`, `contentHash?`, `readyAt?`.
  - `CHECK ((kind = 'RECEIPT') = (payment_id IS NOT NULL))`.
  - Índice único `(payment_id) WHERE kind = 'RECEIPT' AND supersedes_id IS NULL` (decisión 8).
  - Índice único `(event_id) WHERE kind = 'CONTRACT' AND supersedes_id IS NULL` (un contrato original por evento; el vigente es el que nadie sustituye).
  - Índices `(event_id)`, `(render_status)`.
  - Trigger: rechaza `UPDATE` de toda columna inmutable y todo `DELETE`.
- **Secuencias** `doc_folio_contract_seq`, `doc_folio_receipt_seq`, `doc_folio_statement_seq`.
- **`Company.logoSha256 String?`** (decisión 12).
- **`Settings.autoIssueContract`**: default `true` y `UPDATE settings SET auto_issue_contract = true` (decisión 3).

Columnas de fecha como el resto del proyecto (`DateTime`, UTC). No se tocan migraciones aplicadas. V4b no tiene migración.

## Snapshot (`snapshotVersion: 1`)

Todo lo que el PDF muestra, ya resuelto; el render no lee nada vivo ni convierte tiempo o dinero.

- `company`: nombre, razón social, RFC, dirección, teléfono, correo, `primaryColor`, `logo: { sha256, ext } | null`.
- `customer`: nombre, teléfono, correo.
- `event`: tipo, fecha local con día de la semana, horario, `endsNextDay`, salón, asistentes, vendedor, estado.
- `lines` vigentes: tipo, descripción, cantidad, unitario, importe.
- `balance`: contratado, cobrado, pendiente, saldo a favor, anticipo mínimo, "liquidar antes del".
- Por tipo: `receipt` (importe, importe con letra, método, fecha efectiva, referencia, quién registró, saldo después del abono, `reviewStatus: 'PENDING'`); `statement` (abonos, anulaciones y devoluciones a la fecha); `contract` (folio y fecha de la versión sustituida, si hay).
- `issuedAtLocal`: fecha y hora de emisión formateadas en la zona del evento.

Importes como cadena decimal entera de centavos y fechas ya formateadas con `src/lib/time`.

## Reglas de dominio (puras, Vitest sin BD)

- **`documents/domain/folio.ts`**: `formatFolio(kind, n)` (decisión 4).
- **`documents/domain/markers.ts`**: `resolveMarkers(body, snapshot)`; un marcador desconocido lanza error (la prueba de siembra lo recorre).
- **`documents/domain/amount-in-words.ts`**: `amountInWords(cents)` en español de México (cero, centavos, "UN PESO", miles, millones).
- **`documents/domain/snapshot.ts`**: tipo del snapshot y su validación con Zod.

## Casos de uso y emisión (fase 1)

Orden en los manuales: `authorize` → `withTx` → `lockEventInScope` → `withIdempotency` → reglas → snapshot → `nextval` del folio → fila `PENDING` → `boss.send('documents.render', …, { db: fromPrisma(tx), singletonKey: id })` → `audit.record`. Respuestas con el id, el folio y el estado.

**V4a**
- **Recibo en `postPaymentInTx`**, después del `ACCRUAL`. Lo heredan `registerPayment`, "Apartar y abonar", "Re-apartar y abonar" y "Extender y abonar"; la idempotencia es la de la operación madre y el índice único la refuerza (CA-4).
- **`retryRender(ctx, documentId)`**: `document.issue` en alcance; `FAILED` o `MISSING` → `PENDING` y encola con la misma `singletonKey`. Idempotente por estado, sin clave.

**V4b**
- **Contrato automático**: con `autoIssueContract` y sin contrato original, en la misma transacción en que el evento pasa a `CONFIRMED` (`postPaymentInTx` y `confirmWithoutDeposit`). Snapshot ya confirmado.
- **`issueContract(ctx, eventId, { idempotencyKey })`**: `document.issue`; `CONFIRMED`/`COMPLETED` (`CONTRACT_NOT_ALLOWED_IN_STATE`); ya existe → `CONTRACT_ALREADY_ISSUED`. Scope `document.issue`.
- **`reissueContract(ctx, eventId, { reason, idempotencyKey })`**: `document.reissue` (P/A), solo `CONFIRMED`, motivo obligatorio; sustituye al vigente (`supersedesId`), folio nuevo. Scope `document.reissue`.
- **`issueStatement(ctx, eventId, { idempotencyKey })`**: `document.issue`, cualquier estado salvo `DRAFT`. Scope `document.issue`.
- Módulo apagado: los tres manuales y `retryRender` → `Forbidden`. Actor de sistema: no emite (solo `system.renderDocument`; CA-23).

## Render (fase 2, worker) y descarga

- **Cola `documents.render`**: `retryLimit 3`, `retryBackoff`, `expireInSeconds 180`, `singletonKey = issuedDocumentId`.
- **Handler** con actor `worker:documents.render`: si `READY` y el archivo existe con el mismo hash, no hace nada. Si no: render desde `dataSnapshot` + plantilla `(id, version)` + `layoutVersion`; `documents/<id>.pdf.tmp` → `fsync` → `rename`; SHA-256; `UPDATE … SET render_status = 'READY', pdf_path, content_hash, ready_at WHERE id AND render_status IN ('PENDING','FAILED','MISSING')`. Cada intento suma `renderAttempts`; al cuarto fallo `FAILED` con `lastRenderError` y log `error`.
- **Hash reproducible**: `<Document>` con `creationDate` y `modDate` = `issuedAt`, `producer` y `creator` constantes; fuentes estándar de PDF (Helvetica), sin fuentes incrustadas. **Primera tarea de V4a**: renderizar dos veces el mismo snapshot da el mismo SHA-256. Si react-pdf 4.9.0 no lo cumple, se detiene la entrega y se consulta al usuario.
- **`maintenance.cleanup`** borra `.pdf.tmp` de más de un día.
- **`GET /api/documents/{id}`**: `requireCtx` → módulo encendido → `authorize(ctx, 'venue.read', event.venueId)` como las lecturas del Detalle (fuera de alcance `Forbidden`, CA-1) → no `READY` → `409` "Se está generando" → `ENOENT` → `MISSING`, encola y `409` → hash distinto → `MISSING`, log `error` "archivo alterado", encola y `409` → si no, `application/pdf`, `Content-Disposition: inline; filename="Recibo R-000123.pdf"`, `Cache-Control: private, no-store`.

## Pantallas

- **Pestaña Pagos (V4a).** Cada abono muestra su recibo `R-…`: "Generando…" (consulta cada 3 s hasta un minuto; después "Tarda más de lo normal" y un botón de actualizar), **Descargar** y **Compartir** en `READY`, "No se pudo generar" + **Reintentar** en `FAILED`, "Se está regenerando" en `MISSING`, "Sin recibo" para abonos anteriores a V4. Pago anulado: "Recibo de pago anulado el <fecha>" con el PDF descargable. Con el módulo apagado no se muestra.
- **PDF del recibo**: folio, empresa y logo, cliente, evento y salón, importe en número y con letra, método, fecha efectiva, referencia, saldo después del abono, quién registró, "Revisión del abono: Pendiente".
- **Pestaña Documentos (V4b)**, en lugar de "Disponible en una próxima entrega":
  - **Contrato**: vigente con folio, versión y fecha; anteriores plegadas con "Sustituido por C-…"; **Emitir contrato** si falta y el estado lo permite; **Nueva versión** (P/A, `CONFIRMED`) con diálogo de motivo y resumen ("El contrato C-000041 queda sustituido; el nuevo tendrá folio nuevo").
  - **Estados de cuenta**: lista y **Generar estado de cuenta**.
  - **Recibos**: la misma lista que en Pagos.
  - Vacío: "Aún no hay documentos. El contrato se emite al confirmar el evento." (otro texto si `autoIssueContract` está apagado).
  - Módulo apagado: la pestaña no aparece.
- **Configuración → Empresa (P, V4b)**: sección "Documentos" con el interruptor "Emitir el contrato automáticamente al confirmar". No existe aún una pantalla de políticas; esta sección vive en Empresa hasta que V8 la reorganice.
- **Configuración → Apariencia (V4a)**: aviso de logo WebP (decisión 12).

## Permisos

Sin acciones nuevas en `src/lib/authz.ts`: `document.issue` (V+), `document.reissue` (A+), `system.renderDocument` (sistema). La descarga usa `venue.read` con el salón del evento, igual que las consultas del Detalle. El módulo apagado se comprueba en el caso de uso y en la ruta.

## Pruebas y criterios de cierre

Contra PostgreSQL real; carreras con dos conexiones y `waitForLockWait` o barreras.

**V4a**
- Hash reproducible (primera tarea) y hash fijo por layout `v1`.
- Unitarias de folio, marcadores (incluida la siembra) e importe con letra.
- Triggers de `document_templates` e `issued_documents` (`UPDATE` inmutable y `DELETE` fallan); segundo recibo original del mismo pago falla.
- **CA-4** ampliado: misma clave → un solo `RECEIPT`; un pago que falla después del recibo no deja fila ni trabajo.
- **CA-20**: `registerPayment` hace commit con el worker detenido (`RECEIPT PENDING` y su job); el handler deja `READY` con hash; borrar el archivo y descargar → `MISSING` → re-render con el mismo hash; alterar el archivo → `MISSING` + log; cuatro fallos → `FAILED`; "Reintentar" → `PENDING`.
- **CA-1** (V no descarga ni reintenta documentos del Salón B por ruta ni por acción) y **CA-23** (el sistema no emite).
- **E2E** (390×844): abono → "Generando…" → Descargar. El `webServer` de Playwright levanta también el worker.
- **CA-25** de la pestaña Pagos con recibos en sus estados, con P, A y V, móvil y escritorio.

**V4b**
- **CA-6**: contrato v1 `READY`; cambiar precio de paquete, líneas o sembrar una plantilla `v2` no cambia `dataSnapshot` ni `contentHash`; "Nueva versión" de A con motivo → v2 con folio nuevo y `supersedesId`, v1 descargable; V → `Forbidden`; fuera de `CONFIRMED` se rechaza.
- Contrato automático: por anticipo y por `confirmWithoutDeposit`; con el interruptor apagado no se crea. **CA-16 (a)**: dos abonos simultáneos → una confirmación y un solo contrato.
- Estado de cuenta: misma clave → mismo documento; otra clave → folio nuevo.
- Módulo apagado: automáticos se emiten; manuales `Forbidden`; pestaña oculta.
- **E2E (CA-11, tramo)**: ficha → reserva → cotizar → apartar y abonar el anticipo → confirmado → contrato `READY` descargado (390×844).
- **CA-25** de la pestaña Documentos y del interruptor con P, A y V: carga, error, vacío y muchas versiones.

**Puerta de cada plan**: `check:versions`, typecheck, lint, `pnpm test`, `pnpm test:db`, build, `pnpm test:e2e`, `migrate diff` sin diferencia y el recorrido renderizado anotado en `docs/status.md`.

## Qué no hace esta entrega

Editor de plantillas (decisión 1); comprobante de transferencia o depósito y la cola Aceptar/Rechazar/Saltar, con la re-emisión del recibo (V6, D-27); recibo de devoluciones; envío del PDF por la API de WhatsApp (§2.2); alertas por webhook de `FAILED`/`MISSING` y pendientes de PDFs fallidos en Inicio (V7/V9; en V4 quedan el log y la marca en pantalla); respaldo de recibos de pagos anteriores a V4 (decisión 14); bundle del worker con `tsup` (sigue con `tsx`).
