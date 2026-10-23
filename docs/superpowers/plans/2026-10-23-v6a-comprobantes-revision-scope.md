# V6a Comprobantes y revisión de abonos — alcance y diseño

> **For agentic workers:** este documento fija alcance, modelo de datos y decisiones de diseño de V6a. El plan TDD ejecutable se escribe aparte (`writing-plans`) una vez aprobado este documento: **un solo plan**, una rama, una puerta y un merge. REQUIRED SUB-SKILL al implementar: `superpowers:subagent-driven-development` o `superpowers:executing-plans`.

**Goal:** Las transferencias y los depósitos llevan comprobante (imagen o PDF) y nacen **Pendientes de revisión**: no cuentan como cobrado, no confirman el apartado y no generan comisión hasta que un administrador los acepta. Cola de revisión (Aceptar / Rechazar / Saltar) en `/cobros`, recibos re-emitidos con la palabra nueva, y el abono en efectivo sigue contando al momento.

**Architecture:** Sin módulo nuevo. `src/modules/payments/` es dueño de `Payment`, `PaymentReview` y `PaymentProof` (esquemas, dominio puro de transiciones, servicio, consultas con alcance). Dos casos de uso nuevos en `src/usecases/` (`acceptPayment`, `rejectPayment`) coordinan pagos, comisiones, eventos y documentos en la misma `tx`. `registerPayment` y «Apartar y abonar» / «Extender y abonar» deciden el estado inicial por método. El comprobante se sube en un paso aparte (ruta `POST /api/payment-proofs`) y se adjunta al abono dentro de la transacción de registro.

**Tech Stack:** El de V0–V5 más `sharp` **0.35.5 exacto** como dependencia directa (ya está en el lockfile como dependencia indirecta de Next, misma versión). Sin otros paquetes.

**Spec:** `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` (r6) §1.3 (D-14, D-15, D-19, D-27), §2.1, §3.4, §3.4.1, §3.6, §4.2, §4.3, §5.1, §5.2 (I-03, I-07, I-10, I-11), §5.4, §5.5, §7.2 (Registrar abono, Cobros), §8.2, §8.2.1, §8.3, §9.2 (CA-1, CA-4, CA-16, CA-20, CA-25). Depende de V5.5 y sus ajustes (en `main` desde `2800fa1`). Plan maestro: `V6` se divide en **V6a** (este) y **V6b** (caja, gastos y comisiones).

## Decisiones de alcance (acordadas con el usuario el 2026-10-23)

Las marcadas **[spec]** precisan o se apartan del texto del spec; el coordinador las anota en el spec (r7) con aprobación del usuario antes de cerrar V6a.

1. **V6 se divide en dos entregas.** V6a = comprobantes y cola de revisión (D-27). V6b = Cobros/caja, gastos y comisiones (pantallas, ajustes, pago al vendedor). V6a toca el núcleo (saldo, confirmación, comisión, recibos) y va primero; V6b es casi todo aditivo y se alcanza y planea después de integrar V6a.
2. **El abono Pendiente es un estado del mismo `Payment` (enfoque A).** `PaymentStatus` pasa a `PENDING_REVIEW | POSTED | REJECTED | REVERSED`. No hay tabla de abonos en revisión ni columna paralela `reviewStatus`. `balance.ts` ya suma solo `POSTED`: lo Pendiente queda fuera de «cobrado» por construcción **[spec]**.
3. **Métodos que piden comprobante: `TRANSFER` y `OTHER`.** `CASH` nace `POSTED`. El «depósito» de D-27 es el **depósito bancario** (ficha de ventanilla o cajero), no el depósito de garantía, que en este proyecto es el **anticipo mínimo** y no es un método. Sin cambiar el enum: la etiqueta de `OTHER` pasa de «Otro» a **«Depósito u otro»** en toda la interfaz y los documentos **[spec]**.
4. **Lo anterior a V6a queda como está.** Los abonos `TRANSFER` y `OTHER` registrados en V3–V5 siguen `POSTED` y no pasan por la cola. La migración no cambia ninguna fila de `payments` ni re-emite recibos. Los recibos de V4/V5 que dicen «Pendiente» son de prueba: no hay datos reales de clientes (confirmado por el usuario el 2026-10-23), así que no se construye comando ni pantalla para corregirlos. Si estorban en staging o en el e2e, se borran o se resiembran la base de prueba.
5. **El apartado con abono Pendiente no vence solo [spec].** El cron `holds.expire` y la expiración en línea (`expireHoldIfDue`, apartado solapado) tratan un `PENDING_REVIEW` como «hay dinero en revisión»: no expiran. Un indicador nuevo, `apartadoVencidoEnRevision` (`HOLD`, `now ≥ holdExpiresAt`, algún `PENDING_REVIEW`, cobrado 0), alimenta el pendiente de P/A en Inicio junto a `apartadoVencidoConAbono` (D-14). Si se rechaza el abono y no queda otro dinero, el apartado vuelve a poder expirar. El abono Pendiente no cuenta como cobrado ni confirma.
6. **Aceptar corre la misma lógica que registrar [spec].** En una transacción, bajo el candado del evento y con idempotencia: `PENDING_REVIEW → POSTED`; confirma si hay `HOLD` vigente y el cobrado alcanza el anticipo; escribe el `ACCRUAL` con la base disponible **en ese momento** (la comisión sigue el orden de aceptación, no el de registro); emite el recibo «Aceptado». Si el evento ya no admite ese abono (§3.4, §3.4.1; por ejemplo, cancelado y por encima del cargo pendiente), aceptar falla con el mismo error que registrar y el abono sigue Pendiente para que P/A lo rechace con motivo.
6 bis. **Apartado vencido solo por esperar la revisión [spec; surgió al escribir el plan].** Como un abono Pendiente impide que el apartado expire (decisión 5), al revisarlo tarde el apartado suele estar vencido. Aceptar lo trata como **vigente** si el abono se registró antes del vencimiento: confirma por anticipo con normalidad. Si se registró después del vencimiento (solo posible con «Extender y abonar», que mueve el vencimiento), rige §3.4 sin excepción. Sin esta regla, el cliente que pagó a tiempo quedaría con «apartado vencido con abono» solo por la demora de quien revisa.
7. **Rechazar no tiene efecto contable [spec].** `PENDING_REVIEW → REJECTED` con motivo obligatorio, sin asiento de comisión ni cambio de saldo. Emite el recibo «Rechazado». `REJECTED` es terminal; si el cliente manda otro comprobante, se registra un abono nuevo.
8. **La caja fecha el abono el día que se registró, no el día que se aceptó [spec; confirmado por el usuario].** La fecha de caja es `paidAt` (fecha efectiva, §8.5): por defecto el día del registro, y P/A pueden capturar un día pasado (§3.4.1). `paidAt` no cambia al aceptar. Una transferencia registrada el 30 de octubre y aceptada el 3 de noviembre aparece en octubre. La aceptación guarda quién y cuándo en `PaymentReview`, y `recordedAt` queda visible en el detalle. `PENDING_REVIEW` y `REJECTED` no son movimientos de caja (V6b).
9. **Saltar no cambia estado ni deja rastro.** La cola va por `recordedAt` ascendente; Saltar pasa al siguiente dentro de la sesión del navegador (no se guarda nada).
10. **Quién revisa [spec; confirmado por el usuario].** Acción nueva `payment.review` (A y P). Administrador solo en sus salones. Quien registró el abono y es Administrador o Propietario también puede aceptarlo, con auditoría. Razón: normalmente solo el titular de la cuenta bancaria tiene acceso para verificar el depósito, y ese titular es quien suele registrar y aceptar. El sistema no separa quién registra de quién acepta. El Vendedor nunca revisa, aunque haya registrado el abono.
11. **Comprobante en dos pasos.** `POST /api/payment-proofs` (ruta, `authorize('payment.register')`, sin el tope de 1 MB de las Server Actions) valida, compacta y deja el archivo **en espera**; devuelve `proofId`. `registerPayment` recibe `proofId` y, en su transacción, crea el abono Pendiente y adjunta el comprobante. Si la subida no termina, no existe nada. Si falla el registro, el reintento usa el mismo `proofId` y la misma clave de idempotencia. `maintenance.cleanup` borra comprobantes en espera de más de 24 h **[spec]**.
12. **Tipos y límites [spec].** JPEG, PNG, WebP y PDF; el tipo se decide por los primeros bytes, no por el tipo declarado. Hasta 10 MB al entrar. Imágenes: decodificadas y recodificadas con `sharp` a JPEG, lado mayor 2000 px, calidad 80, **sin metadatos** (quita GPS y EXIF); un archivo que no decodifica se rechaza. PDF: se guarda tal cual, debe empezar con `%PDF-` y no pasar de 5 MB. HEIC queda fuera (en iPhone el selector de archivos suele entregar JPEG; se verifica en la revisión renderizada).
13. **Un comprobante por abono.** `PaymentProof.paymentId` es único. Un abono en efectivo no lleva comprobante; si el usuario adjunta uno, se ignora.
14. **Quién ve el comprobante [spec; confirmado por el usuario].** Quien ya ve los pagos de ese evento, incluido el Vendedor asignado a ese salón: el mismo alcance que ya tiene Pagos, que es por salón y no por vendedor del evento. Se sirve por `GET /api/payment-proofs/{paymentId}` con `authorize` por el salón del evento, `X-Content-Type-Options: nosniff` y sin ejecución en el navegador.
15. **Recibos re-emitidos [spec].** Al aceptar o rechazar se emite un recibo nuevo (folio nuevo, `supersedesId` al vigente) con «Aceptado» o «Rechazado»; el original queda como versión anterior y sigue descargable. El motivo del rechazo es interno y **no** va en el recibo. El recibo de un abono en efectivo nace «Aceptado». La re-emisión es parte del caso de uso de revisar; el scope `document.reissue` sigue siendo P/A.
16. **Cobros se enciende en V6a con una sola vista, «Por revisar», solo para P/A.** La ruta `/cobros` queda lista para que V6b agregue pestañas. El Vendedor ve el estado de sus abonos en el evento, no la cola.
17. **Scopes de idempotencia nuevos [spec]** (§5.5): `payment.accept` y `payment.reject`. `payment.register` ya existe y su solicitud ahora incluye `proofId`.
18. **Fuera de V6a.** Caja, movimientos y reporte diario (CA-13, CA-18); gastos; pantallas de comisiones, ajustes y pago al vendedor (CA-12 completo); más de un comprobante por abono; HEIC; OCR; comprobante en devoluciones; aviso por WhatsApp al vendedor cuando se rechaza.

## Modelo de datos

**Una migración** (en la tarea de esquema):

- **Enum `PaymentStatus`:** agrega `PENDING_REVIEW` y `REJECTED`. Los abonos nuevos de `TRANSFER` y `OTHER` nacen `PENDING_REVIEW`; los de `CASH`, `POSTED`.
- **`PaymentReview`** (`payment_reviews`), mismo patrón que `PaymentReversal`: `id`, `paymentId @unique` (FK), `decision` (`ACCEPTED | REJECTED`), `reason String?` (obligatorio si `REJECTED`; `CHECK`), `byId` (FK `users`, `Restrict`), `at timestamptz @default(now())`. Histórica: trigger que rechaza `UPDATE` y `DELETE`.
- **`PaymentProof`** (`payment_proofs`): `id`, `paymentId String? @unique` (nulo mientras está en espera), `kind` (`IMAGE | PDF`), `path`, `contentHash` (SHA-256), `bytes Int`, `uploadedById` (FK `users`), `createdAt`, `attachedAt?`. Una vez adjunto es histórico: trigger que rechaza `DELETE` cuando `payment_id IS NOT NULL` (I-10); los en espera son «operativos eliminables».
- **Trigger de I-03** (`forbid_fact_change` de `payments`): solo permite `PENDING_REVIEW → POSTED`, `PENDING_REVIEW → REJECTED` y `POSTED → REVERSED`; todo lo demás se rechaza (importe, método, fechas y cualquier otra transición, incluida salir de `REJECTED` o `REVERSED`).
- **Índice** `payments(status, recorded_at)` para la cola y el cron. Es un índice normal y no parcial: PostgreSQL no deja usar un valor de enum recién agregado (`ADD VALUE`) dentro de la misma transacción de migración, y el índice parcial lo usaría (corregido al escribir el plan; ver T-1 del plan).
- **Archivo:** `FILES_DIR/proofs/<id>.<ext>`, escritura temporal → `fsync` → `rename` atómico (como los PDF de documentos). Entra en el respaldo de archivos sin cambios.

## Reglas de dominio (puras, Vitest sin BD)

- **Estado inicial por método:** `CASH → POSTED`; `TRANSFER | OTHER → PENDING_REVIEW` y exige `proofId`.
- **Transiciones del abono:** las tres de arriba; ninguna otra. Un abono `PENDING_REVIEW` no se anula ni se devuelve.
- **Saldo:** `cobrado` sigue sumando solo `POSTED` menos devoluciones `POSTED`. Se agrega `enRevision = Σ amount` de `PENDING_REVIEW` como cifra informativa; **nunca** reduce `pendiente`.
- **Vencimiento:** `expirable` exige además ningún `PENDING_REVIEW`. `apartadoVencidoEnRevision` (decisión 5).
- **Archivo de comprobante:** tipo por bytes, peso (10 MB entrada, 5 MB PDF), `%PDF-`, decodificación de imagen, recodificación a JPEG 2000 px q80 sin metadatos.

## Casos de uso

- **`registerPayment` / `postPaymentInTx`:** decide el estado inicial por método. Con `PENDING_REVIEW`: inserta el abono, adjunta el `proofId`, emite el recibo «Pendiente» y **no** confirma ni escribe `ACCRUAL`. Con `POSTED` (efectivo): igual que hoy, recibo «Aceptado». La repetición con la misma clave devuelve el resultado original (CA-4).
- **`acceptPayment(ctx, paymentId, input)`:** `authorize('payment.review')` → candado del evento en alcance → idempotencia (`payment.accept`) → comprobar `PENDING_REVIEW` (si no, `STATE_CHANGED` con quién lo revisó) → regla de estados de §3.4 → `POSTED` + `PaymentReview(ACCEPTED)` → confirmación condicional por anticipo → `ACCRUAL` → recibo «Aceptado» → auditoría. Todo o nada.
- **`rejectPayment(ctx, paymentId, input)`:** mismo candado e idempotencia (`payment.reject`) → `REJECTED` + `PaymentReview(REJECTED, motivo)` → recibo «Rechazado» → auditoría.
- **Expiración (`expireHoldIfDue`, cron e inline):** vuelve a comprobar bajo el candado que no hay `PENDING_REVIEW`.

## Pantallas

- **`/cobros` — «Por revisar» (P/A).** Lista de abonos `PENDING_REVIEW` en alcance, del más antiguo al más nuevo, con el selector de salón del shell. Cada elemento abre la revisión: comprobante grande (imagen con zoom; PDF en pestaña nueva); cliente, evento (fecha y salón), importe, método, fecha efectiva, referencia, nota, quién registró y cuándo; y el efecto de aceptar («Con este abono el apartado se confirma» / «Aún faltan $X de anticipo»). Botones **Aceptar** (con resumen y espera de confirmación del servidor), **Rechazar** (motivo obligatorio) y **Saltar**, todos ≥ 44 px. Si otro administrador ya decidió: «Ya fue revisado». Vacío: «No hay abonos por revisar.» Ítem «Cobros» de la navegación habilitado para P/A; V6b agrega pestañas.
- **Evento → pestaña Pagos y cabecera.** «En revisión» y «Rechazado» como etiqueta de texto (con el motivo en el rechazado). «En revisión: $X» aparte de lo cobrado. El formulario pide comprobante con Transferencia y «Depósito u otro»; el botón no envía hasta que la subida termina; progreso; si falla, «No se guardó nada».
- **Documentos.** Los recibos muestran «Revisión del abono: Pendiente / Aceptado / Rechazado»; el original queda como versión anterior.
- **Inicio (P/A).** Pendientes «Abonos por revisar (N)» → `/cobros` y «Apartado vencido con abono en revisión».
- **Estados de borde.** Carga con esqueleto; error en lenguaje llano; comprobante que no carga o PDF sin vista previa con enlace de descarga; texto extenso (referencia y nota largas) sin romper la retícula.

## Pruebas

- **Unitarias (sin BD):** transiciones, método → estado inicial, validación de archivo, `enRevision` fuera de `pendiente`, `expirable` con `PENDING_REVIEW`.
- **Con PostgreSQL real (dos conexiones y sincronización explícita donde hay carrera):**
  - Una transferencia nace `PENDING_REVIEW`: cobrado 0, sin `ACCRUAL`, no confirma, y ni el cron ni el apartado solapado expiran el `HOLD`.
  - Aceptar: `POSTED`, confirma si alcanza el anticipo, `ACCRUAL` con la base de ese momento, recibo «Aceptado» con `supersedesId`.
  - Rechazar: sin efecto contable, recibo «Rechazado» sin el motivo, y el apartado vuelve a poder expirar.
  - Carreras: aceptar contra aceptar, aceptar contra rechazar, aceptar contra expiración. Gana el que toma el candado; el otro recibe `STATE_CHANGED`.
  - Idempotencia de registrar, aceptar y rechazar (misma clave → mismo resultado; payload distinto → `IDEMPOTENCY_MISMATCH`).
  - Alcance (CA-1): Administrador de otro salón y Vendedor reciben `Forbidden` al revisar y al pedir el comprobante por URL directa, aunque manipulen `venueId`.
  - Orden de comisión: dos transferencias aceptadas en orden inverso al de registro reparten la base según la aceptación; el escenario de CA-12 sigue en verde.
  - Trigger de I-03: UPDATE de importe o método, salir de `REJECTED` o `REVERSED` y `DELETE` de un comprobante adjunto fallan.
  - Archivos: tipo falso con extensión `.jpg`, archivo > 10 MB, PDF > 5 MB e imagen corrupta se rechazan sin dejar archivo ni fila; una subida sin registro no crea abono; un `proofId` no se adjunta dos veces; el `cleanup` borra los en espera de más de 24 h; metadatos EXIF ausentes en la imagen guardada.
  - Aceptar un abono que el estado ya no admite falla y el abono sigue Pendiente.
- **E2E (Playwright, 390 y 1280):** el Vendedor registra una transferencia con foto → «En revisión» → el Administrador acepta → el evento confirma y el recibo dice «Aceptado». Segundo flujo: rechazo con motivo.
- **Revisión renderizada** como P, A y V a 390 y 1280: carga, error, vacío, imagen grande, PDF y texto extenso; selector de archivo en iPhone/Safari (HEIC) si hay dispositivo; sin esa evidencia la pantalla no se declara verificada (D-25, CA-25).
- **CA nuevo (propuesto): CA-27.** Una transferencia con comprobante nace Pendiente y no cuenta, no confirma ni genera comisión; aceptar la cuenta, confirma y genera la comisión con la base de ese momento; rechazar no tiene efecto contable; el apartado con abono Pendiente no vence solo; un abono Pendiente no se anula ni se devuelve; el comprobante y la cola respetan el alcance por salón.
- **Puerta:** `check:versions`, `typecheck`, `lint`, `pnpm test`, `pnpm test:db`, `pnpm build`, `pnpm test:e2e`, `prisma migrate diff` sin diferencia y `pnpm docs:check`.

## Cambios al spec (r7), solo con aprobación del usuario

- **D-27** precisado: métodos, vencimiento, fecha de la caja, orden de comisión, quién revisa, tipos y peso del comprobante.
- **§3.4 y §5.1:** estados de `Payment`, `PaymentReview` y `PaymentProof`; `enRevision` e indicadores nuevos.
- **§3.6:** el diagrama del abono con el `ACCRUAL` y la confirmación **al aceptar**.
- **§5.2 I-03** (transiciones permitidas), **§5.5** (scopes `payment.accept` y `payment.reject`), **§8.3** (`cleanup` de comprobantes en espera), **§4.3** (`payment.review`) y **§7.2** (Registrar abono y Cobros).
- **§9.2:** CA-27. **Plan maestro:** la fila «V6» pasa a «V6a» y «V6b».

## Documentación de la entrega

`docs/funciones/` (pagos-y-saldo, documentos, caja-gastos-cobros con el estado de V6a), `docs/manual/` (registrar un abono con comprobante; revisar), `docs/qa/` (casos nuevos y permisos), `docs/tecnica/` (datos, trabajos y operación), `docs/glosario.md` («Depósito u otro», «En revisión») y `pnpm docs:check` en verde, según `docs/agent/playbook.md` → «Documentar una entrega».

## Riesgos y puntos abiertos

- **`sharp` en la imagen de Docker.** Declararlo como dependencia directa no garantiza que el binario nativo esté en la imagen de producción. Verificar en la tarea correspondiente: `docker build` de la imagen y una subida real dentro del contenedor. No es un supuesto.
- **Recibos anteriores a V6a** (V4/V5) dicen «Pendiente» aunque su abono ya cuenta. Cerrado: son de prueba y no hay datos reales (decisión 4); no se corrigen.
- **Subida desde celular con red inestable.** Hay progreso y mensaje de fallo, pero no reanudación parcial: un archivo de 10 MB que se corta se vuelve a subir completo.
- **Ruta de subida y mantenimiento.** `POST /api/payment-proofs` debe responder `503 MAINTENANCE` durante `upgrade.sh`, como las Server Actions de mutación (CA-24).
- **El revisor compara a ojo** el comprobante con lo capturado; no hay OCR ni verificación bancaria. Es la regla de D-27, no un defecto.
- **Aceptación tardía y periodos.** Como la caja fecha por `paidAt` (decisión 8), aceptar tarde un abono registrado en un mes anterior mueve el flujo de ese mes ya consultado. Es coherente con los registros retroactivos de §8.5 y no hay cierre de caja en v1 (D-18); `recordedAt` y la fecha de la revisión permiten explicar el cambio. Si se acepta días después de fin de mes, V6b debe mostrarlo en el detalle.

## V6b — esquema de lo que sigue (no se planea hasta integrar V6a)

Cobros con pestañas de movimientos por fecha efectiva y filtro por método (vista `cash_movements`, CA-13, CA-18, `recordedAt` en el detalle); gastos de evento, de salón y generales con anulación (`Expense`, `ExpenseVoid`, CA-8); comisiones (pantalla propia y de salones, ajustes manuales con motivo, pago por saldo con `payCommission`, CA-12 completo y CA-16 g); «Mensajes inciertos» y los pendientes que V6 pueda llenar en Inicio. V6b tendrá su propio alcance y plan.
