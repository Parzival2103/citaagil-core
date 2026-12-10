# Cita Ágil — Especificación funcional y técnica (single tenant)

Fecha: 2026-10-12 · Estado: **r35 — garantía de daños como dinero en custodia (D-38); r34 — en un evento cancelado el ajuste de comisión solo puede restar (D-36); r33 — comentarios posteriores en eventos realizados (D-37); r32 — con paquete, el importe libre sale como extra en los documentos nuevos; r31 — la comisión se paga desde el día del evento (D-36); r30 — el vendedor ve y da de alta clientes, y no los edita; la ficha no lista abonos de eventos ajenos (D-35); r29 — la tarjeta del calendario muestra el cliente y, a la derecha, el vendedor, y no abre un detalle vacío (D-34); r28 — el vendedor asignado es quien ve el detalle del evento y de la cita; el compañero del salón ve una fila (D-34); r27 — el resultado del mes se calcula por fecha de evento y la caja sigue por fecha efectiva (D-33); r26 — la captura rápida guarda con dos botones y confirma el borrador con una ventana flotante; r25 — la cotización rápida de la página pública suma la marca «público» al catálogo (D-20, D-31); r24 — el cambio de fecha en Datos aplica el bloqueo de fecha; r23 — la captura rápida no se permite sobre una fecha tomada; r22 — día completo sin montaje ni limpieza; r20 — conexión de WhatsApp por instalación y plantillas de documentos por instalación; el avance vigente está en `docs/status.md`**

Ubicación del proyecto: `/Users/ingbrandonmtz/Documents/citaagil-single/`. Los sistemas anteriores (`../crmsalones`, `../villanovenasur`) permanecen intactos y solo se consultan en lectura.

### Historial de revisión

| Rev. | Fecha | Cambio |
|---|---|---|
| r1 | 2026-10-12 | Versión aprobada en brainstorming (secciones 1–12). |
| r2 | 2026-10-12 | Revisión de consistencia: reprogramación por actualización en sitio; ocupaciones de eventos vs. bloqueos; política de concurrencia por bloqueo de fila; idempotencia completa; devoluciones asignadas a pagos; caja como vista de hechos fechados; comisiones por asientos con beneficiario/tasa de origen; representación monetaria; capa de casos de uso; PDF en dos fases; estados de mensajes; verificación pg-boss `fromPrisma` y ventana de idempotencia Lebytek; tiempo congelado; demo, recuperación de acceso, ventana de mantenimiento; versiones verificadas; nuevos CA-14…CA-24; matriz de hallazgos (§13). Decisiones de negocio abiertas marcadas B-xx. |
| r4 | 2026-10-12 | Continuidad (`AGENTS.md`, `docs/decisions.md`, `docs/status.md`); D-24 módulos por instalación sin forks ni suscripciones; D-25 sistema visual temprano y personalización de marca; CA-25, CA-26, R-16; entrega V0.5 antes de pantallas de negocio; DoD de pantalla con revisión renderizada. |
| r5 | 2026-10-22 | Cierre de V5 (citas y WhatsApp): precisiones aprobadas por el usuario volcadas en §8.1.1 (citas núcleo, `CANCELLED(TEMPLATE_DISABLED)`, `APPOINTMENT_CLOSED`, `MODULE_DISABLED`, reintento manual sin tolerancia, plantillas en sitio, simulado sin panel, acciones `appointment.write`/`appointment.manage`, scopes de idempotencia nuevos, regla del 429 de Lebytek y ventana de 24 h). No cambia D-xx ni CA-xx. |
| r6 | 2026-10-22 | Parche de la entrega de documentación (hallazgos H-02, H-05, H-07 a H-11, H-13, H-14, H-19, H-22, H-24, H-25 y H-27 a H-35 de `docs/superpowers/plans/2026-10-21-documentacion-hallazgos.md`): D-26 y D-27 en el spec; decisiones `[spec]` de V3 (§3.4.1) y V4 (§8.2.1) volcadas; teléfono del usuario, variables con respaldo y scopes de V5; cobrado neto en D-14; `sellerMaxDiscountBps`; `PER_PERSON` no existe en v1; Server Action y servicios, escritura de `event_lines`, imagen y `post-restore` descritos como están en el código; pantallas de captura rápida y calendario; rótulo «Interés» y esquema claro/oscuro. Aprobado por el usuario. No cambia ningún CA-xx. |
| r7 | 2026-10-24 | Parche de V6a y V6b (`docs/superpowers/plans/2026-10-24-v6-propuesta-parche-spec-r7.md`), aprobado por el usuario. V6a (ya en `main`): D-27 precisado; `PENDING_REVIEW` y `REJECTED`; `PaymentReview` y `PaymentProof`; confirmación y comisión al aceptar; `payment.review`; CA-27. V6b (alcance aprobado, sin código aún): gastos con categoría fija, anulación del pago de comisión, `PAYOUT` sin evento, vista `cash_movements` leída por `reports`, `cash.read`, 10 % de comisión por defecto, Cobros e Inicio. |
| r8 | 2026-10-26 | Parche de V7, aprobado con `docs/superpowers/specs/2026-10-26-v7-panel-reportes-design.md`. Precisa §7.2, §8.4, §8.5 y CA-8: venta contratada, ventas por vendedor, pendiente a 7 y 30 días, resultado operativo, ocupación por fechas y CSV con `;` y coma decimal. No agrega D-xx. |
| r9 | 2026-10-27 | Parche de V6.5, aprobado con `docs/superpowers/specs/2026-10-27-v6.5-pantallas-pendientes-design.md`. Precisa §4.2, §4.3 y §7.2: no se puede dejar la instalación sin un propietario activo; al guardar como propietario se borran las asignaciones; Políticas, Catálogo y edición de salón (turnos sin apartado); Perfil edita nombre y teléfono. No agrega D-xx ni CA-xx. |
| r10 | 2026-10-28 | Planes por instalación, D-24. |
| r11 | 2026-11-02 | Parche de V8, aprobado con `docs/superpowers/specs/2026-10-29-v8-onboarding-design.md`. Precisa §2.1 y §7.2: pasos del onboarding según el plan, lo obligatorio primero y el resto con «Hacerlo después», hitos reales en vez de «primera operación guiada» y franja «Primeros pasos» en Inicio. No agrega D-xx. |
| r12 | 2026-11-04 | Parche de V9, aprobado con `docs/superpowers/specs/2026-11-03-v9-actualizaciones-controladas-design.md`. Precisa §10: la demo sale de V9; imagen construida por GitHub Actions con semver con regla; humo sin cuentas de servicio; respaldo externo cifrado (`rclone crypt`) al hosting del operador; alertas por Green API desde el host más un vigilante externo, sin `ALERT_WEBHOOK_URL`; `post-restore` y `verify-restore` completos. Agrega `RESTORED` a los motivos de `CANCELLED` de `OutboundMessage`. Cierra O-05. No agrega D-xx ni CA-xx. |
| r13 | 2026-11-06 | Consola del operador, aprobada con `docs/superpowers/specs/2026-11-06-consola-operador-design.md`. Agrega D-29 en §1.3; §2.3 precisa que el panel central excluido es el expuesto a internet o dentro de la aplicación; §10 describe la consola. No agrega CA-xx. |
| r14 | 2026-11-06 | Seguridad antes de la 1.0.0, aprobada por el usuario con `docs/superpowers/plans/2026-11-06-seguridad-antes-1.0.0-implementation.md` y el informe `docs/superpowers/plans/2026-11-06-revision-seguridad.md`. Precisa la viñeta «Seguridad» de §10: IP real y tope por correo en el login, cabeceras, tope de cuerpo en el proxy, límites de imágenes de comprobante, topes por contenedor y respaldos solo para root. No agrega D-xx ni CA-xx. |
| r15 | 2026-11-08 | Consola: reintentar un trabajo fallido con los mismos datos y dar de baja una instalación con confirmación escrita, aprobado por el usuario el 2026-11-08 (parche 2 del diseño `docs/superpowers/specs/2026-11-06-consola-operador-design.md`). Amplía D-29 y la viñeta de la consola en §10. No agrega D-xx ni CA-xx. |
| r16 | 2026-11-11 | Importador del sistema anterior, aprobado con `docs/superpowers/specs/2026-11-07-importador-design.md` (§10). Agrega D-30 en §1.3; §2.2 quita la importación Excel/CSV de las entregas posteriores; `system.import` en §4.4; teléfono vacío solo para clientes importados en §5.1; `ImportRecord` histórico en I-10; las escrituras `import…` en §6.4; R-17 y CA-28. |
| r17 | 2026-11-11 | Página pública por instalación, aprobada con `docs/superpowers/specs/2026-11-07-landing-design.md` (§9). Agrega D-31 en §1.3; §2.2 precisa que los portales con cuenta siguen fuera; `system.landing` en §4.4; entidad `Landing` en §5.1; fotos y bitácora en I-10; excepción de lectura sin sesión en §6.4; la página en `/` en §7.2; R-18 y CA-29. |
| r18 | 2026-11-12 | Consola: simular y publicar la página pública desde carpeta de trabajo en el VPS, aprobado con `docs/superpowers/specs/2026-11-12-consola-landing-design.md` (parche 3 del diseño de consola). Amplía D-29 y la viñeta de la consola en §10. Apagar sigue fuera de la consola. No agrega D-xx ni CA-xx. |
| r19 | 2026-11-17 | Conexión de WhatsApp por instalación, aprobada por el usuario el 2026-11-15 con `docs/superpowers/specs/2026-11-16-whatsapp-conexion-design.md`. Precisa §8.1: Green API como segundo proveedor, `idempotent` y `connection()` en la interfaz, pantalla Configuración → WhatsApp con QR, la regla de que un envío incierto con un proveedor sin idempotencia no se reintenta solo ni con «Reintentar», y las variables `GREENAPI_*`. Agrega la acción `whatsapp.connect` (solo Propietario, Max) en §4.3 y amplía D-29 y la viñeta de la consola en §10. No agrega D-xx ni CA-xx. |
| r20 | 2026-11-17 | Plantillas de documentos por instalación desde la consola, aprobado por el usuario el 2026-11-15 y 2026-11-16 con `docs/superpowers/specs/2026-11-16-plantillas-documentos-design.md`. Precisa §8.2 y §8.2.1: la plantilla v2 es `plantilla.txt` más `datos.json` (columna `document_templates.data`), con `layoutVersion 2` y foto `snapshotVersion 2`; publicar desde la consola crea la versión n+1 y lo ya emitido conserva la suya (I-05, I-06 intactos). Cambia DCM-RN-20 («textos fijos») y amplía D-29. Agrega D-32 en §1.3. No agrega CA-xx. |
| r21 | 2026-11-18 | Parche del calendario (hallazgo H-0004), aprobado por el usuario. Precisa §7.2, Calendario: tocar un día con un solo evento o una sola cita abre su pantalla (también un día pasado); un día vacío abre «Nueva reserva»; un día con más de un elemento, o con solo un bloqueo, abre la hoja del día. El comportamiento ya estaba en el código (`c6b47d3`) y en CAL-RN-04; el spec queda alineado. No agrega D-xx ni CA-xx. |
| r22 | 2026-11-19 | Día completo sin montaje ni limpieza, aprobado por el usuario en el chat del lote L-0003 (hallazgos H-0005, H-0007 y H-0008). Precisa §5.3 (conversión de `FULL_DAY`), I-02b, D-03, la transición a `COMPLETED`, CA-2, CA-9 y CA-14: el periodo de un salón de día completo es el día local exacto y los buffers solo cuentan en `TIME_RANGE`; lo guardado no se recalcula. No agrega D-xx ni CA-xx. |
| r23 | 2026-11-20 | La captura rápida no se permite sobre una fecha tomada, aprobado por el usuario en el chat del lote L-0004 (hallazgos H-0006 y H-0009). Precisa D-04 y §7.2: un evento vivo (Borrador, Cotizado, Apartado, Confirmado o Realizado) o un bloqueo administrativo del salón elegido en esa fecha rechaza la captura, también en salones por horario; ya no se capturan varios interesados en la misma fecha. I-02 no cambia. No agrega D-xx ni CA-xx. |
| r24 | 2026-11-20 | El cambio de la fecha de interés en Datos aplica el mismo bloqueo de fecha de la reserva nueva, aprobado por el usuario en el chat del lote L-0005 (hallazgo H-0010). Precisa D-04 y §7.2: un borrador o una cotización no cambia de fecha a una en que su salón ya tiene un evento vivo (Borrador, Cotizado, Apartado, Confirmado o Realizado) o un bloqueo administrativo; solo se revisa un cambio real de fecha. I-02 e I-02b no cambian. No agrega D-xx ni CA-xx. |
| r25 | 2026-11-23 | Cotización rápida en la página pública, aprobada por el usuario el 2026-11-23 con `docs/superpowers/specs/2026-11-23-cotizacion-publica-design.md`. Precisa D-20 (paquetes y servicios ganan la marca «Mostrar en la página pública», `isPublic`, apagada por omisión, que solo enciende el Propietario con `catalog.manage`) y D-31 (la página suma «Arma tu cotización»: paquete y servicios con cantidad del catálogo marcado como público y un subtotal estimado que se calcula en el navegador, sin guardar nada). Agrega `isPublic` a `Package` y `Service` en §5.1 y amplía la excepción de lectura sin sesión de §6.4 a esos paquetes y servicios (solo `id`, nombre y precio). No agrega D-xx, permisos ni CA-xx. |
| r26 | 2026-11-23 | La captura rápida guarda con dos botones y confirma el borrador con una ventana flotante, aprobado por el usuario en el chat del lote L-0013 (hallazgo H-0020). Precisa §7.2, Captura rápida: «Guardar y continuar» abre el evento; «Guardar borrador» abre una ventana central con cruz y «Completar» que sustituye al aviso que se iba solo y a la hoja con «Completar». Aplica también a «Nueva reserva» en la ficha del cliente. No cambia el caso de uso, D-04, I-02 ni EVT-RN-03; D-25 se cumple igual (la ventana se abre con la respuesta del servidor). No agrega D-xx ni CA-xx. |
| r27 | 2026-11-24 | Resultado del mes por fecha de evento, aprobado por el usuario el 2026-11-24 con `docs/superpowers/specs/2026-11-24-cobros-resultado-del-mes-design.md`. Precisa §7.2 (Inicio, Cobros), §8.5 (segundo lente por fecha de evento), R-08, CA-8 y CA-13 y agrega D-33: «Movimientos» de Cobros y las tarjetas de Inicio dejan de mostrar la caja y muestran lo cobrado de los eventos del mes, sus gastos y la comisión generada; los abonos de eventos de otros meses van aparte, sin sumar. La caja (D-18, `cash_movements`, «Por día» y el CSV de movimientos) no cambia. «Movimientos» muestra los 5 más recientes del mes. Sin migración. |
| r28 | 2026-12-02 | Visibilidad del vendedor, aprobada por el usuario el 2026-12-02 con `docs/superpowers/specs/2026-12-02-visibilidad-vendedor-design.md`. Precisa §4.2 y §4.3: el detalle completo de un evento o una cita es del propietario, del administrador en sus salones y del vendedor asignado; otro vendedor del mismo salón ve una fila (salón, fecha, horario, estado y vendedor) sin cliente ni dinero. Agrega D-34. Sin migración. No agrega CA-xx. |
| r29 | 2026-12-03 | La tarjeta del día, de la agenda y de Inicio muestra el nombre del cliente y, a la derecha, el del vendedor. El evento de otro vendedor no abre la pantalla de detalle. Precisa §4.2 y D-34. Sin migración. No agrega CA-xx. |
| r30 | 2026-12-03 | El vendedor ve y da de alta clientes, y no edita sus datos ni su etapa. La ficha solo lista abonos de eventos con detalle completo. Precisa §4.2, §4.3 y agrega D-35. Sin migración. No agrega CA-xx. |
| r31 | 2026-12-07 | La comisión se sigue anotando al cobrar y solo se paga desde el día del evento, aprobado por el usuario. Precisa §2.1, §4.3, §5.4, §5.6, §7.2, §8.5, CA-12 y CA-16 (g) y agrega D-36. Un cancelado no suma comisión, tampoco en el resultado del mes. Los asientos existentes no se modifican. Sin migración. No agrega CA-xx. |
| r32 | 2026-12-07 | Importe libre como extra en los documentos, aprobado por el usuario en el chat el 2026-12-07. Precisa §8.2 y el diseño de plantillas §2.1 y §3: con paquete en el evento, la foto v2 guarda las líneas `BASE` como `SERVICE`, así salen en el bloque `extras` y en `saldo.extras`; sin paquete siguen como renta base. Lo ya emitido no cambia (I-05, CA-6, CA-20). Sin migración. No agrega D-xx ni CA-xx. |
| r33 | 2026-12-09 | Comentarios posteriores en eventos realizados, aprobado por el usuario en el chat el 2026-12-09. Precisa §2.1, §4.3, §5.1, §5.2 (I-10), §5.4 y §7.2 y agrega D-37, R-19 y CA-30. Una migración aditiva (`event_comments`). |
| r34 | 2026-12-09 | En un evento cancelado el ajuste manual de comisión solo admite un importe negativo, aprobado por el usuario. Precisa §5.6. Sin migración. No agrega D-xx ni CA-xx. |
| r35 | 2026-12-09 | Garantía de daños, aprobada con `docs/superpowers/specs/2026-12-09-deposito-garantia-design.md` y confirmada por el usuario en el chat el 2026-12-09. Precisa §2.1, §3.4, §3.6, §4.3, §5.1, §5.2 (I-03, I-10), §5.4, §5.5, §7.2, §8.2 y §8.5 y agrega D-38, R-20 y CA-31. |
| r3.1 | 2026-10-12 | Corrección factual en CA-9: `America/Tijuana` observa DST (calendario de EE. UU.); `America/Mexico_City` es el caso sin DST. Detectado al redactar el plan de V0. |
| r3 | 2026-10-12 | Cierre de B-01…B-10 con el usuario (§11.1); nuevas decisiones D-14…D-23; regla de base comisionable limitada al contratado; `appointment.rescheduled`; instalación demo separada; zona horaria bloqueada tras la primera ocupación; CA-3, CA-12, CA-14, CA-19 actualizados. |

Convenciones del documento: **D-xx** decisión aprobada · **P-xx** propuesta técnica resuelta documentalmente en r2 · **B-xx** decisión de negocio resuelta en r3 (ver §11.1) · **I-xx** invariante · **CA-xx** criterio de aceptación · **H-xx** hallazgo de la revisión (§13). Índice de decisiones: `docs/decisions.md`. Estado de avance: `docs/status.md`.

---

## 1. Objetivo, usuarios, restricciones y decisiones aprobadas

### 1.1 Objetivo

Cita Ágil organiza reservas, clientes y pagos de salones, jardines y espacios de eventos en un solo lugar, sustituyendo libretas, hojas de cálculo y conversaciones de WhatsApp. Prioridades: captura rápida, claridad del saldo y disponibilidad confiable. Usuarios con poca experiencia tecnológica, incluidos adultos mayores, usando principalmente el celular.

Villa Novena Sur inspira los flujos; sus precios, horarios, anticipos y políticas no son reglas universales: se configuran por instalación.

### 1.2 Usuarios

| Rol | Qué hace | Dónde |
|---|---|---|
| Propietario (P) | Todo, incluida configuración, usuarios, plantillas, auditoría y pago de comisiones | Todos los salones, implícito |
| Administrador (A) | Gestión operativa: eventos, pagos, anulaciones, devoluciones, reprogramación, cancelación, gastos de sus salones, comisiones de sus salones (consulta/ajuste), reportes | Salones asignados |
| Vendedor (V) | Alta de clientes, sin editar sus datos; citas, borradores/cotizaciones, apartar, registrar abonos de lo asignado, emitir documentos; ve sus comisiones | Salones asignados |
| Sistema (worker/CLI) | Expirar apartados, completar eventos, enviar mensajes, renderizar PDF, procedimientos de operación | Todos los salones, solo acciones enumeradas (§4.4) |

### 1.3 Decisiones aprobadas (D-xx)

- **D-01 Single tenant.** Una instalación = una empresa cliente con uno o varios salones y varios empleados. Sin `tenant_id`, sin selector de empresas, sin registro público, sin subdominios por tenant, sin membresías multitenant. Mismo repo e imagen para todas las instalaciones; diferencias solo por configuración y plantillas.
- **D-02 Salón como dimensión real.** Eventos, ocupación, citas, bloqueos y permisos identifican salón. Clientes y catálogos son compartidos.
- **D-03 Ocupación por intervalo.** La disponibilidad se modela como intervalo de instantes `[inicio, fin)` por salón, con buffers de montaje/limpieza configurables que solo cuentan en el modo por horario. "Día completo" y "turnos" son modos de captura que rellenan el intervalo. Garantía con restricción de exclusión en PostgreSQL.
- **D-04 Apartado explícito con vencimiento.** La captura rápida crea un borrador sin ocupar, pero no lo crea sobre una fecha que el salón elegido ya tiene tomada: un evento vivo (Borrador, Cotizado, Apartado, Confirmado o Realizado) o un bloqueo administrativo en esa fecha la rechazan con «<Salón> ya está ocupado el <fecha>. Elige otra fecha.», sin crear cliente ni evento. Lo mismo vale al cambiar la fecha de interés de un borrador o una cotización en el detalle del evento. "Apartar" ocupa con `holdExpiresAt` configurable (default 48 h). El anticipo mínimo confirma. P/A pueden extender o confirmar sin anticipo con motivo auditado. Solo expira automáticamente un `HOLD` sin ningún pago (D-14).
- **D-05 Rol + asignación.** El rol define acciones; la asignación usuario↔salón define alcance. Propietario implícito en todos los salones.
- **D-06 Recordatorios configurables.** Cuatro avisos de cita (al registrar, −60 min, −30 min, al inicio), cada uno con destinatario `STAFF | CUSTOMER | BOTH` y plantilla propia. **Default: los cuatro habilitados y dirigidos solo al personal (vendedor asignado).**
- **D-07 Separación de citas por vendedor.** La cita tiene duración (default configurable 60 min); el solapamiento se valida por vendedor asignado como aviso bloqueante que P/A pueden anular con motivo. No se valida por salón ni con restricción SQL; se serializa por vendedor (§5.4).
- **D-08 Precio en líneas congeladas.** El evento tiene líneas de precio con importe propio (no referencia viva al catálogo). Descuento es línea negativa con motivo. Cambios tras pagos: P/A con auditoría; solo quitar una línea pide motivo (cambio aprobado por el usuario, 2026-11-14).
- **D-09 Alcance de lanzamiento.** Núcleo + comisiones + gastos/caja + onboarding con barra de progreso (ver §2). Cierre de caja diferido a v1.1 (D-18).
- **D-10 Stack.** Prisma 7.10 pinneado + Better Auth 1.7 con adaptador oficial; Next.js 16.4 App Router monolito modular; pg-boss sobre PostgreSQL; `@react-pdf/renderer`; `react-big-calendar` (§6.2).
- **D-11 Dinero exacto.** Centavos enteros (`bigint`); porcentajes en basis points; redondeo half-up simétrico a centavo, una vez por movimiento (§5.6).
- **D-12 Pagos inmutables.** Un pago no se edita ni borra; se anula (corrección de registro) o se registra una devolución asignada a ese pago (dinero real). Idempotencia por clave con comparación de solicitud (§5.5).
- **D-13 Tres ejes de estado.** Etapa comercial del cliente, estado de reserva del evento y saldo derivado de movimientos son independientes como estados: cambiar uno a mano no mueve a los otros. La etapa del cliente tiene cuatro valores (`CONTACTADO`, `COTIZADO`, `GANADO`, `PERDIDO`; se quita `SEGUIMIENTO`) y el sistema la mueve en tres hechos concretos: cotizar, registrar un abono y cancelar un evento (§3.3) (cambio aprobado por el usuario, 2026-11-15).
- **D-14 Dinero recibido nunca libera ni regresa estado (B-01).** Con `cobrado > 0` (§3.4: abonos vigentes menos devoluciones vigentes) el sistema no expira un `HOLD` ni regresa un `CONFIRMED`; marca `apartadoVencidoConAbono` o `anticipoInsuficiente` y solo P/A deciden (extender, confirmar por excepción, cancelar y devolver).
- **D-15 Pagos solo con ocupación (B-02).** No se aceptan pagos en `DRAFT`/`QUOTED`; la UI ofrece "Apartar y abonar" atómico. Sobre un `HOLD` vencido o `EXPIRED`, V no puede abonar; P/A usan "Extender y abonar" / "Re-apartar y abonar" con motivo.
- **D-16 Cargo por cancelación manual (B-03).** Al cancelar, P/A fijan `cancellationChargeAmount` (default 0, máximo el contratado) con motivo; sin penalizaciones automáticas.
- **D-17 Ocupación histórica y re-apartar (B-04).** La ocupación de un `COMPLETED` se conserva; un `EXPIRED` puede re-apartarse reutilizando el flujo de "Apartar".
- **D-18 Cierre de caja diferido (B-05).** v1 entrega la vista `cash_movements` con reporte diario por método; apertura/arqueo/bloqueo de periodos en v1.1.
- **D-19 Comisiones (B-06).** La tasa del evento se congela al asignar vendedor y **no es editable en v1**. La base comisionable se limita al total contratado: el exceso cobrado no genera comisión (regla exacta en §5.6).
- **D-20 Catálogo, cotización y visibilidad (B-07).** Solo P edita el catálogo. V cotiza con líneas de catálogo a precio vigente, cantidades y descuento acotado; sin importes libres. No se revela ninguna actividad fuera del alcance del usuario. La marca `isPublic` («Mostrar en la página pública», apagada por omisión) de cada paquete y servicio la enciende solo P; solo lo marcado y no archivado sale en la cotización rápida de la página pública (D-31, r25).
- **D-21 Aviso de reprogramación (B-08).** Plantilla `appointment.rescheduled` (default STAFF, deshabilitable); no se repite `appointment.created`.
- **D-22 Demo separada (B-09).** Datos de ejemplo solo en una instalación demo (perfil `demo` de Compose, `APP_MODE=rehearsal`, seed propio). No existe `isDemo` en el modelo.
- **D-23 Zona horaria bloqueada (B-10).** Se elige en onboarding y se bloquea al crear la primera ocupación; en v1 no se cambia. `cli change-timezone` asistido queda para v1.1.
- **D-24 Plan por instalación.** El mismo repo e imagen exponen todo el producto. Cada instalación declara en su `.env` el plan contratado (`PLAN=starter|plus|max`) y los topes `MAX_VENUES` y `MAX_USERS`. Starter es 1 salón y 3 usuarios: clientes, calendario, apartado, un precio y abonos en el evento. Plus es 3 y 8, y suma catálogo, cotización, anticipo que confirma solo, documentos, citas y Cobros. Max es 5 y 20, y suma comisiones, gastos, reportes y avisos de WhatsApp. Por encima de Max, cada paso suma 1 salón y 6 usuarios con las mismas áreas de Max (`5+n` salones y `20+6n` usuarios). Otra combinación no arranca. El Propietario no enciende áreas. `Settings.enabledModules` deja de autorizar. Un área fuera del plan se oculta, `authorize` la rechaza y el worker no envía sus avisos. Sus filas siguen guardadas. Los salones y usuarios que ya existían siguen operando aunque pasen el tope, y no se crean más hasta volver a caber. No hay forks, multitenant, ni cobro de la suscripción dentro de la aplicación. La tarifa del paso se cobra fuera.
- **D-25 Sistema visual temprano.** Tokens semánticos centralizados (color, tipografía, espaciado, componentes). Propuestas de Inicio, Calendario y Detalle del evento con pagos (móvil y escritorio, datos realistas) se aprueban visualmente **antes** de implementar pantallas de negocio. Personalización por instalación, solo P: nombre, logo, color principal, esquema claro/oscuro (cambia fondos, textos y bordes de toda la interfaz); vista previa y restablecer. Variantes del color principal con contraste verificable; se rechaza o ajusta un color que no permita pares legibles. La configuración se persiste y se aplica desde la primera pintura. DoD de cada pantalla: revisión renderizada móvil + escritorio (carga, error, vacío, contenido extenso).
- **D-26 Con cobrado > 0, el vendedor agrega paquete o servicio del catálogo y no quita líneas (V3).** Quitar pide motivo de P/A. Confirmado sin abono sigue cerrado para el vendedor. Motivo: lo vendido no se deshace solo; un extra de última hora no espera a un administrador (§4.3).
- **D-27 Comprobante y revisión de transferencias y depósitos (V6a).** Piden comprobante `TRANSFER` y `OTHER` (etiqueta «Depósito u otro»: depósito bancario, no el anticipo) y nacen `PENDING_REVIEW` hasta que el Propietario o el Administrador (en sus salones) los acepta, rechaza o salta; quien los registró también puede revisarlos. `CASH` nace `POSTED` y cuenta al momento. Lo Pendiente no cuenta como cobrado, no confirma, no genera comisión y no deja vencer el apartado. La caja fecha el abono por `paidAt`, no por el día en que se acepta; la comisión sigue el orden de aceptación. El recibo muestra Pendiente, Aceptado o Rechazado. Motivo: la contabilidad no trata como cobrado un depósito que nadie revisó (§3.4, §3.6, §7.2, §8.2, §8.5).
- **D-29 Consola del operador.** El operador ve y opera sus instalaciones desde una página que corre en el VPS como root y escucha solo en `127.0.0.1`; se abre por túnel ssh. Lanza el alta, la actualización, el enlace de acceso del Propietario, el cambio de dominio y la baja de una instalación (con confirmación escrita) llamando a los scripts de `scripts/ops/`; un trabajo fallido se reintenta con los mismos datos. También simula y publica la página pública desde la carpeta de trabajo `/root/landing-work/<cliente>/` vía `landing-work-remote.sh` / `landing-remote.sh` (Apagar sigue fuera de la consola; diseño `2026-11-12-consola-landing-design.md`). Da de alta el proveedor, la instancia y el token de WhatsApp de una instalación con `whatsapp-remote.sh` (los secretos van por la entrada estándar, nunca por argumentos; diseño `2026-11-16-whatsapp-conexion-design.md`). Desde r20 también gestiona las plantillas de documentos (D-32). Guarda la ficha comercial de cada cliente fuera de la app. De cada instalación lee solo conteos, fechas, salud y configuración no secreta: nunca datos de los clientes del salón. La app no depende de la consola ni la conoce. Motivo: agilizar las altas sin abrir a internet un panel con poder de root (diseño `2026-11-06-consola-operador-design.md`).
- **D-30 Importador del sistema anterior.** El operador carga en una instalación que todavía no opera los clientes, eventos, abonos y gastos de un sistema anterior, con un formato canónico de CSV, un mapa de valores por sistema y `pnpm cli import` (simulación y carga idempotente por clave de origen). Escribe el estado final por funciones de importación de cada módulo con el actor `cli:import`; lo importado no genera comisión, recibos ni contratos. Motivo: que un cliente nuevo migre sin captura manual sin romper las invariantes (diseño `2026-11-07-importador-design.md`).
- **D-31 Página pública por instalación.** Cada instalación puede publicar en `/` una página para sus clientes con su marca: fotos, espacios, paquetes con precio "desde", amenidades, reglas de reserva, ubicación y contacto por WhatsApp, y una consulta de disponibilidad fecha por fecha con sugerencias. Es la única lectura sin sesión de la app: no revela clientes, eventos, importes ni la lista de fechas ocupadas, y limita las consultas por IP. El contenido lo carga el operador con `pnpm cli landing load` y vive en la base; las fotos, en la carpeta de archivos. En todos los planes. Motivo: que el salón tenga su página y responda "¿tienen libre el sábado?" sin depender de un chat (diseño `2026-11-07-landing-design.md`). La página suma «Arma tu cotización» (r25): el visitante elige un paquete y servicios con cantidad entre los que P marcó como públicos y ve un subtotal estimado que se calcula en su navegador; no se guarda, imprime ni descarga nada, y un botón abre WhatsApp con la selección (diseño `2026-11-23-cotizacion-publica-design.md`).
- **D-32 Plantillas de documentos por instalación.** El texto del contrato, el recibo y el estado de cuenta de cada instalación lo edita el operador desde la consola, como un par `plantilla.txt` (texto con variables y bloques) y `datos.json` (lo que no está en la base: WiFi, depósito, contenido de cada paquete, tablas, firmas y pie de página). Publicar crea una versión nueva con diseño v2 y la deja activa; lo ya emitido conserva su plantilla y su diseño. El diseño base (logo, color, tipografía) sigue fijo y la app no tiene editor. Amplía D-29 y sustituye la regla de plantillas fijas de V4. Motivo: que cada salón use las cláusulas de su contrato sin tocar el código (diseño `2026-11-16-plantillas-documentos-design.md`; cambio aprobado por el usuario, 2026-11-15).
- **D-35 El vendedor no edita clientes.** Todo usuario activo ve y busca a todos los clientes. El vendedor los da de alta y no cambia nombre, teléfono, origen, notas ni etapa: la ficha no muestra «Editar» y el servidor lo rechaza. La etapa sigue moviéndose sola al cotizar, abonar o cancelar. En la ficha, un abono solo aparece si el evento tiene detalle completo (D-34). Aprobado por el usuario el 2026-12-03.
- **D-36 La comisión se paga desde el día del evento.** El asiento se escribe al cobrar, como siempre, pero solo se puede pagar cuando el evento está confirmado o realizado y su fecha ya llegó. Antes de eso el evento puede cancelarse. Un evento cancelado no genera comisión pagable, aunque se retenga el anticipo. Lo pagado de más se descuenta de las comisiones siguientes. Aprobado por el usuario el 2026-12-07.
- **D-37 Comentarios posteriores del evento realizado.** En un evento `COMPLETED`, el Propietario y el Administrador del salón agregan comentarios sobre cómo salió, con autor y fecha. No se editan ni se borran; las notas del evento no cambian. Los ve quien ve el detalle del evento (D-34), incluido el vendedor asignado, que no escribe. No salen en documentos ni en mensajes. Aprobado por el usuario el 2026-12-09.
- **D-38 Garantía de daños.** El depósito de garantía es dinero del cliente en custodia, fuera del saldo: no cuenta como cobrado, no confirma el apartado, no genera comisión ni aparece en el estado de cuenta. Hay como máximo una viva por evento. Se recibe sola o junto con un abono (un envío, un comprobante, un recibo, mismo método y fecha; se aceptan o rechazan juntos), se devuelve entera o se retiene una parte con motivo, y lo retenido es ingreso del salón sin comisión. En un evento `CANCELLED` o `EXPIRED` solo se devuelve entera. Plus y Max.

### 1.4 Restricciones

- TypeScript estricto, PostgreSQL autohospedado, Prisma con migraciones versionadas (SQL manual permitido y versionado).
- Reglas de negocio en módulos/servicios comprobables, no en componentes ni acciones.
- Permisos validados en servidor en cada consulta (incluidos Server Components), mutación, exportación, documento y descarga; el contexto de autorización se construye solo desde la sesión en servidor.
- Sin temporizadores en memoria para recordatorios; sin Redis/BullMQ (no hay necesidad demostrada).
- Secretos solo en servidor; proveedor WhatsApp simulado para desarrollo y pruebas.
- Español y MXN iniciales; zona horaria elegida en onboarding (`America/Tijuana` sugerida); nunca offsets fijos.

---

## 2. Alcance de lanzamiento, entregas posteriores y exclusiones

### 2.1 Lanzamiento (v1)

| Módulo | Incluye |
|---|---|
| Configuración y onboarding | Empresa, identidad visual (D-25: nombre, logo, color principal, esquema claro/oscuro (cambia fondos, textos y bordes de toda la interfaz), preview/reset), zona horaria, moneda, salones (modo de ocupación, buffers, capacidad, turnos), políticas (horas de apartado, anticipo, días de liquidación, descuento máximo de vendedor), paquetes y servicios, plantillas, canales de contacto, usuarios y asignaciones. El plan no se elige en esta pantalla: vive en el `.env` y el Propietario no enciende áreas (D-24). Onboarding por plan (Starter 4 pasos; Plus y Max 6) con barra de progreso (reutiliza la apariencia ya definida; r11). |
| Clientes | Datos, origen, notas, etapa comercial, aviso de duplicados, historial filtrado por alcance. |
| Citas comerciales | Visita o llamada, vendedor, salón opcional, fecha de interés, duración, aviso de solapamiento por vendedor serializado. |
| Calendario y disponibilidad | Vista mes y agenda/lista, filtros, captura rápida, borrador, apartado con vencimiento, reserva confirmada, bloqueo administrativo, reprogramación atómica en sitio, cancelación con cargo manual, evento realizado con ocupación histórica conservada, re-apartado de vencidos. |
| Eventos y cotizaciones | Líneas de precio congeladas, cotización convertible a reserva, vendedor responsable, asistentes, tipo, comentarios; comentarios posteriores del evento realizado (D-37). |
| Documentos | Plantillas versionadas de contrato, estado de cuenta y recibo; emisión en dos fases (snapshot + render recuperable); folio; descarga y preparación para compartir por WhatsApp. |
| Pagos y saldos | Abonos en efectivo/transferencia/otro, idempotencia completa, anulación, devolución asignada a pago, anulación de devolución, sobrepago, confirmación automática por anticipo, liquidación configurable. | Garantía de daños en custodia (D-38; Plus y Max).
| Comisiones | Tasa congelada por evento (no editable), base limitada al contratado, asientos con beneficiario y tasa de origen, ajustes manuales, pagos de comisión por lo disponible: eventos cuya fecha ya llegó (D-36). |
| Gastos y caja | Gastos generales y por evento (inmutables, anulables), caja como vista de hechos fechados por fecha efectiva, separación efectivo/transferencia, reporte diario. Sin cierre de caja en v1. |
| Notificaciones WhatsApp | Cuatro avisos de cita más aviso de reprogramación, plantillas, adaptadores Lebytek y Green API + simulado, conexión del número por QR, worker persistente, estados precisos, conciliación de inciertos, pantalla de mensajes. |
| Panel y reportes | KPIs con fórmula explícita, reportes por fecha de evento y fecha efectiva de cobro, exportación CSV con permisos. |
| Operación | Docker Compose por instalación (y para desarrollo/CI desde V0), scripts install/upgrade (ventana de mantenimiento)/backup/restore, health, alertas por webhook, logs, auditoría, recuperación de acceso del propietario. |

### 2.2 Entregas posteriores (priorizar por separado, no en v1)

Proveedores como entidad · inventario básico · sincronización unidireccional a Google Calendar · recordatorios de cobro y avisos de evento por WhatsApp al cliente · envío de PDF por API de WhatsApp · gráficas · portales de clientes y proveedores (con cuenta; la página pública de D-31 no tiene cuentas) · crédito a favor transferible entre eventos · penalizaciones automáticas por cancelación · fidelidad HTML arbitraria en PDF · cierre de caja con apertura/arqueo y bloqueo de periodos (v1.1) · `cli change-timezone` asistido con recálculo (v1.1) · edición de la tasa de comisión por evento · penalizaciones automáticas por cancelación. La importación desde otro sistema pasa a D-30 (clientes, eventos, abonos y gastos); la de citas, catálogo y devoluciones sigue fuera.

### 2.3 Exclusiones (salvo aprobación expresa)

Multitenancy compartido; facturación de suscripciones de Cita Ágil; el plan vive en el `.env` de cada instalación; dentro de la aplicación no se cobra ni se administra la suscripción; app nativa; marketplace; contabilidad fiscal; CFDI; pagos en línea; firma electrónica avanzada; IA integrada; automatizador genérico; inventario avanzado; panel central de instalaciones expuesto a internet o dentro de la aplicación (la consola del operador de D-29 corre solo en el VPS). Los pagos de un evento no se confunden con los pagos por contratar el software. El mismo código corre en la instalación demo y en las reales (D-22).

---

## 3. Flujos principales y estados/transiciones

### 3.1 Flujo principal (recorrido vertical prioritario)

```mermaid
flowchart LR
    Captura["Captura rapida: nombre, telefono, fecha"] --> Draft["Event DRAFT (sin ocupacion)"]
    Draft --> Quote["Lineas de precio: QUOTED"]
    Quote --> Hold["Apartar: HOLD + Occupancy con vencimiento"]
    Hold -->|"abono >= anticipo minimo"| Confirmed["CONFIRMED: ocupacion sin vencimiento"]
    Hold -->|"vence sin dinero"| Expired["EXPIRED: libera fecha"]
    Confirmed --> Contract["Contrato PDF (snapshot)"]
    Confirmed --> Payments["Abonos hasta liquidar"]
    Payments --> Completed["COMPLETED al terminar la ocupacion"]
```

### 3.2 Estado de reserva `Event.status`

| Desde | Hacia | Quién | Efecto |
|---|---|---|---|
| — | `DRAFT` | P, A, V | Crea cliente (o enlaza existente) y evento sin ocupación |
| `DRAFT` | `QUOTED` | P, A, V | Al guardar al menos una línea de precio |
| `DRAFT`, `QUOTED` | `HOLD` | P, A, V | Inserta `Occupancy(kind=EVENT)`; `holdExpiresAt = now + holdHours`; opcionalmente "Apartar y abonar" en la misma transacción |
| `HOLD` | `CONFIRMED` | Sistema al registrar pago que cumple `depositRule`; P, A manual con motivo | `holdExpiresAt = null`; la fila de `Occupancy` no cambia; solicita contrato si `autoIssueContract` |
| `HOLD` | `EXPIRED` | Sistema (cron `holds.expire` o en línea al chocar un nuevo apartado) | Solo si `now ≥ holdExpiresAt` **y `cobrado` (§3.4) no es mayor a cero** (D-14). Borra la fila `Occupancy`; registra `expiredAt`; aviso interno al vendedor. Un `HOLD` vencido con dinero cobrado no expira: queda marcado `apartadoVencidoConAbono` y sigue ocupando hasta que P/A decidan |
| `HOLD` | `HOLD` (extender) | P, A con motivo | Actualiza `holdExpiresAt`; "Extender y abonar" registra además el pago en la misma transacción (D-15) |
| `EXPIRED` | `HOLD` (re-apartar) | P, A, V (con abono: solo P, A) | Nueva `Occupancy` si la fecha sigue libre; nuevo `holdExpiresAt`; `expiredAt` queda en el historial (D-17) |
| `DRAFT`, `QUOTED`, `HOLD`, `CONFIRMED` | `CANCELLED` | P, A con motivo | Borra la fila `Occupancy`; pagos intactos; fija `cancellationChargeAmount` (default 0, máximo contratado; D-16); devoluciones aparte |
| `CONFIRMED` | `COMPLETED` | Sistema (`events.complete`) al pasar `upper(Occupancy.period)` (fin de ocupación; en `TIME_RANGE` incluye el buffer posterior y en `FULL_DAY` es la medianoche local que cierra el día); manual P, A | Conserva la fila `Occupancy` (histórica; D-17); cierra edición de fechas y líneas; pagos y devoluciones siguen permitidos |
| `HOLD`, `CONFIRMED` | mismo estado (reprogramar) | P, A | `UPDATE` en sitio de `Occupancy.period`/`venue_id` y de los campos locales del evento en una transacción; si la exclusión falla, rollback total (P-01) |

Completar un evento **no** equivale a liquidarlo: el saldo sigue derivándose de movimientos (§3.4).

**Expiración como política temporal (P-03).** Un apartado es expirable cuando `now ≥ holdExpiresAt` y su `cobrado` (§3.4) no es mayor a cero (si todos los abonos se anulan o se devuelven, el apartado vuelve a poder expirar), independientemente de si el cron ya corrió. La función única `scheduling.expireHoldIfDue(eventId)` la aplica (a) el cron cada minuto (demora esperada ≤ 2 min) y (b) en línea el servicio `hold()`/`reschedule()` cuando la exclusión choca con una `Occupancy` cuyo evento es expirable: lo expira bajo su bloqueo de fila y reintenta una sola vez. El resultado no depende de quién gana la carrera: después de `holdExpiresAt` un apartado sin pagos ya no puede confirmarse por pago de V (D-15) ni bloquear a terceros. Un `HOLD` vencido **con** pagos sigue bloqueando la fecha (D-14): el nuevo apartado recibe `ConflictError` y el evento aparece en la lista de pendientes de P/A.

### 3.3 Etapa comercial `Customer.pipelineStage`

`CONTACTADO`, `COTIZADO`, `GANADO`, `PERDIDO` (cambio aprobado por el usuario, 2026-11-15: se quita `SEGUIMIENTO`). Editable manualmente en todo momento. Además, el sistema la mueve solo, en la misma transacción del hecho que la causa (cambio aprobado por el usuario, 2026-11-15):

- Primera línea de precio positiva de un borrador del cliente: `CONTACTADO → COTIZADO`; una etapa más avanzada no cambia.
- Registrar un abono en cualquier evento del cliente, con cualquier método (también el de transferencia o depósito que nace `PENDING_REVIEW`): `GANADO`. Cuenta al registrarse; si el abono se rechaza después, la etapa no se revierte sola.
- Cancelar un evento: `PERDIDO`, salvo que el cliente tenga otro evento no cancelado con al menos un abono que no esté `REJECTED`; en ese caso conserva su etapa.

La carga del importador calcula la etapa por su cuenta y no pasa por estas reglas. No afecta disponibilidad ni dinero.

### 3.4 Saldo (derivado, nunca almacenado como estado editable)

```
contratado  = Σ EventLine.amount
cobrado     = Σ Payment.amount  WHERE status = POSTED
            − Σ Refund.amount   WHERE status = POSTED
exigible    = contratado                      si status ≠ CANCELLED
            = cancellationChargeAmount        si status = CANCELLED   (D-16)
pendiente   = max(exigible − cobrado, 0)
saldoAFavor = max(cobrado − exigible, 0)
```
`cobrado` nunca es negativo: una devolución se asigna a un pago y no puede exceder su disponible; un pago con devoluciones vigentes no se anula (§5.5). `enRevision = Σ Payment.amount WHERE status = PENDING_REVIEW` es informativo y nunca reduce `pendiente`. Indicadores: `sinPagos`, `conAnticipo` (cobrado ≥ anticipo mínimo vigente), `anticipoInsuficiente` (confirmado y cobrado < anticipo mínimo vigente, por anulación, devolución o subida de precio; D-14), `apartadoVencidoConAbono` (`HOLD`, `now ≥ holdExpiresAt`, cobrado > 0; D-14), `apartadoVencidoEnRevision` (`HOLD`, `now ≥ holdExpiresAt`, algún `PENDING_REVIEW`, cobrado 0; D-27), `liquidado` (pendiente = 0 y saldoAFavor = 0), `conSaldoAFavor`. Los indicadores de D-14 y `apartadoVencidoEnRevision` alimentan la lista de pendientes de P/A en Inicio; ninguno cambia el estado. La garantía de daños (D-38) no entra en `cobrado` ni en ningún indicador de saldo. Un `HOLD` con garantía en revisión o en custodia sin resolver no expira; si además tiene el plazo cumplido, sin cobrado ni abono en revisión, es «apartado vencido con garantía». Un `HOLD` con algún abono `PENDING_REVIEW` no expira. Al aceptarlo, el apartado se trata como vigente si el abono se registró antes del vencimiento (D-27).

**Estados que admiten movimientos (P-04, D-15):**

| Movimiento | Estados permitidos | Excepciones |
|---|---|---|
| Registrar pago | `HOLD` (no vencido), `CONFIRMED`, `COMPLETED` | `HOLD` vencido o `EXPIRED`: solo P/A mediante "Extender y abonar" / "Re-apartar y abonar" con motivo (una transacción). `DRAFT`/`QUOTED`: no; la UI ofrece "Apartar y abonar". `CANCELLED`: solo P/A, hasta el cargo por cancelación pendiente (D-16), sin confirmar nada (§3.4.1) |
| Anular pago | Cualquier estado donde exista el pago | Rechazado si el pago tiene devoluciones `POSTED` |
| Registrar devolución | `HOLD`, `CONFIRMED`, `COMPLETED`, `CANCELLED`, `EXPIRED` (si hay dinero) | Máximo = disponible del pago asignado |
| Anular devolución | Igual que devolución | P/A con motivo |

### 3.4.1 Precisiones de V3 (aprobadas 2026-10-22)

Decisiones del alcance de V3 (`docs/superpowers/plans/2026-10-16-v3-pagos-saldo-scope.md`) que este documento no decía.

- **Cancelado admite abonos.** Un evento `CANCELLED` acepta abonos solo de P/A, nunca por encima del cargo por cancelación pendiente (`cancellationChargeAmount − cobrado`), y no cambia el estado.
- **Anticipo fijo topado.** Si la regla de anticipo es `FIXED`, el importe mínimo se topa al contratado. Con contratado 0 ningún abono confirma por anticipo.
- **Fecha efectiva por rol.** V solo registra con fecha de hoy. P/A pueden registrar hoy o un día pasado, y el instante queda a las 12:00 locales del evento. Nadie registra una fecha futura.
- **Liquidación solo avisa.** `settlementDaysBefore` produce un aviso («Liquidar antes del…», «Liquidación vencida…»); no bloquea ni cambia estados.
- **Asientos de comisión siempre.** Los asientos de comisión (§5.6) se escriben en todos los planes. Fuera de Max se apagan las pantallas y se rechazan pagar, ajustar y anular un pago de comisión. `Settings.enabledModules` no autoriza. Las filas ya guardadas siguen.
- **Fecha efectiva de gastos y pagos de comisión (V6b).** Igual que el abono de P/A: hoy o un día pasado, nunca futura, a las 12:00 locales. La zona es la del evento si lo hay; si no, `Company.timeZone`.
- **Comisión por defecto (H-34, V6b).** `User.defaultCommissionBps` nace en 1000 (10 %). El Propietario lo edita en Configuración → Equipo (0–10000). No altera eventos ya asignados (I-07).

### 3.5 Citas `Appointment.status`

`SCHEDULED → DONE | NO_SHOW | CANCELLED`. Reprogramar incrementa `scheduleVersion` y recalcula mensajes cancelables. No ocupa calendario de salón. Marcar `DONE`/`NO_SHOW` solo desde `startsAt` (§8.1.1).

### 3.6 Pago, anulación y devolución (caso de uso `registerPayment`, §6.4)

```mermaid
flowchart LR
    Form["Solicitud con idempotencyKey"] --> Lock["Bloquear fila Event"]
    Lock --> Idem["IdempotencyRecord: nuevo / repetido / distinto"]
    Idem -->|repetido| Replay["Devolver resultado original"]
    Idem -->|distinto| Mismatch["Error IDEMPOTENCY_MISMATCH"]
    Idem -->|efectivo| Posted["Payment POSTED"]
    Idem -->|transferencia o deposito| Pending["PENDING_REVIEW + recibo Pendiente"]
    Posted --> Deposit{"cobrado >= anticipo y HOLD vigente?"}
    Deposit -->|si| Confirm["HOLD -> CONFIRMED"]
    Posted --> Comm["CommissionEntry ACCRUAL"]
    Posted --> Receipt["Recibo Aceptado"]
    Pending -->|aceptar| Posted
    Pending -->|rechazar| Rejected["REJECTED + recibo Rechazado"]
```

El efectivo nace `POSTED` y sigue el diagrama (confirmación, `ACCRUAL`, recibo «Aceptado»). Transferencia y depósito nacen `PENDING_REVIEW` con recibo «Pendiente», sin confirmación ni `ACCRUAL`. Aceptar, bajo el candado del evento y con idempotencia (`payment.accept`), pasa a `POSTED`, confirma si el anticipo se alcanza y escribe el `ACCRUAL` con la base de ese momento. Rechazar (`payment.reject`) pasa a `REJECTED` con motivo, sin efecto contable, y re-emite el recibo «Rechazado». Anulación (`PaymentReversal`) y devolución (`Refund`) siguen el mismo patrón de candado, idempotencia y asiento inverso.

**Garantía de daños (D-38).** Se recibe donde se puede registrar un abono (mismos estados, permisos y fechas), salvo en `CANCELLED`; también dentro de «Apartar y abonar», «Extender y abonar» y «Re-apartar y abonar». El efectivo queda en custodia (`HELD`); transferencia y depósito nacen `PENDING_REVIEW` con comprobante. Junto con un abono, ambos se escriben y se revisan en la misma transacción: si el abono no se puede aceptar, tampoco la garantía. Resolver es una sola operación: retenido entre cero y el total, con motivo (3 a 500 caracteres) si es mayor que cero, método si se devuelve algo, y fecha de hoy o pasada, no anterior a la recepción. Con motivo, P/A anulan la garantía en custodia o la resolución vigente (la garantía vuelve a custodia). Abono y garantía que entraron juntos se anulan por separado. Cancelar, realizar, reprogramar o vencer el evento no la mueve.

### 3.7 Mensajes de cita

Ver §8.1. Estados: `PENDING → SENDING → ACCEPTED → SENT | FAILED_PROVIDER`; terminales locales `FAILED`, `CANCELLED`, `UNCERTAIN`; marca `staleAt` para mensajes ya aceptados cuya cita cambió después.

---

## 4. Matriz de permisos y alcance por salón

### 4.1 Contexto de autorización

`ctx = { actor, venueIds, role }` se construye **solo en servidor** desde la sesión Better Auth + consulta de rol y `UserVenueAssignment`; nunca desde parámetros del cliente. Toda función de `queries.ts` y de servicio recibe `ctx`; los Server Components obtienen `ctx` con `requireCtx()` y pasan por `authorize()` igual que las Server Actions y los Route Handlers (PDF, CSV, health no requiere). "Todos los salones" para A significa todos sus salones asignados. Tras adquirir el bloqueo de fila de un evento, el servicio vuelve a comprobar `inScope(ctx, event.venueId)` con el valor ya bloqueado (un cambio concurrente de salón no amplía el alcance).

### 4.2 Alcance

- P: todos los salones (implícito, incluye futuros). Al guardar a un usuario como propietario se borran sus filas de asignación. El alcance no depende de ellas.
- A y V: `UserVenueAssignment`; sin asignación = sin acceso operativo.
- Clientes: visibles para todo usuario activo. El vendedor los da de alta y no los edita (D-35). Historial del cliente (citas, eventos, pagos) filtrado por `venueIds`; los pagos del vendedor, solo de eventos con detalle completo (D-34). Fuera de alcance no se revela nada, ni conteos (D-20). Catálogos visibles para todo usuario activo.
- Citas sin salón (llamadas): pertenecen al alcance de los salones del vendedor asignado; las ve quien comparta al menos un salón con ese vendedor, y P.
- Eventos y citas (r29, D-34): el detalle completo lo ven P, A en el salón y el vendedor cuyo `sellerId` es el suyo. Otro vendedor del mismo salón ve la tarjeta que ya está en calendario, Inicio y ficha: nombre del cliente y, a la derecha, el del vendedor, más salón, fecha, horario y estado. Esa tarjeta no abre el detalle. No lleva tipo, notas, asistentes, precio, abonos ni documentos. En la cita, fecha, hora, salón si hay, estado y vendedor, sin cliente ni teléfono. En calendario e Inicio, P, A y el vendedor asignado siguen sin ver vencido ni cancelado; el compañero sí los ve, dentro de las fechas que esa pantalla ya consulta. La dirección de un ajeno, si se abre, no tiene pestañas ni acciones. Mutarlo responde «No tienes permiso para esta acción». Un PDF o recibo ajeno responde «Documento no encontrado»; un comprobante ajeno, «Comprobante no encontrado». Fuera del salón no se revela el registro.
- Gastos generales (`venueId = null`) y cualquier operación global de caja: solo P. A ve y registra gastos de sus salones. En la caja, A no ve las filas con salón nulo (gastos generales, pagos de comisión y su anulación), ni dentro de los totales.
- Comisiones: los asientos pertenecen al salón del evento. A ve y ajusta asientos de sus salones y ve lo generado por vendedor en esos salones; el saldo total por vendedor cruza salones, así que A no lo ve y el **pago de comisiones y su anulación son solo P** (P-15).
- Caja: `cash.read` (P y A). El Vendedor no ve Cobros.
- Catálogo compartido (paquetes/servicios) y plantillas: solo P edita; A y V consultan y lo usan al cotizar (D-20).

### 4.3 Matriz acción × estado × rol

Un cambio de rol se rechaza si después no quedaría ningún usuario con rol de propietario y sin archivar. Archivar sigue sin permitir que alguien se archive a sí mismo.

Desde r28 (D-34), cada ✔ del vendedor en eventos, precio, apartado, abono y documentos vale solo si `sellerId` es el suyo. Si el salón es suyo y el asignado es otro, ve la fila de §4.2 y no edita. P y A no cambian.

| Acción | Estados | P | A | V |
|---|---|---|---|---|
| Configurar empresa, apariencia (nombre, logo, color principal, esquema claro/oscuro (cambia fondos, textos y bordes de toda la interfaz)), salones, usuarios (incluido su teléfono, que sirve para los avisos al personal), roles, asignaciones, políticas, % de comisión por defecto, plantillas | — | ✔ | — | — |
| Catálogo de paquetes/servicios: editar | — | ✔ | — | — |
| Clientes: crear | — | ✔ | ✔ | ✔ |
| Clientes: editar datos y etapa | — | ✔ | ✔ | — |
| Clientes: archivar, fusionar duplicados | — | ✔ | ✔ | — |
| Citas propias: crear/editar/cancelar/reprogramar | — | ✔ | ✔ | ✔ |
| Citas de otros vendedores; anular aviso de solapamiento (motivo) | — | ✔ | ✔ | Fila de solo lectura (§4.2); no edita |
| Evento: crear borrador, editar datos no monetarios | `DRAFT`, `QUOTED`, `HOLD` | ✔ | ✔ | ✔ |
| Evento: editar datos no monetarios | `CONFIRMED` | ✔ | ✔ | Solo comentarios y asistentes (la línea `PER_PERSON` no existe en v1) |
| Evento: líneas desde catálogo a precio de catálogo, cantidades y asistentes | `DRAFT`, `QUOTED`, `HOLD` | ✔ | ✔ | ✔ |
| Evento: líneas con importe libre (las líneas guardadas no se editan: se quitan y se vuelven a agregar) | `DRAFT`, `QUOTED`, `HOLD` | ✔ | ✔ | — |
| Evento: descuento | `DRAFT`, `QUOTED`, `HOLD` | ✔ | ✔ | ≤ `sellerMaxDiscountBps` (puntos base; default 0) |
| Evento: agregar paquete o servicio del catálogo, a precio de catálogo, sin motivo | Cobrado > 0, y el evento no está realizado, cancelado ni vencido | ✔ | ✔ | ✔ |
| Evento: quitar líneas o bajar el precio de Starter (motivo); agregar importe libre o descuento, sin motivo (cambio aprobado por el usuario, 2026-11-14) | `CONFIRMED`; cualquier estado con pagos | ✔ | ✔ | — |
| Evento: cambio de líneas | `COMPLETED`, `CANCELLED` | — | — | — |
| Evento: agregar comentario posterior (D-37) | `COMPLETED` | ✔ | ✔ en sus salones | — (el vendedor asignado los ve) |
| Garantía: recibir (D-38; Plus y Max) | `HOLD` vigente, `CONFIRMED`, `COMPLETED` (con «Extender» o «Re-apartar», según su fila) | ✔ | ✔ en sus salones | ✔ sus eventos, fecha de hoy |
| Garantía: aceptar o rechazar (`payment.review`) | en revisión | ✔ | ✔ en sus salones | — |
| Garantía: devolver, retener, anular (`guarantee.manage`; no depende del plan) | según §3.6 | ✔ | ✔ en sus salones | — |
| Apartar / re-apartar | `DRAFT`, `QUOTED`, `EXPIRED` | ✔ | ✔ | ✔ |
| Extender apartado; confirmar sin anticipo (motivo) | `HOLD` | ✔ | ✔ | — |
| Reprogramar (fecha/horario/salón destino en alcance) | `HOLD`, `CONFIRMED` | ✔ | ✔ | — |
| Cambiar vendedor (motivo) | `DRAFT`…`CONFIRMED` | ✔ | ✔ | — |
| Cambiar tasa de comisión del evento | — | — (no existe en v1; D-19) | — | — |
| Cancelar (motivo, `cancellationChargeAmount`) | `DRAFT`…`CONFIRMED` | ✔ | ✔ | — |
| Marcar completado manual | `CONFIRMED` | ✔ | ✔ | — |
| Registrar abono | según §3.4 | ✔ | ✔ | ✔ (no en apartado vencido) |
| Extender/re-apartar y abonar (motivo) | `HOLD` vencido, `EXPIRED` | ✔ | ✔ | — |
| Anular pago; registrar/anular devolución (motivo) | según §3.4 | ✔ | ✔ | — |
| Ver pagos del evento | — | ✔ | ✔ | ✔ |
| Revisar abonos con comprobante (aceptar, rechazar); acción `payment.review` | `PENDING_REVIEW` | ✔ | ✔ en sus salones | — |
| Ver el comprobante | — | ✔ | ✔ | ✔ (quien ve los pagos del evento) |
| Caja: ver movimientos y reporte por día; acción `cash.read` | — | ✔ | ✔, sin filas de salón nulo | — |
| Comisiones: ver propias | — | ✔ (disponible y por liberar) | Solo lo generado en sus salones, sin saldo global | ✔ (su disponible y por liberar) |
| Comisiones: ver y ajustar asientos de sus salones (motivo) | — | ✔ | ✔ | — |
| Comisiones: pagar (disponible por vendedor) | — | ✔ | — | — |
| Comisiones: anular un pago (motivo) | — | ✔ | — | — |
| Gastos de evento y de salón: registrar/anular | — | ✔ | ✔ | — |
| Gastos generales: registrar/anular | — | ✔ | — | — |
| Bloqueo administrativo de fechas | — | ✔ | ✔ | — |
| Emitir contrato (primera versión), estado de cuenta, recibo; descargar | en alcance | ✔ | ✔ | ✔ |
| Emitir nueva versión de contrato (motivo) | `CONFIRMED` | ✔ | ✔ | — |
| Reintentar render de PDF fallido | en alcance | ✔ | ✔ | ✔ |
| Reportes y CSV | sus salones | ✔ | ✔ | Panel propio |
| Mensajes WhatsApp: ver, reintentar, conciliar inciertos | sus salones | ✔ | ✔ | — |
| Configuración → WhatsApp: ver el estado del número y escanear el QR; acción `whatsapp.connect` (solo con avisos de WhatsApp, Max) | — | ✔ | — | — |
| Auditoría | — | ✔ | — | — |
| Generar enlace de recuperación de acceso para otro usuario | — | ✔ | — | — |

### 4.4 Actor de sistema

El worker y la CLI operan con `ctx.actor = { kind: 'system', name: 'worker:<job>' | 'cli:<comando>', operator?: string }`, alcance = todos los salones y una lista cerrada de acciones: `expireHoldIfDue`, `completeEvent`, `sendOutboundMessage`, `pollMessageStatus`, `renderDocument`, `cleanup`, `createOwner`, `resetAccess`, `verifyRestore`, `postRestore`, `system.import` (solo con la instalación sin datos capturados a mano; D-30) y `system.landing` (D-31). Cualquier otra acción lanza `Forbidden`. `AuditLog.actorId` es nulo y `actorLabel` guarda el nombre del sistema (y el operador para CLI, tomado de `OPERATOR` en el entorno del comando).

---

## 5. Modelo conceptual, invariantes y fronteras transaccionales

### 5.1 Entidades

**Compartidas:** `Company` (una sola fila: nombre, datos para contratos, logo, `primaryColor`, `menuScheme: LIGHT | DARK`, `timeZone`, `timeZoneLockedAt`, moneda, canales de contacto; ninguna tabla la referencia), `Settings` (`holdHours`, `depositRule {type: PERCENT|FIXED, value}`, `settlementDaysBefore`, `sellerMaxDiscountBps`, `reminderLateToleranceMin`, `appointmentDefaultDurationMin`, `autoIssueContract`, `enabledModules { commissions, expenses, notifications, documents }` sigue en la fila y ya no autoriza; el plan del `.env` enciende las áreas, D-24), `User` (Better Auth + `role`, `defaultCommissionBps` default 1000, `phone`, `archivedAt`), `Customer` (`phone` puede estar vacío solo si el cliente vino del importador; al editarlo se exige un teléfono válido; D-30), `Landing` (una fila: contenido, versión, `publishedAt`; D-31), `Package` y `Service` (con `isPublic`, falso por omisión; D-20, D-31), `DocumentTemplate`, `MessageTemplate`, `IdempotencyRecord`, `AuditLog`, `WorkerHeartbeat`.

**Con `venueId`:** `Venue` (nombre, capacidad, `occupancyMode: FULL_DAY | SHIFTS | TIME_RANGE`, `shifts[]`, `bufferBeforeMin`, `bufferAfterMin`, `depositRule?`, `archivedAt`), `UserVenueAssignment`, `Appointment` (`venueId?`), `Event`, `Occupancy`, `Expense` (`venueId` nulo = general).

**Del evento:** `Event` (`customerId, venueId, sellerId, commissionRateBps, status, eventDate, startLocal, endLocal, endsNextDay, timeZone, attendees, type, notes, holdExpiresAt?, expiredAt?, cancelledAt?, cancellationChargeAmount?, cancelReason?, completedAt?`), `EventLine` (`kind: BASE | PACKAGE | SERVICE | DISCOUNT` (la línea `PER_PERSON` no existe en v1), descripción, `quantity` entero, `unitAmount`, `amount`, `sourceId?`), `Payment` (`amount, method: CASH|TRANSFER|OTHER, paidAt` = fecha efectiva, `recordedAt`, `reference?, note?, registeredById, status: PENDING_REVIEW|POSTED|REJECTED|REVERSED`), `PaymentReversal` (`paymentId unique, reason, byId, at`), `PaymentReview` (`paymentId unique, decision: ACCEPTED|REJECTED, reason?, byId, at`; histórica), `PaymentProof` (`paymentId? unique, kind: IMAGE|PDF, path, contentHash, bytes, uploadedById, createdAt, attachedAt?`; adjunto = histórico, en espera = operativo eliminable), `Refund` (`paymentId, eventId, amount, method, refundedAt` = fecha efectiva, `recordedAt, reason, byId, status: POSTED|VOIDED`), `RefundVoid` (`refundId unique, reason, byId, at`), `CommissionEntry` (`eventId?` nulo solo si el origen es un pago de comisión o su anulación, `beneficiaryUserId, rateBps, kind: ACCRUAL | REVERSAL | REFUND_ADJ | MANUAL_ADJ | PAYOUT, amount` con signo, `baseAmount` con signo, `sourceType, sourceId, reason?, createdAt`), `CommissionPayment` (`beneficiaryUserId, amount, method, paidAt, recordedAt, note?, byId, status: POSTED|VOIDED`), `CommissionPaymentVoid` (`commissionPaymentId unique, reason, byId, at`), `Expense` (`amount, category` fija: Personal, Proveedores del evento, Mantenimiento, Servicios, Compras e insumos, Renta, Publicidad u Otro, `method, spentAt` = fecha efectiva, `recordedAt, venueId?, eventId?` con el salón del evento si lo hay, `concept` obligatorio, `supplierName?, note?, byId, status: POSTED|VOIDED`; solo en evento `HOLD|CONFIRMED|COMPLETED|CANCELLED|EXPIRED`), `ExpenseVoid` (`expenseId unique, reason, byId, at`), `IssuedDocument`.

`EventComment(eventId, authorId, body, createdAt)`: comentario posterior de un evento realizado (D-37).

`DamageGuarantee(eventId, paymentId?, amount, method, paidAt, recordedAt, status: PENDING_REVIEW | HELD | REJECTED | VOIDED)`, con `DamageGuaranteeReview`, `DamageGuaranteeVoid`, `DamageGuaranteeSettlement(retainedAmount, refundMethod, reason, settledAt, status: POSTED | VOIDED)` y `DamageGuaranteeSettlementVoid` (D-38). Una garantía no rechazada ni anulada por evento, una resolución `POSTED` por garantía y `0 ≤ retenido ≤ importe`, también en la base. Lo devuelto y los estados «Devuelta» y «Retenida» se derivan.

**Ocupación:** `Occupancy(id, venueId, period tstzrange, kind: EVENT | ADMIN_BLOCK, eventId?, reason?, createdById, createdAt)`.

**De la cita:** `Appointment(customerId, venueId?, sellerId, startsAt, durationMin, kind: VISIT|CALL, interestDate?, status, scheduleVersion, overlapOverrideReason?)`, `OutboundMessage` (§8.1).

```mermaid
erDiagram
    Customer ||--o{ Appointment : atiende
    Customer ||--o{ Event : contrata
    Venue ||--o{ Event : en
    Venue ||--o{ Occupancy : ocupa
    Event ||--o| Occupancy : "ocupa (EVENT, maximo una)"
    Event ||--o{ EventLine : desglose
    Event ||--o{ EventComment : comentarios
    Event ||--o{ Payment : cobros
    Payment ||--o| PaymentReversal : anulacion
    Payment ||--o{ Refund : devoluciones
    Refund ||--o| RefundVoid : anulacion
    Event ||--o{ CommissionEntry : comision
    User ||--o{ CommissionEntry : beneficiario
    User ||--o{ CommissionPayment : cobra
    Event ||--o{ Expense : gastos
    Event ||--o{ IssuedDocument : documentos
    Payment ||--o| IssuedDocument : recibo
    DocumentTemplate ||--o{ IssuedDocument : version
    Appointment ||--o{ OutboundMessage : avisos
    User ||--o{ UserVenueAssignment : alcance
    Venue ||--o{ UserVenueAssignment : asigna
    User ||--o{ Event : vendedor
```

### 5.2 Invariantes

- **I-01 Sin doble ocupación.** `occupancies` con `EXCLUDE USING gist (venue_id WITH =, period WITH &&)` (extensión `btree_gist`, migración SQL versionada). Aplica a `INSERT` y `UPDATE`; al actualizar una fila, PostgreSQL la compara con las demás filas vivas, no con su propia versión anterior, por lo que mover una ocupación en sitio no choca consigo misma. Error `23P01` → `ConflictError` legible.
- **I-01b Intervalos válidos.** `CHECK (NOT isempty(period) AND NOT lower_inf(period) AND NOT upper_inf(period) AND lower_inc(period) AND NOT upper_inc(period))`, `venue_id NOT NULL`. Duración mínima 15 min y máxima 7 días validadas en servicio.
- **I-02 Ocupación de evento ⇔ estado.** Existe exactamente una `Occupancy(kind=EVENT, eventId)` si y solo si `Event.status ∈ {HOLD, CONFIRMED, COMPLETED}`; ninguna si `DRAFT, QUOTED, EXPIRED, CANCELLED`. Garantías: índice único parcial `occupancies(event_id) WHERE event_id IS NOT NULL`; `CHECK ((kind = 'EVENT') = (event_id IS NOT NULL))`; creación/borrado en la misma transacción que el cambio de estado (§5.4). Los `ADMIN_BLOCK` no tienen evento y se crean/eliminan por P/A.
- **I-02b Coherencia evento–ocupación.** Índice único `events(id, venue_id)` y clave foránea compuesta `occupancies(event_id, venue_id) REFERENCES events(id, venue_id)`: el salón de la ocupación es siempre el del evento. `period` se deriva de `eventDate/startLocal/endLocal/endsNextDay/timeZone` + buffers del salón (solo en `TIME_RANGE`) **en el momento de escribir** por la única función `scheduling.computePeriod()`; el servicio escribe ambos bajo el mismo bloqueo; prueba de integración verifica la correspondencia (CA-14).
- **I-03 Pagos y hechos monetarios inmutables.** `Payment`, `Refund`, `Expense`, `CommissionPayment` no admiten `UPDATE` de importe, fecha, método ni beneficiario. `Payment` solo transiciona `PENDING_REVIEW → POSTED`, `PENDING_REVIEW → REJECTED` y `POSTED → REVERSED`. `Refund`, `Expense` y `CommissionPayment` solo transicionan `POSTED → VOIDED`. Correcciones = nuevo hecho (`PaymentReversal`, `RefundVoid`, `ExpenseVoid`, `CommissionPaymentVoid`, asiento de ajuste) con su propia fecha. `DamageGuarantee` solo transiciona `PENDING_REVIEW → HELD | REJECTED` y `HELD → VOIDED`; su resolución, `POSTED → VOIDED` (D-38).
- **I-04 Saldo derivado.** Nunca se almacena `pendiente`/`cobrado`; se calculan con `domain/balance.ts`.
- **I-05 Documentos inmutables.** Contenido, snapshot, plantilla/versión y folio de `IssuedDocument` no cambian; solo su estado técnico de render (§8.2).
- **I-06 Precio congelado.** `EventLine.amount` no cambia al editar `Package`/`Service`.
- **I-07 Tasa y beneficiario de origen (D-19).** `Event.commissionRateBps` se copia de `User.defaultCommissionBps` al asignar (o cambiar) vendedor y **no es editable en v1**; cambiar el default del usuario no altera eventos existentes. Cada asiento guarda `beneficiaryUserId`, `rateBps` y `baseAmount` propios; anulaciones y devoluciones generan asientos inversos con el beneficiario, la tasa y la base del asiento origen, nunca del vendedor actual.
- **I-07c Base comisionable limitada al contratado (D-19).** La suma de `baseAmount` de los asientos vigentes de un evento nunca excede el contratado vigente al momento de cada registro; el exceso cobrado no genera comisión (regla en §5.6).
- **I-07b Unicidad de asientos.** `UNIQUE (source_type, source_id, kind, beneficiary_user_id)` en `commission_entries`.
- **I-08 Dinero entero.** Columnas monetarias `BIGINT` (centavos); porcentajes `INTEGER` (bps). En código: `bigint`; en JSON: cadena decimal entera (§5.6).
- **I-09 Auditoría en transacción.** Cambios críticos escriben `AuditLog` dentro de la misma transacción.
- **I-10 Trazabilidad por categoría de registro (P-05).**
  - *Históricos, nunca se borran:* `Event`, `EventLine`, `EventComment`, `Payment`, `PaymentReversal`, `PaymentReview`, `Refund`, `RefundVoid`, `Expense`, `ExpenseVoid`, `CommissionEntry`, `CommissionPayment`, `CommissionPaymentVoid`, `DamageGuarantee` y sus revisiones, anulaciones y resoluciones, `IssuedDocument`, `AuditLog`, `Appointment`, `OutboundMessage` (retención ≥ 12 meses, luego archivable), `IdempotencyRecord` (retención 30 días), `ImportRecord` (D-30). Un `PaymentProof` adjunto es histórico; uno en espera es operativo eliminable. El `AuditLog` de cada publicación de la página pública es histórico; sus fotos son operativas (D-31).
  - *Archivables con `archivedAt`:* `Customer`, `User`, `Venue`, `Package`, `Service`, `DocumentTemplate`, `MessageTemplate`.
  - *Operativos eliminables:* filas `Occupancy` de eventos liberados (`EXPIRED`, `CANCELLED`; el evento conserva sus fechas y `AuditLog` el cambio), `ADMIN_BLOCK` retirados (auditados), trabajos pg-boss (retención propia de pg-boss), `WorkerHeartbeat`, archivos temporales de render, intentos de render.
- **I-11 Idempotencia con comparación.** Toda mutación con efectos monetarios o de emisión usa `IdempotencyRecord` (§5.5).

### 5.3 Tiempo (P-16)

- **Fuente de verdad.** Para disponibilidad y conflicto: `Occupancy.period` (instantes UTC). Para intención del usuario, calendario, documentos y reportes por fecha de evento: `Event.eventDate`, `startLocal`, `endLocal`, `endsNextDay`, `timeZone`. Ambos se escriben juntos; `period` se deriva de los locales con la zona **congelada en el evento** (`Event.timeZone`, copiada de `Company.timeZone` al crear/reprogramar) y los buffers del salón vigentes en ese momento (congelados en `period`).
- **Instantes** (`timestamptz`): `Occupancy.period`, `Payment.paidAt`, `Appointment.startsAt`, `OutboundMessage.scheduledFor`, auditoría.
- **Conversión** exclusivamente en `lib/time` con `@date-fns/tz`. Hora local inexistente por DST → se desplaza al primer instante válido posterior; hora ambigua → primera ocurrencia (offset anterior). `FULL_DAY` = `[inicio del día local, inicio del día local siguiente)` **sin buffers** (el montaje y la limpieza del salón solo se suman en `TIME_RANGE`), por lo que dura 23/24/25 h según corresponda y dos eventos en días seguidos no se solapan. Las ocupaciones `FULL_DAY` guardadas antes de r22 conservan su tramo con buffers hasta que se reprogramen. Cruce de medianoche: `endsNextDay = true`.
- **Cambio de zona horaria (D-23).** Se elige en onboarding; al crear la primera ocupación se fija `Company.timeZoneLockedAt` y el servicio de configuración rechaza cualquier cambio posterior (`TIMEZONE_LOCKED`). El comando asistido `cli change-timezone` (recálculo de `period` de ocupaciones futuras con detección de conflictos, reprogramación de mensajes pendientes, informe y auditoría) queda para v1.1.
- **Cambios de buffers o turnos** del salón afectan solo ocupaciones nuevas o reprogramadas; nunca se reinterpretan las existentes.
- **Citas**: solapamiento por vendedor serializado con `pg_advisory_xact_lock(hashtext('appointment-seller:' || sellerId))` dentro de la transacción de alta/reprogramación antes de la consulta de solapamiento; la anulación por P/A guarda `overlapOverrideReason` y `AuditLog` (CA-15).

### 5.4 Concurrencia y fronteras transaccionales (P-06)

**Política única:** `READ COMMITTED` + **bloqueo pesimista de la fila agregada** + escrituras condicionales. No se usa `SERIALIZABLE`. Las restricciones de base (exclusión, únicos, FK compuesta, checks) son la última línea, no la estrategia.

- **Agregado y orden de bloqueo.** Toda operación que lee saldos o modifica pagos, devoluciones, líneas, vendedor, tasa, estado, ocupación, comisiones o documentos de un evento empieza con `SELECT id, venue_id, status FROM events WHERE id = $1 FOR UPDATE`. Orden global: (1) `users` del beneficiario (solo pago de comisiones), (2) `events` en orden ascendente de id si se tocan varios (no ocurre en v1 salvo fusión de clientes, que no toca eventos), (3) filas hijas por id ascendente. Las citas serializan por vendedor con advisory lock (§5.3). Los bloqueos administrativos solo dependen de la exclusión.
- **Escrituras condicionales.** Cambios de estado se escriben como `UPDATE … WHERE id = $1 AND status = $esperado` y se verifica `count = 1`; si no, `ConflictError('STATE_CHANGED')`.
- **Reintentos.** Los bloqueos esperan, no fallan. Solo `40P01` (deadlock) y `40001` se reintentan hasta 2 veces con la misma clave de idempotencia; `23P01`/`23505` no se reintentan (son conflictos de negocio), salvo el reintento único por apartado vencido de §3.2.
- **Transacción compartida.** El caso de uso abre `db.$transaction(async tx => …, { isolationLevel: 'ReadCommitted', timeout })` y pasa `tx` a todos los servicios de módulo; ningún servicio abre su propia transacción cuando recibe `tx`. Trabajos pg-boss se encolan con `{ db: fromPrisma(tx) }` dentro de la misma transacción.
- **Timeouts.** `idle_in_transaction_session_timeout = 10s` y `statement_timeout = 15s` en la conexión de la app; las llamadas externas (WhatsApp, render de PDF) nunca ocurren dentro de una transacción.

| Operación (caso de uso) | Dentro de la transacción |
|---|---|
| `holdEvent` | Lock evento → `inScope` → estado esperado → `Occupancy` INSERT (choque: si el ocupante es un `HOLD` expirable —vencido y sin pagos—, `expireHoldIfDue` sobre ese evento y reintento único; si tiene pagos, `ConflictError`) → `status=HOLD`, `holdExpiresAt` → opcional pago (`registerPayment` reutilizado) → `AuditLog` |
| `rescheduleEvent` | Lock evento → `inScope` origen y destino → `UPDATE occupancies SET period, venue_id WHERE event_id` → `UPDATE events SET eventDate…, timeZone` → `AuditLog`; la exclusión fallida revierte todo (CA-5) |
| `registerPayment` | Lock evento → idempotencia → estado permitido (§3.4) → `Payment` → saldo → si `HOLD` vigente y cumple anticipo: `status=CONFIRMED` condicional → `CommissionEntry ACCRUAL` → `IssuedDocument RECEIPT (PENDING)` + job `documents.render` vía `fromPrisma(tx)` → si `autoIssueContract` y acaba de confirmarse: `IssuedDocument CONTRACT (PENDING)` → `AuditLog` → respuesta en `IdempotencyRecord` |
| `reversePayment` | Lock evento → idempotencia → rechazar si hay `Refund POSTED` del pago → `PaymentReversal`, `status=REVERSED` condicional → `CommissionEntry REVERSAL` (negativo exacto del `ACCRUAL` origen) → `AuditLog` |
| `registerRefund` / `voidRefund` | Lock evento → idempotencia → disponible del pago ≥ importe → `Refund` / `RefundVoid` → `CommissionEntry REFUND_ADJ` (o su inverso exacto) con beneficiario/tasa del `ACCRUAL` origen → `AuditLog` |
| `confirmWithoutDeposit`, `extendHold`, `cancelEvent`, `changeSeller`, `changeEventLines`, `completeEvent`, `expireHoldIfDue` | Lock evento → escritura condicional de estado → efectos (borrar/crear `Occupancy`, `cancellationChargeAmount`, nueva tasa congelada) → `AuditLog` |
| `payCommission` | Lock `users` del beneficiario → idempotencia → disponible (§5.6, D-36) ≥ importe → `CommissionPayment` + `CommissionEntry PAYOUT` (negativo) → `AuditLog` |
| `addComment` (D-37) | Lock evento → `inScope` → estado `COMPLETED` → `EventComment` → `AuditLog` |
| `receiveGuarantee` (D-38) | Lock evento → alcance → idempotencia → estado → `DamageGuarantee` → comprobante o recibo → `AuditLog`. Junto con un abono va dentro de la transacción del abono |
| `settleGuarantee` / `voidGuarantee` / `voidGuaranteeSettlement` | Lock evento → alcance → idempotencia → estado → hecho nuevo → `AuditLog` |
| `scheduleAppointment` / `rescheduleAppointment` / `cancelAppointment` | Advisory lock por vendedor → solapamiento (o override con motivo) → `Appointment` (`scheduleVersion++`) → cancelar `OutboundMessage PENDING` de versión anterior → crear nuevos → jobs vía `fromPrisma(tx)` → `AuditLog` |
| `issueDocument` (fase 1) | Lock evento → idempotencia → snapshot → plantilla activa (id+versión) → folio (secuencia) → `IssuedDocument(renderStatus=PENDING)` → job `documents.render` vía `fromPrisma(tx)` |

### 5.5 Idempotencia (P-07)

`IdempotencyRecord(scope, key, requestHash, actorId, responseJson, createdAt)` con `UNIQUE(scope, key)`. `scope` = nombre del caso de uso (`payment.register`, `payment.reverse`, `payment.accept`, `payment.reject`, `refund.register`, `refund.void`, `expense.register`, `expense.void`, `commission.adjust`, `commission.pay`, `commission.payment.void`, `document.issue`, `event.hold`, `event.reschedule`, `event.cancel`; V5 añade `appointment.schedule`, `appointment.update`, `appointment.reschedule`, `appointment.cancel`, `appointment.changeSeller`, `appointment.close`, `message.retry`, `message.reconcile`; D-38 añade `guarantee.register`, `guarantee.accept`, `guarantee.reject`, `guarantee.void`, `guarantee.settle`, `guarantee.settlement.void`; el envío conjunto usa la clave del abono y compara el importe de la garantía solo cuando viene). La solicitud de `payment.register` incluye `proofId`. La clave la genera el cliente al abrir el formulario (UUID) y el worker/CLI la deriva determinísticamente (`doc:<issuedDocumentId>`, `hold-expire:<eventId>:<holdExpiresAt>`).

Flujo dentro de la transacción, después del bloqueo de fila: `INSERT … ON CONFLICT (scope, key) DO NOTHING RETURNING id`. Si inserta: ejecutar efectos y guardar `responseJson` antes del commit (todo o nada). Si no inserta: leer el registro; si `requestHash` (SHA-256 del payload normalizado: claves ordenadas, importes como cadena de centavos, fechas ISO) difiere → `IDEMPOTENCY_MISMATCH` (409); si coincide → re-autorizar al actor actual contra el recurso y devolver `responseJson` sin repetir efectos. Como los efectos derivados (comisión, recibo, confirmación) están en la misma transacción que el registro, no pueden repetirse parcialmente. Reforzado por `I-07b` (asientos) y `UNIQUE(payment_id)` en `issued_documents WHERE kind='RECEIPT'`.

### 5.6 Representación monetaria (P-08)

- Dominio y servidor: `type Cents = bigint`; `type Bps = number` entero `0…10000`. BD: `BIGINT` / `INTEGER`. DTO/JSON/Server Actions: cadena decimal entera de centavos (`"1250000"`), nunca `number`. UI: entrada como texto decimal (`"12,500.00"`, `"12500"`, `"12500.5"`) → `parseMoney(text, { maxDecimals: 2 }): Cents` (rechaza más de 2 decimales, signos no permitidos y vacío); salida con `formatMoney(cents)`; conversión a `number` solo en formateo y gráficas, con `assertSafeInteger` (límite `2^53 − 1` centavos; además límite de negocio `|amount| ≤ 10^13` centavos).
- Aritmética: solo enteros `bigint`. `applyBps(amount, bps) = roundHalfUp(amount × bps / 10000)` con `roundHalfUp(n/d)` = `sign(n) × floor((|n| + d/2) / d)`: **half-up simétrico** (`.5` centavo sube en magnitud; `−0.5` → `−1`). Frontera exacta: numerador `|n| × 2 ≥ d` tras la división entera.
- Líneas: `quantity` entero ≥ 1 (unidades o asistentes), `unitAmount` centavos ≥ 0, `amount = quantity × unitAmount` (exacto, sin redondeo). `DISCOUNT`: `amount` negativo; si se captura como porcentaje, `amount = −applyBps(Σ líneas positivas, bps)` calculado una vez al guardar. Total contratado ≥ 0.
- **Comisión por movimiento con base limitada al contratado (D-19).** Todo se evalúa bajo el bloqueo del evento al registrar cada hecho y se guarda en el asiento; nada se recalcula después.
  - `baseConsumida(evento) = Σ baseAmount` de todos los asientos vigentes del evento (los `REVERSAL` y `REFUND_ADJ` llevan `baseAmount` negativo, por lo que liberan base).
  - `ACCRUAL` de un pago: `baseAmount = min(payment.amount, max(contratado − baseConsumida, 0))`; `amount = applyBps(baseAmount, Event.commissionRateBps)`; beneficiario = vendedor actual del evento. Un pago que excede el contratado tiene base parcial o cero y no genera comisión por el exceso.
  - `REVERSAL` (anulación del pago): `amount = −ACCRUAL.amount`, `baseAmount = −ACCRUAL.baseAmount` (copia exacta del asiento origen: mismo beneficiario y tasa).
  - `REFUND_ADJ` (devolución asignada a un pago): `baseLiberada = min(refund.amount, ACCRUAL.baseAmount + Σ baseAmount de REFUND_ADJ previos de ese pago)`; `amount = −applyBps(baseLiberada, ACCRUAL.rateBps)`, `baseAmount = −baseLiberada`, beneficiario del `ACCRUAL` origen. Regla de orden declarada: las devoluciones de un pago liberan primero su base comisionada y al final el exceso sin base; devolver un exceso cuando la base del pago ya está liberada no genera ajuste. `RefundVoid` crea el asiento inverso exacto.
  - Cambios de precio posteriores no tocan asientos: si el contratado baja por debajo de `baseConsumida`, el evento muestra `comisionSobreBase` y P/A pueden registrar `MANUAL_ADJ` con motivo; si sube, los pagos siguientes vuelven a tener base disponible.
  - Cambio de vendedor: los asientos previos conservan su beneficiario; los pagos posteriores acumulan para el nuevo vendedor con la tasa copiada de su default en ese momento.
  - `MANUAL_ADJ` (V6b): sobre un evento, importe con signo distinto de 0, motivo obligatorio, `baseAmount = 0` (no consume base). Beneficiario: el vendedor actual o alguien que ya tiene asientos en ese evento. En un evento `CANCELLED` solo se admite un importe negativo (r34): lo que se sumara nunca se podría pagar (D-36).
  - `PAYOUT`: `amount = −importe pagado`, `baseAmount = 0`, `rateBps = 0`, sin evento. `payCommission` exige `disponible ≥ importe` (se permiten pagos parciales) bajo el bloqueo de `users`. Anular el pago (`CommissionPaymentVoid`, solo P, motivo) escribe el asiento inverso y devuelve lo disponible. Un disponible negativo (anulaciones o cancelaciones posteriores al pago) queda visible y se compensa con asientos futuros o `MANUAL_ADJ`.
  - **Liberación por evento (r31, D-36).** Se calcula al consultar; no se guarda ni toca asientos. Un evento está *liberado* si está `CONFIRMED` o `COMPLETED` y su `eventDate` ya llegó en la zona del evento. *Disponible* = Σ `amount` de los asientos de eventos liberados + los `PAYOUT` y sus anulaciones. *Por liberar* = Σ `amount` de los asientos de eventos no cancelados sin liberar. Los asientos de un evento `CANCELLED` no suman en ninguno. Reprogramar mueve la liberación con la fecha. `payCommission` no bloquea los eventos: una cancelación o reprogramación simultánea puede dejar el disponible negativo, igual que si ocurriera después.
  - Redondeo: por movimiento con `applyBps`. Fraccionar un cobro en varios abonos puede diferir en ≤ 1 centavo por abono respecto a un pago único; es la regla declarada, no un error (CA-9).

---

## 6. Arquitectura, módulos, stack y razones

### 6.1 Forma

Monolito modular Next.js (App Router) en un solo paquete pnpm, sin monorepo, sin backend separado, sin GraphQL/CQRS/bus. Dos procesos del mismo repositorio: `web` (Next.js) y `worker` (pg-boss). La imagen Docker única contiene el código de la aplicación: `web` arranca con `pnpm start` y el worker y el CLI corren con `tsx` desde `src`. Compilar el `standalone` de Next y el bundle del worker (`worker.js` con `tsup`/`esbuild`, porque el standalone solo traza lo que importan las rutas, P-21) queda para V9.

### 6.2 Stack verificado (registro npm y documentación oficial consultados el 2026-10-12)

Versiones exactas previstas para el lockfile inicial; se revalidan al ejecutar V0. "Verificado" = comprobado en `npm view` o documentación oficial en la fecha indicada; lo marcado "pendiente" se confirma en V0 sin inventar valores.

| Paquete | Versión exacta | Licencia | Requisitos verificados | Fuente |
|---|---|---|---|---|
| Node.js | 24.x (línea LTS activa; ≥ 22.12 obligatorio) | — | pg-boss `>=22.12`, Prisma `^20.19 ∥ ^22.12 ∥ >=24`, Next `>=20.9` | engines de cada paquete; estado LTS exacto de 24.x: pendiente confirmar en nodejs.org |
| pnpm | 12.11.2 | MIT | — | npm `latest` |
| typescript | 5.9.3 | Apache-2.0 | `latest` es 7.0.2 (port nativo); compatibilidad de TS 7 con Next/ESLint/Prisma no verificada → se pinnea 5.9.3 | npm |
| next | 16.4.6 | MIT | engines `>=20.9.0`; peer `react ^19`, `@playwright/test ^1.51.1`; parche de seguridad sobre 16.4.2 (GHSA-mfr8-8qww-v76h y otros seis moderados, corregidos en 16.4.5; ninguno nos afectaba, ver `docs/status.md`); desde 16.4.6 las respuestas de los route handlers salen comprimidas con gzip cuando el cliente lo pide (cambio aprobado por el usuario, 2026-11-17) | npm; subida 2026-11-17 |
| react / react-dom | 19.3.0 | MIT | — | npm |
| prisma / @prisma/client / @prisma/adapter-pg | 7.10.0 (los tres) | Apache-2.0 | `prisma@latest` resuelve a `8.0.0-rc.22` → **pinnear 7.10.0**; adapter-pg depende de `pg ^8.16.3` | npm; docs "Coming from Prisma ORM 7" |
| pg | 8.23.1 | MIT | — | npm |
| better-auth / @better-auth/prisma-adapter | 1.7.7 / 1.7.7 | MIT | peer `prisma ^5∥^6∥^7`, `next ^14∥^15∥^16`, `react ^18∥^19`, `vitest ^2…^5` | npm; docs adaptador Prisma |
| pg-boss | 12.37.1 | MIT | engines `>=22.12.0`; exporta `fromPrisma` (requiere Prisma v7+ con adapter-pg), `singletonKey`, `startAfter`, `retryLimit`, `retryBackoff`, `expireInSeconds`, `deadLetter`, schedules con `missed`, workers `transactional` | tarball `dist/index.d.ts`, `types.d.ts`; pgboss.io/api/adapters |
| @react-pdf/renderer | 4.9.0 | MIT | sin navegador | npm |
| react-big-calendar | 1.20.0 | MIT | peer `react ^16.14∥17∥18∥19`; vistas month/week/day/**agenda**; última publicación 2026-06-01 (mantenimiento moderado: riesgo R-07) | npm, README |
| date-fns / @date-fns/tz | 4.4.0 / 1.5.0 | MIT | localizador de react-big-calendar y conversión de zonas | npm |
| zod | 4.6.7 | MIT | — | npm |
| react-hook-form | 7.90.0 | MIT | — | npm |
| tailwindcss | 4.3.3 | MIT | — | npm |
| shadcn (CLI) | 4.21.4 | MIT | Los componentes se **copian** al repo (`src/components/ui`) y se versionan; la CLI es herramienta de desarrollo | npm |
| lucide-react | 1.55.0 | ISC | — | npm |
| vitest | 5.0.4 | MIT | peer aceptado por better-auth | npm |
| playwright / @playwright/test | 1.64.0 | Apache-2.0 | solo pruebas | npm |
| PostgreSQL | 16.x (imagen oficial) + `btree_gist` | PostgreSQL | exclusión de rangos; `transaction_timeout` requiere 17 (no se usa) | docs PostgreSQL |
| ESLint / Prettier | pendiente fijar en V0 (ESLint 9 flat config) | MIT | — | — |

Afirmaciones retiradas respecto a r1: tamaño de imágenes con Chromium; parche de seguridad de Next "del 14-oct" (no publicado a la fecha del spec; V0 revisa avisos de seguridad vigentes al instalar); fechas de GA de Prisma 8.

Descartes y razones: Prisma 8 RC (API y tipos cambian entre RCs; sin adaptador oficial de Better Auth; sin `isolationLevel`); Auth.js (sin ventaja para email/contraseña); Redis/BullMQ (pg-boss cubre colas, cron y encolado transaccional); Playwright/Chromium para PDF (dependencia de navegador en la imagen; layout fijo basta en v1); FullCalendar Premium (licencia comercial para vistas por recurso no necesarias).

### 6.3 Módulos y capa de casos de uso (P-09)

```
src/
  lib/            money, time, db, authz, result, config, errors, theme
  modules/<m>/    domain/ (puro)  service.ts  queries.ts  schemas.ts  components/
  usecases/       registerPayment.ts, holdEvent.ts, rescheduleEvent.ts, cancelEvent.ts,
                  reversePayment.ts, registerRefund.ts, payCommission.ts, issueDocument.ts,
                  scheduleAppointment.ts, expireHoldIfDue.ts, completeEvent.ts, ...
  app/            rutas, layouts, actions.ts por ruta (delgadas)  → llaman usecases o queries
  jobs/           definición de colas, worker.ts, handlers → llaman usecases
  cli/            comandos de operación → llaman usecases
prisma/           schema.prisma, migrations/ (SQL versionado)
```

Módulos: `settings` · `appearance` (tokens y marca; puede vivir bajo `settings` si no hay frontera de tablas) · `auth-access` · `venues` · `customers` · `appointments` · `scheduling` · `events` · `payments` · `commissions` · `expenses-cash` · `documents` · `notifications` · `reports` · `audit`.

**Reglas de dependencia (mutaciones):**
- `modules/*` importan solo `lib/*` y su propio módulo. **Ningún módulo importa el `service.ts` de otro.** Pueden importar `domain/` puro de otro módulo cuando una regla es compartida (p. ej. `commissions/domain` usa tipos de `payments/domain`); la dirección permitida es `commissions → payments → events → scheduling`, `documents → events/payments/customers`, `notifications → appointments`; no se permiten ciclos (se verifica en revisión; v1 no tiene regla de lint para ello, que queda como mejora futura).
- `usecases/*` coordinan varios servicios de módulo dentro de **una** transacción que ellos abren y pasan como `tx`. Son el único lugar donde pagos generan comisiones, confirmaciones solicitan documentos y citas generan avisos.
- Un servicio de módulo escribe solo en sus tablas. Excepciones: `audit.service` (lo invocan todos con `tx`) y `event_lines`, que no tiene servicio dueño: la escriben los casos de uso de cotización y captura. Los casos de uso también cambian el estado de `events` y `company.timeZoneLockedAt` con escritura condicional dentro de la misma transacción.

**Reglas de dependencia (lecturas):** `reports/queries.ts` y `exports` pueden leer **cualquier tabla** mediante SQL de solo lectura (`$queryRaw` tipado o vistas), con dos obligaciones: aplicar `scopeFilter(ctx)` y calcular saldos/comisiones con los helpers de `domain/` de cada módulo (nunca fórmulas propias). Esta excepción de lectura está declarada; la prohibición "no tocar tablas ajenas" aplica a escrituras.

### 6.4 Vía única por tipo de operación

- Lecturas: Server Components → `requireCtx()` → `queries.ts` (con `ctx`); nunca Prisma desde UI.
- Mutaciones: Server Action = `requireCtx()` → caso de uso (o, si la mutación toca un solo módulo, el `service.ts` de ese módulo, que abre su propia transacción); la validación con Zod ocurre dentro del caso de uso o del servicio, que aplica `authorize`, bloqueo, idempotencia, transacción y auditoría. Resultado tipado `{ ok, data } | { ok: false, error: { code, message, field? } }`.
- Route Handlers solo para Better Auth, descargas (PDF/CSV con `authorize`), `/api/health`.
- Worker y CLI: llaman a los mismos casos de uso con actor de sistema. La CLI de importación escribe estados finales por las funciones `import…` de los módulos, no por los casos de uso de captura (D-30).
- Excepción D-31: la página pública y `GET /api/disponibilidad` leen sin `ctx` solo el contenido publicado, los salones que este lista, el estado ocupado, parcial o disponible de un día y, con el área de catálogo encendida, `id`, nombre y precio de los paquetes y servicios marcados como públicos y no archivados (r25).
- `domain/` se prueba sin BD.

### 6.5 Intercambio single tenant

Menos complejidad: ninguna consulta filtra por empresa, ningún almacenamiento se particiona, ninguna autorización cruza tenants. A cambio, actualizar, respaldar, monitorear y restaurar se repite por instalación con scripts versionados en el repo (§10). No existe panel central; el inventario de instalaciones es un archivo `installations.yml` en el host.

---

## 7. Pantallas, navegación y flujos móviles

### 7.1 Sistema visual y apariencia (D-25) — entrega V0.5, antes de pantallas de negocio

**Tokens.** Colores semánticos (`background`, `foreground`, `primary` + variantes, `muted`, `border`, `success`, `warning`, `danger`, `info`), tipografía (base 16 px) y espaciado viven en un solo mapa (`src/lib/theme` + variables CSS). Los componentes no escriben hex de marca ni clases de color de producto. Fondos, textos y colores de estado los controla el sistema.

**Color principal.** A partir del hex persistido se derivan variantes (texto sobre primario, primario suave, borde) con reglas de contraste WCAG 2.2 AA (4.5:1 texto normal, 3:1 texto grande / componentes). Un color que no permita un par legible contra fondo y contra su texto se **rechaza** o se **ajusta** (el algoritmo elige la variante de texto negra o blanca que cumpla; si ninguna cumple contra el fondo de página, se rechaza). Las pruebas unitarias fijan los umbrales (CA-26).

**Marca por instalación (solo P).** Nombre, logo, color principal, esquema claro/oscuro (cambia fondos, textos y bordes de toda la interfaz). Vista previa aplica tokens en sesión sin persistir; restablecer vuelve a los tokens de producto. Persistido en `Company`. El layout de servidor inyecta las variables en `<html>` para que la primera pintura ya use la marca (sin flash).

**Propuestas.** Antes de V1 se renderizan Inicio, Calendario y Detalle del evento con pestaña Pagos, en 390×844 y ≥1280, con datos realistas (fixtures; no lorem). El usuario aprueba o pide cambios. Sin esa aprobación no se implementan esas pantallas de negocio.

**DoD de pantalla (todas las de negocio, V1+):** además de CA y pruebas del riesgo, revisión renderizada en móvil y escritorio de carga, error, vacío y contenido extenso (desbordes, tablas, nombres largos). El coordinador anota el resultado en `docs/status.md` (verificado ≠ implementado).

### 7.2 Navegación y pantallas de producto

**Navegación:** barra inferior (móvil) / lateral (escritorio) con Inicio · Calendario · Clientes · Cobros · Más (Citas, Reportes, Mensajes, Configuración). El Vendedor no ve Cobros ni Más: en el teléfono su barra es Inicio · Calendario · Clientes y, si el plan las incluye, Citas y Comisiones. Perfil está en el menú de la cuenta, no en Más. Las áreas fuera del plan (D-24) no se muestran. `Settings.enabledModules` no autoriza esa navegación. Selector de salón en cabecera solo si el usuario tiene más de uno; "Todos los salones" = todos los salones del usuario. El esquema claro/oscuro aplica al menú (D-25).

**Onboarding (P, primer inicio, pantalla completa en `/empezar`, barra de progreso, cada paso se guarda al continuar y se retoma; r11):** obligatorio antes de usar la app: 1 Empresa (nombre, zona horaria, color, esquema y logo; apariencia ya persistible desde V0.5) → 2 Primer salón → 3 Políticas (en Starter solo horas de apartado). En Plus y Max siguen 4 Paquetes y servicios y 5 Equipo, con «Hacerlo después». El último paso, Listo, muestra los hitos reales (primer cliente, apartado y abono), que se marcan solos. Inicio muestra al Propietario la franja «Primeros pasos» hasta completar todo; ningún pendiente se descarta. Sin tour ni datos de ejemplo: la demostración se hace en la instalación demo separada (D-22, §10). Diseño: `docs/superpowers/specs/2026-10-29-v8-onboarding-design.md`.

**Página pública (D-31):** con contenido publicado, `/` muestra sin sesión la página del salón, con un enlace «Acceso del equipo» a `/login` (o «Ir a mi panel» si el navegador tiene la cookie de sesión). Sin contenido publicado, `/` lleva al login como antes.

**Pantallas:**

- **Inicio:** tarjetas con etiqueta textual y número (eventos del mes, próximas 5 citas, próximos 5 eventos; P/A desde V6b (r27): «Cobrado de eventos del mes» y, en Max, «Resultado del mes», ambos por fecha de evento). Pendiente a 7/30 días (V7, r8): tarjeta de P/A con «A 7 días» y «A 30 días», visible también en cero, contada desde hoy; «Ver» abre Reportes. «Ventas por vendedor» no es tarjeta de Inicio. Pendientes de P/A: abonos por revisar y apartado vencido con abono en revisión (V6a), eventos con comisión sobre la base y mensajes inciertos (V6b), y en V7 una fila por apartado vencido con abono cobrado, una por confirmado con anticipo insuficiente (D-14) y una por PDF `FAILED` (abre el evento en Documentos). Sin gráficas en v1.
- **Calendario:** mes por defecto con puntos de color y leyenda (Interés —Borrador y Cotizado—, Apartado, Confirmado, Realizado, Bloqueo) y descripción accesible de texto; vista agenda 60 días; filtro por salón; el parámetro `?mes=` cambia de mes (botones de mes y filtro por estado quedan como mejora futura); tocar día → "Nueva reserva" si está libre; con un solo evento o cita, abre su detalle; con más de un elemento o solo un bloqueo, hoja con eventos + "Nueva reserva"; tocar evento → detalle.
- **Captura rápida:** hoja de 3 campos (nombre, teléfono, fecha de interés; + salón si hay varios). Crea/enlaza `Customer` y `Event DRAFT`. Dos botones de guardado: «Guardar y continuar» abre el detalle del evento al terminar; «Guardar borrador» abre una ventana flotante al centro con el mensaje «Guardado como borrador» y «La fecha no está apartada.», la acción «Completar» (abre el detalle del evento) y una cruz que cierra la ventana y la hoja y vuelve al calendario. Enter y «Usar este cliente» guardan como «Guardar borrador». «Nueva reserva» en la ficha del cliente usa los mismos dos botones y la misma ventana; su cruz deja el formulario vacío. Apartar y apartar y abonar se hacen desde el detalle del evento. Se rechaza si el salón elegido ya tiene en esa fecha un evento vivo (`DRAFT`, `QUOTED`, `HOLD`, `CONFIRMED` o `COMPLETED`) o un bloqueo administrativo, también en salones `TIME_RANGE` y `SHIFTS` aunque el horario no choque; en `FULL_DAY` cuenta además cualquier ocupación de evento que toque la fecha local (día anterior o siguiente, solo posible con ocupaciones guardadas antes de r22). Otro salón no choca, una cita no bloquea y un evento vencido o cancelado tampoco; un apartado vencido que el worker aún no libera sigue contando. Mensaje: «<Salón> ya está ocupado el <fecha>. Elige otra fecha.»; no se crea cliente ni evento ni aviso al grupo, y la hoja conserva lo escrito. La revisión va antes del aviso de teléfono repetido. Es un aviso, no una garantía: entre la consulta y el guardado otra persona puede apartar la fecha, y el apartado sigue protegido por I-01. I-02 no cambia: el borrador sigue sin ocupar. Cambiar la fecha de interés de un borrador o una cotización en la pestaña Datos del detalle hace la misma revisión sobre el salón del evento, con el mismo aviso: solo cuando la fecha cambia de verdad y después de la de día pasado; el propio evento no cuenta contra sí mismo. Un borrador que ya comparte fecha con otro sigue guardando asistentes y notas. Reprogramar un apartado o confirmado conserva su propia revisión (I-01).
- **Detalle de evento:** cabecera fija con fecha (con día de la semana), salón, estado (texto+color), contratado/cobrado/pendiente/saldo a favor; pestañas Datos · Precio · Pagos · Documentos · Historial; acciones por permiso y estado (§4.3). En un evento realizado, Datos muestra «Comentarios posteriores» (D-37).
- **Registrar abono:** importe con teclado numérico (texto decimal), método, fecha efectiva (default hoy), referencia; saldo resultante antes de confirmar; botón bloqueado hasta respuesta; éxito solo tras confirmación del servidor. Transferencia y «Depósito u otro» piden comprobante (JPEG, PNG, WebP o PDF, decidido por el contenido; hasta 10 MB de entrada y 5 MB si es PDF; la imagen se recodifica sin metadatos; HEIC queda fuera). La subida es un paso aparte: si no termina, no se guarda nada. El recibo muestra Pendiente, Aceptado o Rechazado, y aceptar o rechazar lo emite de nuevo. Ese estado no se confunde con el estado técnico del PDF (`PENDING` / `READY` / `FAILED` / `MISSING`). El recibo aparece "Generando…" hasta `READY`.
- **Clientes:** búsqueda nombre/teléfono; ficha con Datos · Citas · Eventos · Pagos (en alcance); aviso de duplicados al crear.
- **Citas:** lista día/semana del vendedor; alta con cliente, salón opcional, tipo, fecha/hora, duración, fecha de interés; aviso de solapamiento.
- **Cobros (P/A; el Vendedor no entra):** tres pestañas. «Movimientos» muestra el mes de los eventos (r27): resumen con «Resultado del mes» (Max) o «Cobrado de eventos del mes» (Plus); los 5 movimientos más recientes del mes, del más nuevo al más viejo, y el resto agrupado por día con «Ver todos»; y un bloque plegado «Dinero de otros meses (liquidez)» que no suma. Lleva signo escrito y filtro por tipo y por método; anular o devolver un abono usa los mismos formularios de la pestaña Pagos, y un gasto se anula con motivo. «Por día» sigue siendo la caja por fecha efectiva y separa efectivo, transferencia y depósito. «Por revisar» es la cola de abonos Pendientes, del más antiguo al más nuevo: comprobante grande, datos del abono, y Aceptar, Rechazar o Saltar. Saltar no cambia el estado ni deja rastro. Rechazar no tiene efecto contable y deja el motivo. El gasto de un evento se registra en su detalle, no desde Cobros; desde Cobros se registran gastos de salón o generales (estos, solo P).
- **Comisiones (V6b, en «Más», si el plan incluye comisiones — Max, D-24):** el Propietario ve disponible y por liberar (r31), asientos, pagos y paga lo disponible; el Administrador ve lo generado en sus salones, sin saldo global; el Vendedor ve «Mis comisiones». El ajuste manual se hace desde el evento, con motivo.
- **Reportes (P/A, V7):** siete bloques del mes elegido (anterior y siguiente). Cada uno lleva su definición de una línea y «Exportar CSV». El flujo incluye además «Exportar movimientos». El pendiente a 7 y 30 días ignora el mes y cuenta desde hoy. Fórmulas en §8.5. El Vendedor no entra.
- **Mensajes (P/A):** pendientes/aceptados/enviados/fallidos/inciertos; reintentar; conciliar incierto ("confirmar enviado" / "reenviar como nuevo"); ver error.
- **Configuración (P):** secciones del onboarding (sin pantalla en V6.5), Empresa, Apariencia (preview/reset, D-25), Políticas (horas de apartado, anticipo, días de liquidación, descuento máximo del vendedor), Salones (alta y edición, con turnos; «Por turnos» se guarda y todavía no se aparta desde la app), Catálogo (paquetes y servicios: nombre y precio), Equipo (alta, rol, salones, archivar, comisión y teléfono), plantillas de documentos (editor de texto con variables y vista previa PDF; sin pantalla en V6.5), plantillas de WhatsApp si el plan incluye avisos (Max, D-24), auditoría (sin pantalla en V6.5). El enlace de recuperación no está en la pantalla. El contrato automático sigue en Empresa.
- **Perfil (cualquier usuario con sesión):** nombre, correo y teléfono propios, y restablecer la contraseña (cierra las sesiones, como el enlace de recuperación). Sin rol ni salones. Vive en el menú de la cuenta (icono de persona), fuera de Configuración y de Más.

**Garantía de daños (D-38).** En Pagos, la casilla «Incluye garantía de daños» con su importe y «Total que entrega», y un bloque con estado y acciones. En «Por revisar», el envío conjunto es un solo elemento con su desglose. En Inicio, para P/A: «Garantías por devolver» (en custodia con la fecha del evento pasada, o el evento cancelado o vencido) y «Apartado vencido con garantía», que abren Pagos.

**Reglas transversales:** confirmación con resumen en acciones irreversibles; errores en lenguaje llano; estados vacíos con acción; skeletons; foco/teclado/etiquetas accesibles; táctil ≥ 44 px; tipografía base 16 px; etiquetas textuales además de color; nunca éxito antes de confirmar. Colores solo vía tokens (D-25). DoD de pantalla: §7.1.

---

## 8. Contratos conceptuales: integraciones, documentos y trabajos

### 8.1 WhatsApp (P-12, P-13, P-14)

```ts
interface WhatsAppProvider {
  send(input: { to: string; body: string; idempotencyKey: string; timeoutMs: number }):
    Promise<
      | { kind: 'accepted'; providerMessageId: string }            // 202 queued
      | { kind: 'rejected'; code: 'INVALID_RECIPIENT' | 'AUTH' | 'VALIDATION'; detail: string } // 4xx definitivo
      | { kind: 'throttled'; retryAfterSec?: number }              // 429
      | { kind: 'transient'; detail: string }                      // 5xx / red
      | { kind: 'uncertain'; detail: string }                      // timeout sin respuesta
    >;
  getStatus(providerMessageId: string): Promise<'queued' | 'sent' | 'failed' | 'unknown'>;
  readonly idempotent: boolean;                                    // el proveedor deduplica por clave (Lebytek: true; Green API: false)
  connection(): Promise<ConnectionState>;                          // estado del número y, si falta vincular, su QR
}

type ConnectionState =
  | { state: 'connected' }
  | { state: 'waiting_qr'; qr: { image: string; expiresAt: string | null } | null }
  | { state: 'starting' }
  | { state: 'error'; detail: string }
  | { state: 'unconfigured' };
```

**Contrato Lebytek verificado** (`WhatsApiLebytek/docs/integration/waapi-api-contract.md` y `app/Http/Middleware/ApiIdempotencyKey.php`, leídos el 2026-10-12): `POST {LEBYTEK_API_URL}/messages` con `Authorization: Bearer {token por tenant}`, `Idempotency-Key` (UUID, obligatorio), body `{ recipient: E.164 sin "+", body, instancePublicId }` → `202 { publicId, status: 'queued' }`; `GET /messages/{publicId}` → `queued | sent | failed`; `429` por ritmo (60 req/min) o cuota mensual; `422` validación; `401/403` token. **Idempotencia del proveedor:** respuesta cacheada por `sha256(usuarioToken:clave)` durante **24 h**, solo si la respuesta original fue 2xx/4xx; no compara payload; un replay devuelve el mismo `202` con el mismo `publicId`. No existe webhook hacia clientes ni `Retry-After` documentado. Cita Ágil no provisiona instancias.

Consecuencias: (a) reintento con la **misma** clave dentro de 24 h es seguro y recupera el `publicId` si el primer intento llegó; (b) pasadas 24 h sin resolución el mensaje queda `UNCERTAIN` para conciliación manual, nunca se reenvía automáticamente; (c) un `uncertain` sin `providerMessageId` no se puede consultar: solo se reintenta con la misma clave.

`FakeProvider`: persiste en tabla local, responde `accepted` y `getStatus = 'sent'`; configurable para simular cada tipo de resultado en pruebas; panel de inspección en desarrollo. `idempotent: true` y `connection()` siempre `connected`. Variables: `WHATSAPP_PROVIDER=fake|lebytek|greenapi`, `LEBYTEK_API_URL`, `LEBYTEK_API_TOKEN`, `LEBYTEK_INSTANCE_ID`, `GREENAPI_API_URL`, `GREENAPI_ID_INSTANCE`, `GREENAPI_API_TOKEN` (las tres de Green API, solo con `greenapi`), `WHATSAPP_HTTP_TIMEOUT_MS` (30 000). Solo servidor.

**Green API y conexión del número (cambio aprobado por el usuario, 2026-11-15; diseño `docs/superpowers/specs/2026-11-16-whatsapp-conexion-design.md`).** Cada instalación usa un solo proveedor, `lebytek` o `greenapi`, y manda desde su propio número.

- **Green API** es el segundo proveedor real, con su adaptador junto al de Lebytek y el mismo número de destino (`52` + 10 dígitos más `@c.us`). Sus resultados se clasifican con la misma interfaz: `401/403` → `rejected AUTH`, cualquier otro código menor que 500 distinto de `200` (otros 4xx, salvo `429` y `466`) → `rejected VALIDATION`, `429` y `466` → `throttled`, `5xx` o red → `transient`, tiempo agotado → `uncertain`. Cita Ágil sigue sin provisionar instancias: las da de alta el operador en el panel del proveedor.
- **`idempotent: false` en Green API.** Green API no tiene clave de idempotencia, así que repetir un envío incierto puede duplicarlo. Regla: un `uncertain` de un proveedor con `idempotent: false` **no se reintenta solo ni con «Reintentar»**; el mensaje queda `UNCERTAIN` y solo se resuelve con la conciliación manual («confirmar enviado» o «reenviar como nuevo», ambos auditados). Lo mismo vale para cualquier intento cuyo resultado se desconoce: con un proveedor `idempotent: false`, un mensaje con marca `UNCERTAIN` (aunque la haya dejado otro proveedor antes de cambiar de proveedor) o en `SENDING` con un intento ya hecho sin resultado guardado (el worker murió a media llamada) nunca se reenvía solo; queda `UNCERTAIN` para conciliar. `throttled` y `transient` sí se reintentan. Riesgo aceptado: un `transient` (error de red o `5xx`) después de que el proveedor ya aceptó el mensaje puede duplicarlo con un proveedor `idempotent: false`. Con `idempotent: true` (Lebytek, simulado) rige lo de arriba (consecuencias a y c, reintento con la misma clave).
- **`connection()` y el QR.** La pantalla Configuración → WhatsApp (`/configuracion/whatsapp`, solo Max, D-24) muestra el estado y, mientras falta vincular el teléfono, el QR del proveedor. La acción `whatsapp.connect` es solo del Propietario y se revisa con `authorize` en la página. La llamada vive en servidor, fuera de transacciones y con `WHATSAPP_HTTP_TIMEOUT_MS`; al navegador solo llega la imagen del QR (nunca el token ni la URL del proveedor), la página no se guarda en caché y el QR no se guarda en la base. La pantalla no crea, borra ni desvincula instancias.

**Plantillas (`MessageTemplate`):** `appointment.created`, `appointment.h1`, `appointment.m30`, `appointment.start`, `appointment.rescheduled` (D-21); `recipients: STAFF | CUSTOMER | BOTH`; `enabled`. Default: las cinco habilitadas, **STAFF**. Variables cerradas: `cliente.nombre`, `cliente.telefono`, `cita.fecha`, `cita.hora`, `cita.tipo`, `salon.nombre`, `vendedor.nombre`, `evento.fechaInteres`.

**`OutboundMessage`:** `id, appointmentId, templateKey, recipientRole: STAFF|CUSTOMER, scheduleVersion, scheduledFor, dedupeKey = appointmentId:templateKey:recipientRole:scheduleVersion (unique), status, providerIdempotencyKey (UUID fijo por mensaje), providerMessageId?, recipientPhone? (resuelto al enviar), renderedBody? (al enviar), attempts, lastErrorKind?, lastErrorDetail?, cancelReason?, claimedAt?, acceptedAt?, sentAt?, staleAt?, staleReason?`.

**Estados y responsabilidades.** pg-boss garantiza *cuándo* y *cuántas veces* se intenta; `OutboundMessage` es la verdad del *resultado*:

| Estado | Significado | Quién lo fija |
|---|---|---|
| `PENDING` | Programado localmente, cancelable | caso de uso |
| `SENDING` | Reclamado por el worker (`UPDATE … SET status='SENDING', claimedAt WHERE id AND status IN ('PENDING','SENDING') AND scheduleVersion = $v`) | worker |
| `ACCEPTED` | Proveedor respondió 202 con `providerMessageId` | worker |
| `SENT` / `FAILED_PROVIDER` | `getStatus` devolvió `sent` / `failed` | job `reminders.status` |
| `FAILED` | Error definitivo local o del proveedor (`rejected`, teléfono inválido, plantilla deshabilitada al enviar) | worker |
| `CANCELLED` | Cancelado antes de reclamarse: `TOO_LATE`, `LATE`, `RESCHEDULED`, `APPOINTMENT_CANCELLED`, `TEMPLATE_DISABLED`, `DUPLICATE_PHONE`, `PLAN`, `RESTORED` (`post-restore`) | caso de uso / worker / CLI |
| `UNCERTAIN` | Sin respuesta concluyente tras agotar intentos o ventana de 24 h | worker / cron de conciliación |

Comprobaciones **antes de enviar** (en el handler, fuera de transacción larga): la cita sigue `SCHEDULED`, `scheduleVersion` coincide, plantilla habilitada, destinatario resuelto **en ese momento** (vendedor actual → `User.phone`; cliente actual → `Customer.phone`), `now − scheduledFor ≤ reminderLateToleranceMin`. Cuerpo renderizado con los datos actuales. Si `STAFF` y `CUSTOMER` resuelven al mismo teléfono para el mismo `(appointment, templateKey, version)`, se envía solo el de `STAFF` y el otro queda `CANCELLED(DUPLICATE_PHONE)`.

Reprogramar/cancelar la cita: cancela solo los `PENDING` de la versión anterior; los que estén `SENDING`, `ACCEPTED` o `SENT` **no se retiran** (no hay API para ello) y se marcan `staleAt/staleReason` para la pantalla de Mensajes. Un mensaje `SENDING` cuya cita cambió durante la llamada externa termina como `ACCEPTED` + `stale`. Los nuevos avisos (`h1`, `m30`, `start`) se crean para la nueva versión; `appointment.created` no se repite; se envía `appointment.rescheduled` de inmediato si está habilitada (D-21).

Reintentos y clasificación: `rejected` → `FAILED`, sin reintento; `throttled` → reintento con backoff (respeta `retryAfterSec` si llega); `transient` → reintento con backoff; `uncertain` → reintento con la **misma** `providerIdempotencyKey` mientras `now − primerIntento < 24 h`, solo si el proveedor es `idempotent`; con uno que no lo es, el mensaje queda `UNCERTAIN` de inmediato y no se reintenta (regla de Green API arriba). Cola `reminders.send` con `retryLimit: 4` ⇒ **5 intentos totales**; `attempts` del mensaje cuenta intentos reales. Al agotar: `FAILED` si el último resultado fue `rejected`/`transient`, `UNCERTAIN` si fue `uncertain`; el trabajo pasa a `reminders.dlq` para inspección. Reintento manual (P/A): si `FAILED`, nueva clave; si `UNCERTAIN`, misma clave dentro de 24 h (solo con un proveedor `idempotent`), o conciliación ("marcar enviado" con evidencia / "reenviar como nuevo" con nueva clave, ambos auditados).

### 8.1.1 Precisiones de V5 (aprobadas 2026-10-22)

Cierran puntos que §8.1 dejaba abiertos o contradictorios; el alcance y las razones están en `docs/superpowers/plans/2026-10-20-v5-citas-whatsapp-scope.md`.

- **Las citas y los avisos siguen el plan (D-24).** Plus y Max incluyen citas; solo Max incluye avisos de WhatsApp. En Plus la pantalla Citas sigue y no nacen mensajes: Mensajes y Plantillas de WhatsApp no se muestran y sus acciones se rechazan. Los crons `reminders.*` siguen programados y no hacen nada si el plan no es Max. Un `reminders.send` que despierta sin esa área deja el mensaje en `CANCELLED` con motivo `PLAN`. `Settings.enabledModules` no autoriza. Lo ya guardado sigue.
- **Plantilla deshabilitada al enviar → `CANCELLED(TEMPLATE_DISABLED)`**, no `FAILED`: es decisión del propietario, no un error.
- **`CANCELLED(APPOINTMENT_CLOSED)`.** Marcar la cita `DONE` o `NO_SHOW` cancela sus `PENDING` con ese motivo y marca los ya enviados o aceptados con `staleAt/staleReason = APPOINTMENT_CLOSED`.
- **Reintento manual.** Un reintento de P/A no aplica `reminderLateToleranceMin`: lo decide una persona viendo el mensaje.
- **Plantillas en sitio.** `MessageTemplate` se actualiza en su fila con auditoría (`before`/`after`); cada `OutboundMessage` guarda el `renderedBody` exacto enviado. Son cinco plantillas fijas por `key`; no se archivan. Los marcadores mal formados (`{{cliente nombre}}`, `{{cita.hora}`) se rechazan al guardar.
- **Proveedor simulado sin panel.** `FakeWhatsAppMessage` guarda lo que «envía»; no hay panel de inspección aparte.
- **Permisos.** `appointment.write` (P/A/V): agendar y gestionar citas propias o de su alcance. `appointment.manage` (P/A): agendar para otro vendedor, encimar con motivo y cambiar vendedor. `message.manage` (P/A): reintentar y conciliar. `template.manage` (solo P).
- **Teléfono.** Se guarda a 10 dígitos y se envía como `52` + número. El Propietario captura y edita el teléfono de cada usuario en Configuración → Equipo; sin él los avisos al personal salen `FAILED(INVALID_PHONE)`.
- **Variables con texto de respaldo.** Las variables cerradas de las plantillas siempre producen texto (sin salón: `sin salón`; sin fecha de interés: `sin fecha`; `cita.tipo`: `Visita` o `Llamada`). El marcador es `{{grupo.campo}}` y una variable desconocida se rechaza al guardar la plantilla.
- **Scopes de idempotencia nuevos (§5.5).** `appointment.schedule`, `appointment.update`, `appointment.reschedule`, `appointment.cancel`, `appointment.changeSeller`, `appointment.close`, `message.retry` y `message.reconcile`.
- **Lebytek y los 4xx.** El proveedor guarda en caché 24 h cada respuesta 4xx por `Idempotency-Key`, pero el `429` de `throttle:api` ocurre **antes** de esa caché. Regla: tras `throttled` se rota `providerIdempotencyKey` solo si la clave vigente nunca tuvo un intento `uncertain`; con un `uncertain` previo no se rota (podría duplicarse el mensaje) y, agotados los intentos, el mensaje termina `UNCERTAIN`, no `FAILED`. Esa marca persiste en `lastErrorKind = 'UNCERTAIN'` hasta que el proveedor acepta. Las escrituras del resultado se condicionan a `status = 'SENDING'`.
- **Ventana de 24 h.** Pasadas 24 h del primer intento, un mensaje con marca incierta no se reenvía con la misma clave ni solo ni por reintento manual: queda `UNCERTAIN` para conciliar («confirmar enviado» con nota, o «reenviar como nuevo»).

### 8.2 Documentos en dos fases (P-10, P-11)

- `DocumentTemplate(kind: CONTRACT | STATEMENT | RECEIPT, version, body, isActive, createdAt)`: `UNIQUE(kind, version)`; editar = nueva versión activa; las anteriores se conservan. Texto con marcadores sobre layout de `@react-pdf/renderer`. **Plantilla v2 (cambio aprobado por el usuario, 2026-11-15; D-32):** `layoutVersion 2` guarda además `data JSONB` (el `datos.json` de la plantilla: título, campos, datos del evento, contenido por paquete, tablas, firmas y pie). El texto usa párrafos, títulos `# `, negritas, listas, variables (`MARKERS` más `evento.paquete`, `saldo.paquete`, `saldo.extras`, `saldo.descuentos` y `extra.<clave>` de `campos`) y bloques `{{bloque:…}}` (`datosEvento`, `paquete`, `extras`, `lineas`, `abonos`, `abono`, `movimientos`, `tabla:<clave>`, `firmas`, `salto`). La foto v2 (`snapshotVersion 2`) suma `kind` por línea (con paquete en el evento, un importe libre `BASE` se guarda como `SERVICE`) y `payments` (abonos aceptados) en contrato y recibo; la v1 se lee igual. Publicar desde la consola inserta `(kind, max + 1, 2, body, data)` y mueve `activeKind` en una transacción; lo emitido sigue con su `(templateId, templateVersion)` y su diseño (I-05, I-06). Las plantillas v1 (`data = NULL`) no cambian. Diseño: `2026-11-16-plantillas-documentos-design.md`.
- `IssuedDocument` — **parte inmutable:** `kind, eventId, paymentId? (UNIQUE WHERE kind='RECEIPT'), templateId, templateVersion, dataSnapshot JSONB, folio, issuedAt, issuedById, supersedesId?`. **Estado técnico modificable:** `renderStatus: PENDING | READY | FAILED | MISSING`, `renderAttempts, lastRenderError?, pdfPath?, contentHash? (SHA-256), readyAt?`.
- **Fase 1 (transacción corta, en el caso de uso):** snapshot coherente bajo el bloqueo del evento, plantilla activa por `(id, version)`, folio desde secuencia por tipo (`doc_folio_contract_seq`, …), fila `PENDING`, job `documents.render` con `singletonKey = issuedDocumentId` vía `fromPrisma(tx)`. Un pago confirmado nunca depende del PDF.
- **Fase 2 (worker, fuera de transacción):** render **exclusivamente** desde `dataSnapshot` + `(templateId, templateVersion)`; escribe `FILES_DIR/documents/<id>.pdf.tmp` → `fsync` → `rename` atómico; calcula hash; `UPDATE … SET renderStatus='READY', pdfPath, contentHash WHERE id AND renderStatus IN ('PENDING','FAILED','MISSING')`. Reintentos: `retryLimit 3`; al agotar `FAILED` con error visible y botón "Reintentar" (mismo `singletonKey`). Si el archivo ya existe con hash igual, solo actualiza estado (idempotente).
- **Descarga:** `GET /api/documents/{id}` → `authorize(ctx, event.venueId)` → solo `READY`; verifica existencia; si falta el archivo (`ENOENT`) marca `MISSING` y encola re-render desde el snapshot (mismo contenido, mismo folio); si el hash del archivo difiere del registrado → `MISSING` + alerta (archivo alterado).
- **Folios:** secuencias PostgreSQL por tipo; **pueden tener huecos** (transacciones fallidas); formato `C-000123`, `R-000123`, `E-000123` (O-04 cerrado, §8.2.1).
- **Emisión:** contrato (primera versión) al confirmar si `autoIssueContract` (encendido por defecto; O-02 cerrado, §8.2.1) o manual por P/A/V; nueva versión de contrato solo P/A con motivo, `supersedesId` enlaza y ambas quedan descargables; estado de cuenta: documento nuevo por solicitud (idempotencia por clave de formulario); recibo: uno por pago (`UNIQUE(payment_id)`), creado en `registerPayment`. Recibo de un pago anulado: el PDF no cambia; la lista muestra "Recibo de pago anulado el <fecha>" tomando el estado del pago. Garantía de daños (D-38): el recibo del abono conjunto la muestra en renglón aparte con el total entregado; recibida sola tiene su propio recibo (uno por garantía), que se emite de nuevo al aceptarla o rechazarla. La devolución y la retención no generan documento. Los recibos ya emitidos se generan idénticos.
- Compartir: hoja nativa del teléfono con el PDF adjunto; respaldo cuando el navegador no comparte archivos: descarga el PDF y abre `wa.me/<tel>?text=<mensaje>` para que el usuario adjunte el PDF descargado.

### 8.2.1 Precisiones de V4 (aprobadas 2026-10-22)

Decisiones del alcance de V4 (`docs/superpowers/plans/2026-10-19-v4-documentos-scope.md`) que este documento no decía.

- **Plantillas por instalación (r20, cambio aprobado por el usuario, 2026-11-15; sustituye «plantillas fijas»).** Hay una plantilla activa por tipo de documento (recibo, contrato, estado de cuenta) en cada instalación. Nacen con el texto v1 y el operador publica versiones nuevas desde la consola (`plantilla.txt` + `datos.json`, diseño v2); la app no tiene editor, y en Starter publicar se rechaza. Lo emitido conserva su versión.
- **Contrato automático (O-02 cerrado).** `autoIssueContract` nace encendido; el Propietario lo apaga en Empresa.
- **Folios (O-04 cerrado).** `C-000123`, `R-000123`, `E-000123`: una letra por tipo y seis dígitos, cada tipo con su secuencia; con huecos.
- **Documentos fuera del plan.** Los documentos son de Plus y Max (D-24). Si el plan no los incluye, no se emiten el recibo ni el contrato. Lo ya emitido sigue guardado; emitir a mano, descargar y reintentar se rechazan. `Settings.enabledModules` no autoriza. Al volver a un plan que incluye documentos, lo guardado se muestra otra vez.
- **Recibo original por pago.** Hay un recibo original por pago, re-emitible en V6 (D-27); el scope de la re-emisión es `document.reissue` (P/A).
- **Estados en que se emite.** El contrato manual solo en `CONFIRMED` o `COMPLETED`; el estado de cuenta, en cualquier estado menos `DRAFT`.
- **Compartir.** Ver §8.2: hoja nativa del teléfono con el PDF y `wa.me` como respaldo.

### 8.3 Trabajos (pg-boss 12.37.1)

| Cola | Disparo | Política verificada |
|---|---|---|
| `reminders.send` | `boss.send(..., { db: fromPrisma(tx), startAfter: scheduledFor, singletonKey: dedupeKey })` en la transacción del caso de uso | `retryLimit 4`, `retryBackoff true`, `retryDelay 30`, `retryDelayMax 600`, `expireInSeconds 120` (HTTP timeout 30 s), `deadLetter: 'reminders.dlq'` |
| `reminders.status` | tras `ACCEPTED`, `startAfter` +60 s; `singletonKey = providerMessageId` | hasta 5 consultas con backoff; después queda el último estado; cron diario `reminders.reconcile` revisa `ACCEPTED` > 24 h y `UNCERTAIN` para la pantalla de conciliación |
| `documents.render` | `boss.send` en la transacción de fase 1; `singletonKey = issuedDocumentId` | `retryLimit 3`, `retryBackoff`, `expireInSeconds 180` |
| `holds.expire` | `boss.schedule('holds.expire', '* * * * *', {}, { missed: 'once' })` | recorre `events WHERE status='HOLD' AND hold_expires_at < now()` (índice parcial) y llama `expireHoldIfDue` por evento, cada uno en su transacción con bloqueo de fila; la función vuelve a comprobar vencimiento y ausencia de `Payment POSTED` bajo el bloqueo (D-14) |
| `events.complete` | cron horario | `CONFIRMED` con `upper(period) < now()` → `completeEvent` |
| `maintenance.cleanup` | cron diario | temporales de render, `IdempotencyRecord` > 30 días, latidos antiguos, comprobantes en espera de más de 24 h |

**Encolado atómico vs. ejecución (P-12).** El encolado es atómico con la escritura de negocio (`fromPrisma(tx)`, verificado en pg-boss 12.37.1: "si la transacción hace rollback, el trabajo también"). La ejecución **no** lo es: completar el trabajo y escribir el resultado son pasos distintos, por eso los handlers son idempotentes mediante la reclamación condicional de `OutboundMessage`/`IssuedDocument` y la reutilización de `providerIdempotencyKey`. No se usan workers `transactional: true` de pg-boss en v1 porque las operaciones de los handlers incluyen llamadas externas que no deben vivir dentro de una transacción.

Worker: un proceso, `boss.start()` con `schema: 'pgboss'`; apagado ordenado con `boss.stop({ graceful: true, timeout: 30000 })`. Registra latido por cron en `WorkerHeartbeat`; `/api/health` reporta BD, migración aplicada, versión y antigüedad del último `holds.expire`.

### 8.4 Exportación CSV

`GET /api/exports/{report}?from&to&venueId` con `authorize` y el alcance de la sesión (r8). `from` y `to` son fechas locales de la empresa: desde el inicio de `from` inclusive hasta el inicio del día siguiente a `to` exclusive. Sin sesión: 401. Sin `report.read`, o con un salón fuera de alcance: 403 y ningún archivo. Fechas ausentes, ilegibles o con `from` posterior a `to`: 400, salvo el reporte `pendiente`, que ignora el rango y cuenta desde hoy. UTF-8 con BOM; separador `;`; fechas locales ISO (`2026-10-26`); importes en pesos con dos decimales y coma decimal, sin separador de miles (`12500,00`; conversión desde centavos solo en la salida). El nombre del archivo lleva el mes de `from`; el de `pendiente`, el día de hoy. Columnas: diseño de V7.

### 8.5 Caja, movimientos y reportes (P-17)

**Fuente única:** las tablas de hechos (`payments`, `payment_reversals`, `refunds`, `refund_voids`, `expenses`, `expense_voids`, `commission_payments`, `commission_payment_voids`). La caja es la **vista** SQL `cash_movements` (`UNION ALL`) con una fila por hecho, **fechada por su propia fecha efectiva**, firmada:

| Origen | Signo | Fecha efectiva | Método |
|---|---|---|---|
| `Payment` (POSTED o REVERSED) | + | `paidAt` | del pago |
| `PaymentReversal` | − | `reversal.at` | del pago |
| `Refund` (POSTED o VOIDED) | − | `refundedAt` | de la devolución |
| `RefundVoid` | + | `void.at` | de la devolución |
| `Expense` (POSTED o VOIDED) | − | `spentAt` | del gasto |
| `ExpenseVoid` | + | `void.at` | del gasto |
| `CommissionPayment` (`POSTED` o `VOIDED`) | − | `paidAt` | del pago de comisión |
| `CommissionPaymentVoid` | + | `void.at` | del pago de comisión |
| `DamageGuarantee` (`HELD` o `VOIDED`) | + | `paidAt` | de la garantía |
| `DamageGuaranteeVoid` | − | `void.at` | de la garantía |
| `DamageGuaranteeSettlement` con algo devuelto | − (importe − retenido) | `settledAt` | de la devolución |
| `DamageGuaranteeSettlementVoid` | + | `void.at` | de la devolución |

Un `Payment` entra solo en `POSTED` o `REVERSED`. `PENDING_REVIEW` y `REJECTED` no son movimientos. El salón de un abono, su anulación, una devolución y su anulación es el del evento; el de un gasto y su anulación es el `venueId` del gasto (nulo si es general); el de un pago de comisión y su anulación es siempre nulo. La vista se crea en una migración SQL y la lee el módulo `reports` con SQL tipado; no se declara en el esquema de Prisma. Así, anular hoy un pago de octubre deja intacto el flujo de octubre y muestra la corrección en el periodo actual; cada movimiento conserva `recordedAt` para auditoría de registros retroactivos. El CSV llega en V7 (r8; diseño `docs/superpowers/specs/2026-10-26-v7-panel-reportes-design.md`). *Flujo del periodo*: por fecha efectiva, total y separado por `CASH`/`TRANSFER`/`OTHER` (entradas, salidas y neto). *Flujo neto del periodo*: el neto de ese mismo total (entradas − salidas). *Venta contratada*: Σ contratado (líneas con `removedAt` nulo) de eventos `CONFIRMED`/`COMPLETED` cuya `eventDate` cae en el mes, calculado al leer. *Ventas por vendedor*: ese importe agrupado por el `sellerId` actual; sin vendedor, «Sin vendedor». *Pendiente a 7/30 días*: `pendiente` de `HOLD` y `CONFIRMED` con `eventDate` en hoy inclusive y los 6 días siguientes, y en hoy inclusive y los 29 siguientes; un abono `PENDING_REVIEW` no lo reduce. *Resultado operativo del evento*: toda la vida del evento, `cobrado − gastos del evento − comisión generada` (asientos `ACCRUAL`, `REVERSAL`, `REFUND_ADJ` y `MANUAL_ADJ` de ese evento); sin gastos generales ni pagos de comisión; nunca «utilidad». *Ocupación*: en `FULL_DAY` y `TIME_RANGE`, fechas del mes con al menos un `CONFIRMED` o `COMPLETED`, entre los días del mes menos los cubiertos enteros por un `ADMIN_BLOCK`; el porcentaje es el entero más cercano y el medio sube; en `SHIFTS` no hay cifra. El CSV `movimientos` es una fila por hecho y es distinto del resumen `flujo`. Registros retroactivos: permitidos a P/A con fecha efectiva pasada; `recordedAt` los hace visibles en el detalle y en el CSV. Sin cierre de caja ni bloqueo de periodos en v1 (D-18).

*Resultado del mes (r27, D-33)*: un segundo lente por fecha de evento sobre las mismas tablas, sin migración y sin cambiar `cash_movements`. Eventos con `eventDate` en el mes y estado `HOLD`, `CONFIRMED`, `COMPLETED` o `CANCELLED`. *Cobrado de eventos del mes*: Σ de las filas de caja de esos eventos que son abono, anulación, devolución o anulación de devolución, de cualquier fecha. *Gastos del mes*: gastos y anulaciones de esos eventos, más gastos y anulaciones sin evento con `spentAt` en el mes. *Comisión generada*: Σ de los asientos de comisión del evento que no son pago; un evento `CANCELLED` cuenta cero (r31, D-36). *Resultado del mes* = cobrado − gastos − comisión generada. *Dinero de otros meses*: filas de abono, anulación y devolución con fecha efectiva en el mes de eventos con `eventDate` fuera del mes; no entra en el resultado. El *resultado operativo del evento* de Reportes usa el mismo conjunto de eventos y omite los que no tienen dinero, gastos ni comisión; la venta contratada sigue siendo solo de `CONFIRMED` y `COMPLETED`. Plus ve solo el cobrado; Max, todo (D-24). Inicio, Cobros y Reportes leen la misma función. *Garantías retenidas* (r35, D-38): Σ retenido de las resoluciones vigentes de los eventos con `eventDate` en el mes, también si el evento venció; va en renglón propio, Plus y Max lo ven, y *resultado = cobrado + retenido − gastos − comisión*. El resultado operativo del evento sigue la misma fórmula y un evento que solo tiene retención aparece. La garantía recibida o devuelta no entra, y «Dinero de otros meses», pendiente y venta contratada no cambian.

---

## 9. Requisitos, criterios de aceptación y verificación

Las pruebas descritas **se especifican para la implementación; ninguna se ha ejecutado**.

### 9.1 Trazabilidad requisito → criterio

| Req. | Enunciado | Criterios |
|---|---|---|
| R-01 | Rol y alcance por salón validados en servidor en toda vía, incluidos Server Components y actor de sistema | CA-1, CA-23 |
| R-02 | Ocupación atómica por intervalo y salón; eventos y bloqueos separados | CA-2, CA-5, CA-14 |
| R-03 | Cita no bloquea; apartado explícito vence por política temporal | CA-3, CA-15 |
| R-04 | Pagos idempotentes con comparación, inmutables, anulables, devoluciones asignadas | CA-4, CA-16, CA-17 |
| R-05 | Reprogramación atómica en sitio | CA-5 |
| R-06 | Precios y plantillas históricos intactos; PDF recuperable | CA-6, CA-20 |
| R-07 | Recordatorios persistentes, recalculados, inspeccionables; sin retirar enviados | CA-7, CA-19, CA-21 |
| R-08 | Reportes por fecha de evento vs. fecha efectiva; caja estable entre periodos; el resultado del mes por fecha de evento da la misma cifra en Inicio, Cobros y Reportes | CA-8, CA-18 |
| R-09 | Dinero y tiempo exactos | CA-9 |
| R-10 | Instalación reproducible, actualización con ventana, respaldo y restauración medidos | CA-10, CA-24 |
| R-11 | Flujo principal completo desde móvil | CA-11 |
| R-12 | Comisiones por asientos con beneficiario/tasa de origen; sin doble pago | CA-12, CA-16 |
| R-13 | Caja sin doble ingreso; KPIs con fórmula | CA-8, CA-13 |
| R-14 | Carreras financieras resueltas por bloqueo de fila | CA-16 |
| R-15 | Recuperación de acceso del propietario sin puertas traseras | CA-22 |
| R-16 | Sistema visual centralizado, marca por instalación con contraste, plan por instalación sin fork (D-24) | CA-25, CA-26 |
| R-17 | Migración desde un sistema anterior determinista, simulable, idempotente y sin romper invariantes (D-30) | CA-28 |
| R-18 | Página pública sin fuga de datos de negocio y consulta de disponibilidad limitada (D-31) | CA-29 |
| R-19 | Comentarios posteriores del evento realizado con autor y fecha, inmutables y en alcance (D-37) | CA-30 |
| R-20 | Garantía de daños en custodia, fuera del saldo, con caja, resultado y alcance correctos (D-38) | CA-31 |

### 9.2 Criterios de aceptación

Las pruebas de concurrencia usan **dos conexiones PostgreSQL distintas** y sincronización explícita (la transacción A adquiere el bloqueo y señala; B intenta y queda bloqueada; A commitea; se comprueba el resultado de B). `Promise.all` sin sincronización no cuenta como evidencia.

- **CA-1** P con 2 salones y V asignado solo a Salón A: P lista eventos de ambos; V recibe `Forbidden` al pedir evento, lista, CSV o PDF de Salón B por Server Component (URL directa), Server Action y Route Handler, aunque envíe `venueId` manipulado. El `ctx` se construye desde la sesión; una prueba inyecta `venueIds` en el payload y verifica que se ignora.
- **CA-2** Dos transacciones sincronizadas intentan `HOLD` sobre intervalos solapados del mismo salón: exactamente una commitea; la otra recibe `ConflictError` con salón y fecha. Adyacentes `[a,b)` y `[b,c)` no chocan; con buffer en `TIME_RANGE` sí si se solapan; en `FULL_DAY` los buffers se ignoran y dos días seguidos no chocan. Un `ADMIN_BLOCK` bloquea un `HOLD` y viceversa.
- **CA-3** Cita con `interestDate = X` no crea `Occupancy`; otra cita para X es válida. Apartar X con `holdHours=48` fija `holdExpiresAt`; un nuevo apartado solapado a `holdExpiresAt + 1 s` **antes** de que corra el cron expira el anterior en línea (sin pagos) y commitea; el cron posterior no hace nada. Si el `HOLD` vencido tiene un `Payment POSTED`, el nuevo apartado recibe `ConflictError`, el cron no lo expira y el evento aparece como `apartadoVencidoConAbono`; un intento de abono de V sobre ese `HOLD` vencido → `HOLD_EXPIRED_ADMIN_REQUIRED`; "Extender y abonar" de A actualiza vencimiento, registra el pago y deja `AuditLog` con motivo en una transacción. `EXPIRED` → re-apartar crea nueva ocupación y conserva `expiredAt` en el historial.
- **CA-4** Misma clave + mismo payload dos veces: un solo `Payment`, una sola `CommissionEntry ACCRUAL`, un solo `IssuedDocument RECEIPT`, y la segunda respuesta es idéntica a la primera. Misma clave + importe distinto → `IDEMPOTENCY_MISMATCH` sin efectos. Anular deja `status=REVERSED`, el pago sigue listado, `cobrado` baja, `CommissionEntry REVERSAL` = `−ACCRUAL.amount` exacto, `AuditLog` con motivo.
- **CA-5** Reprogramar `CONFIRMED` (a) 2 h más tarde solapando parcialmente su propio intervalo original → éxito (sin autoconflicto); (b) a otro salón libre → éxito, `Occupancy.venue_id` y `Event.venueId` cambian juntos; (c) a un intervalo ocupado por otra reserva → `ConflictError`, la ocupación y las fechas originales quedan intactas; (d) a un salón fuera del alcance de A → `Forbidden`. Reprogramación contra cancelación concurrente: la segunda en obtener el bloqueo recibe `STATE_CHANGED`.
- **CA-6** Tras emitir contrato v1 (`READY`), editar `Package.price`, `EventLine` y `DocumentTemplate` no modifica `dataSnapshot` ni `contentHash`; emitir de nuevo (P/A con motivo) produce v2 con folio nuevo y `supersedesId`; v1 sigue descargable.
- **CA-7** Cita a 3 h genera 4 `OutboundMessage PENDING` al vendedor con `scheduledFor` correctos en la zona del evento. Reprogramar antes de cualquier envío cancela los 4 (`RESCHEDULED`) y crea 4 nuevos con `scheduleVersion+1`. Cancelar la cita deja `CANCELLED(APPOINTMENT_CANCELLED)` solo los `PENDING`. Cita a 20 min: `h1` y `m30` quedan `CANCELLED(TOO_LATE)`; `created` y `start` activos. `FakeProvider` que devuelve `transient` 2 veces y luego `accepted`: `attempts=3`, `ACCEPTED` → `SENT` tras `getStatus`; 5 resultados `transient` → `FAILED`, trabajo en `reminders.dlq`, visible con `lastErrorDetail`, reintento manual con nueva clave.
- **CA-8** Evento con `eventDate` en noviembre y pagos en octubre: "flujo de octubre" incluye los pagos; "venta contratada de noviembre" incluye el evento (r8: el importe es el contratado de `CONFIRMED`/`COMPLETED`, no lo cobrado); "pendiente a 30 días" = `exigible − cobrado` de `HOLD` y `CONFIRMED` con `eventDate` en hoy inclusive y los 29 días siguientes; `Σ cash_movements` del periodo = `Σ Payment(paidAt∈periodo) − Σ Reversal(at∈periodo) − Σ Refund(refundedAt∈periodo) + Σ RefundVoid(at∈periodo) − Σ Expense(spentAt∈periodo) + Σ ExpenseVoid(at∈periodo) − Σ CommissionPayment(paidAt∈periodo)`, separado por método. Anular en noviembre un abono de octubre no cambia el flujo de octubre. Resultado del mes (r27): con un evento de noviembre pagado en octubre y en noviembre, un evento de diciembre pagado en noviembre, un cancelado con anticipo retenido, un gasto de evento y uno sin evento, el «cobrado de eventos del mes» de noviembre suma los cobros del evento de noviembre y del cancelado, el anticipo de diciembre queda en «dinero de otros meses» sin sumar, y «resultado del mes» = cobrado − gastos − comisión generada; Inicio, Cobros y Reportes dan la misma cifra.
- **CA-9** (entradas como texto decimal; resultados en centavos) `parseMoney("12,500.00") = 1250000`; `parseMoney("0.1") + parseMoney("0.2") = 30`; `parseMoney("10.005")` → error (máximo 2 decimales); `applyBps(333333, 1250) = 41667` (416 666 250 / 10 000 = 41 666.625); `applyBps(100, 50) = 1` (0.5 sube); `applyBps(-100, 50) = -1` (simétrico); `applyBps(100, 49) = 0`; `DISCOUNT` 10 % sobre `1250000` = `−125000`; `FULL_DAY` con `bufferBeforeMin=120` y `bufferAfterMin=120` dura exactamente el día local (de las 00:00 a las 00:00 del día siguiente); `TIME_RANGE` con `bufferAfterMin=120` termina 2 h después de su hora de fin; `TIME_RANGE` 20:00–02:00 cruza medianoche y choca con 01:00–03:00; `FULL_DAY` en día de cambio de horario dura 23 o 25 h; hora inexistente 02:30 se desplaza a 03:00; hora ambigua 01:30 toma la primera ocurrencia. `America/Tijuana` **sí observa horario de verano** (calendario de EE. UU.: segundo domingo de marzo y primer domingo de noviembre), por lo que estos casos se prueban directamente con la zona inicial; `America/Mexico_City` (sin DST desde 2022) sirve como caso de offset constante.
- **CA-10** `install.sh demo` levanta instalación vacía, aplica migraciones y crea propietario; `backup.sh demo` produce dump + archivos en orden dump→archivos; `restore.sh demo2 <respaldo>` en instalación nueva con `APP_MODE=rehearsal` (proveedor fake forzado, envíos deshabilitados) deja los mismos conteos, `contentHash` de PDFs verificados, login del propietario y lectura de un evento funcionando; se registra la duración frente al RTO. `upgrade.sh` con una migración que falla **antes de reabrir** restaura el respaldo de la ventana y la imagen anterior; una falla simulada **después de reabrir** no restaura nada y produce el aviso de conciliación. Ejecutado en CI con Compose.
- **CA-11** Playwright en viewport 390×844: onboarding → cliente → captura rápida → apartar → abono → confirmación automática → contrato PDF `READY` descargado, sin pasos ocultos ni elementos inaccesibles por teclado.
- **CA-12** (importes en centavos; contratado `1 500 000` = MXN $15 000.00; S1 default 1000 bps, S2 default 800 bps). Evento asignado a S1 → `Event.commissionRateBps = 1000`; cambiar después el default de S1 a 1500 no altera el evento; no existe acción para editar la tasa del evento (D-19). Pago 1 de `1 000 000`: `ACCRUAL S1 base 1 000 000, +100 000`. Cambiar vendedor a S2 → `Event.commissionRateBps = 800`. Pago 2 de `700 000`: base disponible `500 000` → `ACCRUAL S2 base 500 000, +40 000`; los `200 000` que exceden el contratado no generan comisión. Anular el pago 1: `REVERSAL S1 base −1 000 000, −100 000` (beneficiario y tasa de origen aunque el vendedor actual sea S2); base consumida vuelve a `500 000`. Pago 3 de `300 000`: `ACCRUAL S2 base 300 000, +24 000`. Devolver `200 000` del pago 2: base restante del pago 2 = `500 000` → `REFUND_ADJ S2 base −200 000, −16 000` (800 bps de origen). Devolver otros `200 000` del pago 2 (el exceso original): base restante `300 000` → `REFUND_ADJ S2 base −200 000, −16 000`; una tercera devolución de `300 000` del pago 2 (disponible del pago = `300 000`, base restante `100 000`) → `REFUND_ADJ S2 base −100 000, −8 000`. Saldos: S1 = 0; S2 = 40 000 + 24 000 − 16 000 − 16 000 − 8 000 = `24 000`. Mientras el evento no esté liberado (D-36), `payCommission(S2, 24 000)` → `INSUFFICIENT_BALANCE`. Con el evento `CONFIRMED` y su fecha llegada, `payCommission(S2, 24 000)` crea `CommissionPayment` y `PAYOUT −24 000`, saldo 0; misma clave → misma respuesta sin duplicar; otra clave con saldo 0 → `INSUFFICIENT_BALANCE`. Anular después el pago 3 → `REVERSAL S2 −24 000`, saldo `−24 000` visible; el `CommissionPayment` no se borra. Reducir el contratado a `200 000` con pagos vigentes no modifica ningún asiento y activa `comisionSobreBase`.
- **CA-13** Registrar anticipo y luego cualquier reporte/cierre no crea un segundo ingreso: `cash_movements` tiene exactamente una fila por `Payment`; el esperado del día = Σ movimientos del día del salón. El resultado del mes no crea ingresos: lee las mismas filas de `cash_movements`.
- **CA-14** Para toda `Occupancy(kind=EVENT)`, `venue_id = events.venue_id` (FK compuesta) y `period = computePeriod(event, venue buffers congelados)` (en `FULL_DAY` los buffers no intervienen); intentar insertar una ocupación de evento con otro `venue_id` falla por FK; intentar una segunda ocupación para el mismo evento falla por índice único; `period` vacío o infinito falla por `CHECK`. Al pasar a `COMPLETED` la fila permanece y un `HOLD` retroactivo solapado recibe `ConflictError` (D-17); al `CANCELLED`/`EXPIRED` desaparece y el evento conserva sus fechas.
- **CA-15** Dos altas simultáneas de cita del mismo vendedor con horarios solapados, sincronizadas: la segunda recibe `OverlapError`; con override de A se crea con `overlapOverrideReason` y `AuditLog`. Dos vendedores distintos a la misma hora en el mismo salón: ambas se crean.
- **CA-16 Carreras financieras** (dos conexiones, sincronizadas con el bloqueo de `events`): (a) dos abonos de `300 000` sobre un `HOLD` con anticipo mínimo `500 000`: el segundo en obtener el bloqueo ve `cobrado = 600 000` y confirma; exactamente una transición `HOLD→CONFIRMED`, un `AuditLog` de confirmación y dos `ACCRUAL` con bases `300 000` y `300 000` (o la base restante si el contratado es menor). (b) Dos devoluciones de `1 500` sobre un pago de `2 000`: la segunda recibe `REFUND_EXCEEDS_AVAILABLE`. (c) Expiración (cron) contra extensión (A): la que obtenga el bloqueo primero decide; la otra ve `STATE_CHANGED` o un `holdExpiresAt` futuro y no expira. (d) Expiración contra pago confirmatorio: igual, nunca ambas. (e) Anulación contra devolución del mismo pago: si gana la devolución, la anulación falla con `PAYMENT_HAS_REFUNDS`; si gana la anulación, la devolución falla con `PAYMENT_REVERSED`. (f) Reprogramación contra cancelación: ver CA-5. (g) Dos `payCommission` del mismo beneficiario por todo lo disponible: uno commitea, el otro `INSUFFICIENT_BALANCE`.
- **CA-17 Devoluciones y anulaciones** (centavos): pago `200 000`, devolución `50 000` → `cobrado = 150 000`, disponible del pago `150 000`; intento de anular el pago → `PAYMENT_HAS_REFUNDS`, nada cambia; anular la devolución (`RefundVoid`, motivo) → `cobrado = 200 000`, `REFUND_ADJ` inverso exacto; ahora anular el pago → permitido, `cobrado = 0`. Devolución de `250 000` sobre pago de `200 000` → `REFUND_EXCEEDS_AVAILABLE`. `cobrado` nunca es negativo en ninguna secuencia.
- **CA-18 Caja entre periodos**: pago fechado 15-oct; el 3-nov se anula: el flujo de octubre no cambia; el de noviembre muestra `−amount` con origen `PaymentReversal`; `recordedAt` de un pago retroactivo (`paidAt` 15-oct registrado 3-nov) aparece en el detalle; el reporte por método separa efectivo de transferencias.
- **CA-19 Mensajes ya enviados**: cita con `created` `SENT` y `h1` `ACCEPTED`; reprogramar: `created` y `h1` conservan su estado y reciben `staleAt/staleReason=RESCHEDULED`; solo `m30` y `start` (`PENDING`) pasan a `CANCELLED(RESCHEDULED)`; se crean nuevos `h1`, `m30`, `start` y un `rescheduled` inmediato al vendedor (D-21); con `appointment.rescheduled` deshabilitada no se crea. Cambiar el vendedor antes del envío: el mensaje `STAFF` se envía al teléfono del nuevo vendedor sin crear mensaje nuevo. `FakeProvider` en modo `uncertain` sin `providerMessageId`: reintento con la misma `providerIdempotencyKey`; tras 5 intentos → `UNCERTAIN`, visible para conciliación; conciliar "enviado" cambia estado y audita.
- **CA-20 PDF recuperable**: `registerPayment` commitea aunque el worker de render esté detenido (`RECEIPT PENDING`); al arrancar el worker el documento pasa a `READY` con hash; borrar el archivo y descargar → `MISSING` → re-render desde snapshot produce el **mismo hash**; alterar el archivo → `MISSING` + alerta; fallo de render 4 veces → `FAILED` con "Reintentar"; dos solicitudes de recibo para el mismo pago → una sola fila (`UNIQUE`).
- **CA-21 Rollback de cola** (V0): dentro de `db.$transaction`, crear una fila de prueba y `boss.send(..., { db: fromPrisma(tx) })`, luego lanzar error: ni la fila ni el trabajo existen; sin error: ambos existen y el worker lo procesa.
- **CA-22 Recuperación de acceso**: `cli reset-access --email <p>` genera enlace de un solo uso válido 30 min, registra `AuditLog` con `actorLabel=cli:reset-access` y operador; usar el enlace permite fijar nueva contraseña, invalida todas las sesiones previas del usuario y el enlace deja de funcionar; un enlace caducado o reutilizado falla. No existe contraseña por defecto ni cuenta de servicio con login web.
- **CA-23 Actor de sistema**: el worker ejecuta `expireHoldIfDue` sobre un evento de cualquier salón; intentar `registerPayment` con actor de sistema → `Forbidden`; `AuditLog` de expiración registra `actorLabel=worker:holds.expire`.
- **CA-24 Ventana de mantenimiento**: durante `upgrade.sh`, una Server Action de mutación recibe `503 MAINTENANCE`; el worker termina el trabajo activo y no toma nuevos; el respaldo se toma sin escrituras concurrentes; `migrate deploy` corre antes de levantar `web/worker`; el smoke incluye health, login y lectura de un evento; la ventana se reabre solo si todo pasa.
- **CA-25 Sistema visual y propuestas (V0.5):** no existe hex de marca en componentes de producto ni en prototipos (búsqueda en `src/` salvo `src/lib/theme`). Las propuestas `/prototipo/inicio`, `/prototipo/calendario` y `/prototipo/evento` renderizan en 390×844 y ≥1280 con datos realistas (evento con saldo, abonos y estado textual). P cambia nombre, logo, color principal y esquema claro/oscuro (cambia fondos, textos y bordes de toda la interfaz), ve la preview, guarda y, tras recargar, la primera pintura ya usa esos tokens; Restablecer recupera los defaults de producto. A y V reciben `Forbidden` al mutar apariencia. El cierre de V0.5 registra aprobación visual del usuario en `docs/status.md`. Toda pantalla de negocio posterior documenta revisión móvil+escritorio de carga, error, vacío y overflow.
- **CA-29 Página pública (D-31).** Sin contenido publicado, `/` lleva a `/login` y `GET /api/disponibilidad` da 404. Con contenido cargado por `cli landing load --apply`: `/` muestra la página sin sesión; una fecha con un evento `CONFIRMED` en un salón de día completo responde `ocupado` con hasta 5 sugerencias de los días configurados, ordenadas por cercanía y nunca anteriores a hoy; el día siguiente a ese evento, aunque su limpieza lo toque, responde `disponible`; un día con solo una cotización responde `disponible`; una fecha pasada responde 400; la consulta 21 de una IP dentro de un minuto responde 429. Ninguna respuesta pública contiene claves fuera de la lista permitida. Las fotos se sirven en WebP sin metadatos.
- **CA-30 Comentarios posteriores (D-37).** En un evento `COMPLETED`, el Propietario y el Administrador del salón agregan un comentario de 1 a 2000 caracteres que queda con autor y fecha, y un `AuditLog`. El vendedor asignado lo ve y recibe `Forbidden` al intentar escribir; otro vendedor del salón y un Administrador de otro salón no lo ven. En cualquier otro estado se rechaza. `UPDATE` y `DELETE` sobre `event_comments` fallan. Las notas del evento no cambian.
- **CA-31 Garantía de daños (D-38).** (a) Con garantía, cobrado, pendiente, anticipo, estado, comisión y estado de cuenta quedan iguales. (b) El envío conjunto es atómico e idempotente; misma clave con otro importe da `IDEMPOTENCY_MISMATCH`. (c) El conjunto se acepta o rechaza completo. (d) Dos recepciones a la vez dejan una; dos resoluciones, una sola salida de caja. (e) Un apartado con garantía en juego no vence. (f) El vendedor no resuelve ni anula, fuera de alcance responde como no encontrado y Starter no recibe, aunque sí devuelve una que ya tenía. (g) La caja cuadra por fecha y método, anular no reescribe periodos pasados y lo retenido aparece una vez en el resultado, sin comisión. (h) Un recibo emitido antes se genera idéntico.
- **CA-28 Importador (D-30).** Con el juego ficticio de pruebas sobre una instalación con el asistente terminado y sin datos: `--dry-run` reporta conteos, rechazos con motivo y avisos, y no deja ninguna fila nueva; `--apply` crea exactamente lo reportado; un evento `activo` pasado queda `COMPLETED` con ocupación, uno futuro con anticipo cubierto `CONFIRMED`, uno futuro sin abono `HOLD` que vence por la regla normal, uno `cancelado` con abonos `CANCELLED` sin ocupación y con los abonos intactos; dos eventos que se cruzan dejan entrar solo al primero; ningún `CommissionEntry` ni `IssuedDocument` nace de lo importado; repetir la carga no duplica nada; con un evento capturado a mano, la carga aborta sin cambios; el reporte no contiene nombres, teléfonos ni conceptos.
- **CA-27 Revisión de transferencias y depósitos (V6a).** Una transferencia con comprobante nace `PENDING_REVIEW` y no cuenta como cobrado, no confirma el evento ni genera comisión. Aceptarla la pasa a `POSTED`, confirma si el anticipo se alcanza y genera el `ACCRUAL` con la base de ese momento. Rechazarla no tiene efecto contable. Un apartado con abono Pendiente no vence solo. Un abono Pendiente no se anula ni se devuelve. El comprobante y la cola respetan el alcance por salón: un Administrador de otro salón y un Vendedor reciben `Forbidden`.
- **CA-26 Contraste y persistencia:** `deriveBrand(hex)` sobre `#0B5FFF` produce texto sobre primario con ratio ≥ 4.5; sobre `#FFFF00` elige texto oscuro ≥ 4.5; sobre `#F5F5F5` (casi fondo) → `CONTRAST_UNSAFE` y no persiste. `Company.primaryColor` inválido o inseguro no se escribe. Un test de layout (dev) comprueba que el HTML inicial contiene las variables CSS del `Company` persistido (sin esperar a JS de cliente).

### 9.3 Estrategia

- Unitarias (Vitest, sin BD): `domain/` de dinero, tiempo, saldos, comisiones, cálculo de avisos, transiciones.
- Integración (Vitest + PostgreSQL real efímero vía Compose, `migrate deploy` previo): CA-1…CA-8, CA-12…CA-21, CA-23; las de concurrencia con dos conexiones y sincronización explícita.
- E2E (Playwright móvil): CA-11; revisión visual de propuestas V0.5 (CA-25) no sustituye CA-11.
- Operación (CI con Compose): CA-10, CA-22, CA-24; pruebas básicas de backup/restore empiezan en V0 (install + backup + restore de instalación vacía) y se completan en V9.
- Unitarias de tema: CA-26.
- Sin meta de cobertura; "terminado" = pruebas de riesgo del cambio presentes y verdes + `typecheck` + `lint` + `build`. Una pantalla de negocio añade revisión renderizada (§7.1). **Implementado** (código en el árbol) no implica **verificado** (comando o revisión ejecutados y anotados en `docs/status.md`).

---

## 10. Despliegue, configuración, migraciones, respaldos y recuperación

- **Instalación demo (D-22):** una instalación más del mismo tipo (`/srv/citaagil/demo/`) con **la misma imagen y el mismo código** que producción; perfil `demo` de Compose: `APP_MODE=rehearsal` (proveedor fake forzado, SMTP apagado) y `pnpm cli seed-demo` que carga clientes, eventos, pagos y citas ficticios; se reinicia con `cli reset-demo`. Ninguna instalación real contiene datos de ejemplo ni la marca `isDemo`. El plan de esa instalación se declara en su `.env`, como en cualquier otra (D-24). El Propietario no enciende áreas. Fuera de V9; se planeará como demos por cliente (`<salon>.citaagil.com`), cada una instalación `rehearsal` con la semilla.
- **Instalación:** `/srv/citaagil/<cliente>/` con `docker-compose.yml` del repo (por versión) y `.env` propio con credenciales de PostgreSQL únicas. Servicios: `web`, `worker` (misma imagen, comandos distintos), `postgres:16` con volumen `pgdata_<cliente>`, volumen `files_<cliente>`. PostgreSQL **sin puertos publicados**; `web` publica solo `127.0.0.1:<puerto>` para el reverse proxy del host (`cliente.dominio → 127.0.0.1:<puerto>`). El mismo `docker-compose.yml` con perfil `dev` sirve para desarrollo y CI desde V0 (P-21).
- **Imagen única:** `ghcr.io/<org>/citaagil:<semver>`, construida por GitHub Actions al crear la etiqueta `vX.Y.Z` (`main-<sha>` para staging; semver con la regla de `docs/superpowers/specs/2026-11-03-v9-actualizaciones-controladas-design.md`), con la aplicación, el worker y el CLI (el `standalone` y `worker.js` compilados quedan para V9, §6.1); `APP_VERSION` en `.env`; cero forks. Las diferencias entre clientes son `.env` (plan y topes, D-24), volúmenes, plantillas y `Company`/`Settings` (apariencia) — no otra rama. `Settings.enabledModules` no autoriza.
- **Configuración validada** con Zod al arrancar: `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `APP_URL`, `FILES_DIR`, `WHATSAPP_PROVIDER`, `LEBYTEK_*`, `GREENAPI_*`, `APP_MODE=production|rehearsal|dev`, `PLAN=starter|plus|max`, `MAX_VENUES`, `MAX_USERS`, `SMTP_*?`, `LOG_LEVEL`. Falla rápido si falta algo o si el plan y los topes no cuadran (D-24); `APP_MODE=rehearsal` fuerza `WHATSAPP_PROVIDER=fake` y deshabilita SMTP.
- **Recuperación de acceso (P-19, cierra O-01):** (1) autoservicio por correo solo si `SMTP_*` está configurado (Better Auth, enlace con caducidad); (2) P genera desde Configuración un enlace de un solo uso (30 min) para cualquier usuario, auditado; (3) para el propio P o sin SMTP: `docker compose exec web node cli reset-access --email <correo>` ejecutado por el operador en el servidor (`OPERATOR=<nombre>`), que imprime un enlace de un solo uso, 30 min, audita y, al usarse, invalida todas las sesiones del usuario. Sin contraseñas por defecto ni cuentas de servicio con login web.
- **Actualización con ventana de mantenimiento (P-20, `upgrade.sh <cliente> <versión>`):** 1) activar modo mantenimiento (archivo `MAINTENANCE` en volumen compartido: `web` responde `503` a mutaciones y muestra aviso); 2) `worker` apagado ordenado (`boss.stop graceful`, espera ≤ 60 s a trabajos activos); 3) respaldo consistente: `pg_dump -Fc` (snapshot de una transacción) y después `tar` de `files` (los PDF son inmutables y solo se añaden, por lo que el orden dump→archivos garantiza que todo documento del dump tenga archivo); 4) `docker pull` de la imagen; 5) `prisma migrate deploy` como paso explícito; 6) levantar `web` y `worker`; 7) smoke: `/api/health`, `GET /login` y `cli smoke` (lectura de un evento), sin cuentas de servicio con login web; 8) desactivar mantenimiento. Si falla en 4–7 **antes de reabrir**: restaurar el respaldo del paso 3 y la imagen anterior (no hubo escrituras nuevas). Si algo falla **después** de reabrir: no se restaura automáticamente; runbook de conciliación manual. El dump incluye el esquema `pgboss`, las tablas de Better Auth y las secuencias (misma base).
- **Migraciones:** una por tarea, solo hacia adelante, compatibles con la versión anterior durante la ventana (expand/contract); SQL manual permitido para exclusión, FK compuesta, checks, índices parciales y secuencias; prohibido editar migraciones aplicadas; revertir código no revierte datos.
- **Respaldos (`backup.sh`, cron del host, diario):** mismo orden dump→archivos; sin ventana (los PDF inmutables toleran la asincronía; las filas sin archivo se detectan como `MISSING` y se regeneran). Destino externo cifrado (`rclone crypt`) por SFTP o FTP en un hosting aparte (O-05): base diaria y semanal, y archivos como espejo que solo crece; retención 14 diarios + 8 semanales. Supervisión: `healthcheck.sh` (cron del host cada 5 min) consulta `/api/health`, la antigüedad del último respaldo local y de la subida (< 26 h) y avisa por Green API desde el host (`alerta.sh`) con reintento; un vigilante externo (`vigia.php`, en el hosting) revisa las instalaciones desde fuera. La app no manda alertas; un endpoint por sí solo no alerta.
- **Restauración (`restore.sh <cliente> <respaldo>`):** solo a instalación vacía. Ensayo: `APP_MODE=rehearsal` obligatorio (proveedor fake, SMTP apagado) aunque el respaldo contenga trabajos pendientes. Producción: tras restaurar, `cli post-restore --backup-at <ts>` cancela `OutboundMessage PENDING` con `scheduledFor < now` (`cancelReason=RESTORED`), purga los trabajos `reminders.send` vencidos y lista los cancelados cuya hora cae en el intervalo perdido (entre el respaldo y la restauración), que probablemente ya salieron, para revisión manual; el operador decide reenvíos. `cli verify-restore` comprueba migraciones terminadas, conteos por tabla, las filas de empresa y configuración, la migración esperada (`--expect-migration`), el `contentHash` de todos los `IssuedDocument READY`, que haya un Propietario activo con contraseña y la lectura de un evento. Los comandos del operador (`create-owner`, `reset-access`, `verify-restore`) no pasan por `authorize`: el operador del host es de confianza.
- **Objetivos medidos:** RPO 24 h (respaldo diario) y RTO 2 h; cada ensayo de restauración (CI mensual y antes de cada release) registra duración y resultado de `verify-restore`.
- **Observabilidad:** logs JSON a stdout sin secretos, `requestId` por error, `/api/health` (BD, migración, versión, latido del worker). Alertas: health caído, `holds.expire` sin latido > 5 min, `reminders.dlq` no vacía, mensajes `UNCERTAIN` > 0 por 24 h, documentos `FAILED/MISSING`, respaldo atrasado.
- **Consola del operador (D-29):** `scripts/ops/consola.mjs` como servicio `citaagil-consola` en `127.0.0.1:3099`. Lee de cada instalación `/api/health`, `cli check --json`, `cli stats --json` (solo conteos), el `.env` por lista cerrada, el estado de `healthcheck.sh`, los respaldos y los ensayos. Ejecuta `alta-remote.sh`, `upgrade-remote.sh`, `enlace-propietario.sh`, `dominio-remote.sh` y `baja-remote.sh` con revisión previa, de a uno, con bitácora en `/var/log/citaagil/consola/`; un trabajo fallido ofrece reintentarse con los mismos datos. La baja pide escribir el nombre de la instalación, toma antes un respaldo final si la instalación ya tenía respaldos y nunca borra los respaldos del hosting. También simula y publica la página pública con `landing-work-remote.sh` (copia de `/root/landing-work/<cliente>/` a una corrida y `landing-remote.sh` dry-run/apply); Apagar no está en la consola. Configura el WhatsApp de una instalación con `whatsapp-remote.sh`: recibe el proveedor, la instancia y el token por la entrada estándar, escribe el `.env`, recrea `web` y `worker` y, si la app no sana, restaura el `.env` anterior y sale con 4; la ficha muestra proveedor, instancia y estado (`cli whatsapp status --json`), nunca el token. También trae, descarga, sube, previsualiza y publica las plantillas de documentos con `plantillas-remote.sh` (carpeta de trabajo `/root/plantillas-work/<cliente>/<tipo>/`, revisión con `--dry-run` antes de publicar; D-32, r20). La ficha de clientes vive en `/etc/citaagil/consola/clientes.json` y se respalda cifrada con los demás respaldos.
- **Seguridad:**
  - sesiones Better Auth en BD con cookies `Secure/HttpOnly/SameSite=Lax`;
  - rate limit en login y en enlaces de recuperación por la IP real (`X-Real-IP`, que pone el proxy), más un tope de 10 fallos en 15 min por correo;
  - cabeceras `Strict-Transport-Security` (sin `includeSubDomains`), una CSP base (`frame-ancestors`, `object-src`, `base-uri`, `form-action`) y `Permissions-Policy`, sin `X-Powered-By`;
  - cuerpos de 2 MB en el proxy, salvo 26 MB en `/api/payment-proofs`;
  - imágenes de comprobante de hasta 50 MP, como mucho 2 a la vez y 20 subidas cada 10 min por usuario;
  - topes de memoria, CPU y procesos por contenedor en el compose, y `restart: unless-stopped` en los tres servicios, para que una instalación no tumbe a las demás;
  - respaldos y carpetas de instalación solo para root (`umask 077`);
  - secretos fuera del repo; descargas por `authorize`; sin criptografía propia.

  Revisión del 2026-11-06 en `docs/superpowers/plans/2026-11-06-revision-seguridad.md`.

---

## 11. Decisiones abiertas, supuestos, riesgos y alternativas descartadas

### 11.1 Decisiones de negocio cerradas en r3 (B-xx → D-xx)

| ID | Pregunta | Resolución del usuario | Decisión | Afecta |
|---|---|---|---|---|
| B-01 | ¿Un evento con dinero recibido puede liberarse o regresar de estado automáticamente? | Nunca; marcar y que P/A decidan; solo `HOLD` sin pagos expira (= recomendación) | D-14 | §3.2, §3.4, CA-3, CA-16 |
| B-02 | ¿Pagos en `DRAFT`/`QUOTED`? ¿Pago sobre `HOLD` vencido? | No en borrador ("Apartar y abonar"); vencido/`EXPIRED` solo P/A con motivo (= recomendación) | D-15 | §3.4, §4.3, CA-3 |
| B-03 | Saldo exigible de un evento cancelado | Cargo por cancelación capturado por P/A, default 0 (= recomendación) | D-16 | §3.4, CA-8 |
| B-04 | ¿Conservar ocupación de `COMPLETED` y re-apartar `EXPIRED`? | Sí a ambas (= recomendación) | D-17 | I-02, CA-3, CA-14 |
| B-05 | ¿Cierre de caja en v1? | Diferir a v1.1 (= recomendación) | D-18 | §2, §8.5, CA-13 |
| B-06 | ¿Tasa del evento editable? ¿Sobrepago genera comisión? | **No editable en v1; base limitada al contratado** (distinto de la recomendación: exigió la regla de `baseAmount` de §5.6) | D-19 | I-07, §5.6, CA-12 |
| B-07 | Catálogo, cotización de V, conteos fuera de alcance | Catálogo solo P; V líneas de catálogo sin importes libres; no revelar nada (= recomendación) | D-20 | §4.2, §4.3, CA-1 |
| B-08 | Aviso al reprogramar cita | Plantilla `appointment.rescheduled`, default STAFF (= recomendación) | D-21 | §8.1, CA-19 |
| B-09 | Datos de ejemplo | Instalación demo separada; sin `isDemo` (= recomendación) | D-22 | §7, §10 |
| B-10 | Zona horaria | Bloquear tras la primera ocupación; comando asistido en v1.1 (= recomendación) | D-23 | §5.3 |

### 11.1b Continuidad y diseño (r4; no reabrir B-xx)

| ID | Pregunta | Resolución | Decisión | Afecta |
|---|---|---|---|---|
| — | ¿Demo y producto comparten código? | Sí: misma imagen; instalación aparte; `APP_MODE=rehearsal` | D-22 (reafirmado) | §10 |
| — | ¿Plan distinto por instalación sin fork ni cobro dentro de la app? | El plan y los topes viven en el `.env`; el Propietario no enciende áreas; `Settings.enabledModules` no autoriza | D-24 | §1.3, §2.3 |
| — | ¿Cuándo se fija el diseño visual? | V0.5, con aprobación de propuestas, antes de pantallas de negocio | D-25 | §7.1, CA-25, CA-26 |

### 11.2 Detalles diferibles (O-xx; se resuelven en la entrega indicada)

- **O-02** `autoIssueContract` default — cerrado en V4: encendido (§8.2.1).
- **O-04** Formato de folio — cerrado en V4: `C-000123`, `R-000123`, `E-000123`; con huecos (§8.2.1).
- **O-05** Destino de respaldos externos por instalación — cerrado en V9: el hosting del operador, cifrado con `rclone crypt` (§10).
- **O-06** Versiones exactas de ESLint/Prettier y confirmación de LTS de Node 24 — V0.

### 11.3 Supuestos

- Una sola moneda y zona horaria por instalación.
- Lebytek entrega un token por tenant e `instancePublicId` por instalación; la ventana de idempotencia de 24 h depende de que su caché persista (Redis en su despliegue); si se vacía antes, un reintento puede duplicar un envío; riesgo aceptado y documentado.
- El VPS tiene reverse proxy, cron del host y un destino de alertas por webhook.
- Volumen de datos pequeño (miles de eventos/año); sin particionado ni réplicas.

### 11.4 Riesgos

- **R-01 Prisma 8** sustituirá a 7 durante la vida del proyecto; migración 7→8 será trabajo real. Mitigación: pinneo exacto, lógica en casos de uso y servicios, ruta oficial documentada.
- **R-02 `prisma@latest` instala RC**: un agente que ejecute `pnpm add prisma` sin versión rompe el proyecto. Mitigación: versiones exactas, regla en `AGENTS.md`, CI que falla si `prisma` ≥ 8.
- **R-03 Entrega de WhatsApp incierta**: mitigación §8.1 (clave reutilizada 24 h, `UNCERTAIN`, conciliación).
- **R-04 Operación multi-instalación manual**: scripts versionados, `installations.yml`, ensayo de restauración.
- **R-05 TypeScript 7 como `latest`**: pinneo 5.9.3; revisar en tarea separada.
- **R-06 Zona horaria**: bloqueo tras primera ocupación (D-23); una instalación que necesite cambiarla antes de v1.1 requiere intervención manual documentada.
- **R-07 react-big-calendar** con publicaciones espaciadas: se encapsula en `modules/scheduling/components/Calendar` para poder sustituirlo; alternativa evaluada si bloquea React 19.3 en V1.
- **R-08 Caché de idempotencia de Lebytek** no garantizada: ver supuestos.

### 11.5 Alternativas descartadas

- Multitenant compartido con `tenant_id` (D-01).
- Prisma 8 RC; Auth.js; Redis + BullMQ; Playwright/Chromium para PDF en v1; FullCalendar Premium.
- `UNIQUE(venue_id, date)` o `(venue_id, date, shift)` (no admiten horarios ni cruce de medianoche).
- Reprogramar insertando nueva ocupación y borrando la anterior (autoconflicto con la exclusión; sustituido por `UPDATE` en sitio).
- `SERIALIZABLE` con reintentos (válido, pero el bloqueo de fila por evento es más simple y previsible con pocos agregados).
- Tabla `LedgerEntry` duplicando hechos monetarios (sustituida por la vista `cash_movements` sobre las tablas de hechos: una sola fuente de verdad).
- Outbox propio para trabajos (innecesario: `fromPrisma(tx)` encola en la misma transacción).
- Workers `transactional: true` de pg-boss (los handlers llaman a servicios externos).
- `isDemo` conviviendo con datos reales (D-22).
- Comisión sobre todo pago sin límite por contratado (más simple; descartada por D-19).
- Tasa de comisión editable por evento en v1 (descartada por D-19).
- Pipeline único que mezcla etapa comercial, reserva y pago; borrado físico de pagos.
- Forks por cliente, o cobrar la suscripción dentro de la aplicación (D-24).
- Hex de marca incrustado en cada pantalla; diseñar el producto después de cablear Inicio/Calendario/Detalle (D-25).

---

## 12. Lo que debe leer `writing-plans`

- §3, §4.3, §5, §7.1 y §9.2 definen el contrato de cada entrega; §11.1 y §11.1b están cerrados (D-14…D-25); solo quedan los detalles diferibles de §11.2.
- Orden de entregas: **V0** fundamentos (CA-2 básico, CA-10 parcial, CA-14 parcial, CA-21, CA-22, CA-23, CA-9 dinero/tiempo) → **V0.5** sistema visual, marca, contraste, propuestas Inicio/Calendario/Detalle y `enabledModules` (CA-25, CA-26); **puerta: aprobación visual del usuario** → **V1** clientes, captura rápida, calendario lectura **reutilizando tokens** → **V2** ocupación y apartados → **V3** pagos y saldo → **V4** documentos → recorrido completo → **V5** citas/WhatsApp → **V6** comisiones/gastos/caja (respetan `enabledModules`) → **V7** panel → **V8** onboarding (reutiliza apariencia de V0.5) → **V9** operación, demo misma imagen (CA-10, CA-24). CA-1 y CA-9 en cada entrega que toque permisos o dinero/tiempo.
- Coordinador mantiene `docs/status.md`; los subagentes no lo sobrescriben. Cada tarea cita R/CA; el cierre distingue implementado vs verificado.
- `AGENTS.md` ya existe (protocolo de continuidad). V0 Task 21 actualiza comandos reales y el README; no reescribe el protocolo.
- El schema Prisma de V0 no incluye aún `primaryColor` / `enabledModules`; los añade la migración de V0.5.

---

## 13. Matriz de hallazgos de la revisión (r2 técnica, r3 negocio)

| ID | Sección | Hallazgo | Resolución | Estado | CA |
|---|---|---|---|---|---|
| H-01 | 2.1 | Reprogramar insertando y borrando chocaba consigo misma | P-01: `UPDATE` en sitio de `Occupancy`; exclusión ignora la versión anterior de la misma fila | Resuelto | CA-5 |
| H-02 | 2.2 | I-02 omitía bloqueos y `COMPLETED` | I-02/I-02b: `kind EVENT|ADMIN_BLOCK`, índice único parcial, FK compuesta, checks de intervalo; `COMPLETED` dispara al terminar la ocupación; ocupación histórica conservada (D-17) | Resuelto | CA-14 |
| H-03 | 2.3 | Apartados con dinero, pagos tardíos, `EXPIRED`, pagos en borrador, saldo de cancelados | P-03 (expiración temporal, en línea + cron), P-04 (estados que admiten movimientos), D-14, D-15, D-16, D-17 | Resuelto | CA-3, CA-16 |
| H-04 | 2.4 | I-10 contradecía borrar ocupaciones y demo | P-05: categorías histórico/archivable/operativo; demo separada (D-22) | Resuelto | CA-14 |
| H-05 | 3.1 | "ReadCommitted basta" | P-06: bloqueo de fila `events`, orden, escrituras condicionales, reintentos acotados, `tx` compartida | Resuelto | CA-16 |
| H-06 | 3.2 | `ON CONFLICT DO NOTHING` insuficiente | P-07: `IdempotencyRecord` con hash, replay autorizado, mismatch 409; unicidad de asientos | Resuelto | CA-4, CA-16 |
| H-07 | 4.1 | Devoluciones sin asignación; anulación con devoluciones | Devolución asignada a pago, disponible, `PAYMENT_HAS_REFUNDS`, `RefundVoid` | Resuelto | CA-17 |
| H-08 | 4.2 | Caja reescribía periodos históricos | P-17: vista `cash_movements` por fecha efectiva de cada hecho; `recordedAt`; método | Resuelto; cierre de caja diferido (D-18) | CA-8, CA-13, CA-18 |
| H-09 | 4.3 | Contradicción tasa congelada / cambio de vendedor; redondeo; sobrepago | I-07/I-07b/I-07c: tasa no editable, beneficiario/tasa/base de origen, reversal exacto, base limitada al contratado con `baseAmount` por asiento, redondeo por movimiento, `PAYOUT` por saldo (D-19) | Resuelto | CA-12 |
| H-10 | 4.4 | Representación monetaria incompleta | P-08: `bigint`, cadenas en JSON, `parseMoney`, half-up simétrico, límites | Resuelto | CA-9 |
| H-11 | 5 | Matriz sin estados; citas sin salón; gastos generales; comisiones multi-salón; `ctx` | §4.1–4.4 reescritas; pago de comisiones solo P (P-15); actor de sistema | Resuelto; catálogo solo P, V cotiza de catálogo, nada fuera de alcance (D-20) | CA-1, CA-23 |
| H-12 | 6 | Mapa de módulos no cubría flujos cruzados | P-09: capa `usecases/` con `tx` compartida; excepción de lectura para `reports` | Resuelto | CA-4 |
| H-13 | 7 | PDF dentro de transacción / borrado ante error | P-10/P-11: dos fases, estado técnico separado, hash, `MISSING`, folios con huecos | Resuelto | CA-20 |
| H-14 | 8.1 | Transacción compartida con pg-boss | Verificado `fromPrisma` en 12.37.1; prueba temprana; ejecución no atómica → reclamación condicional | Resuelto | CA-21 |
| H-15 | 8.2 | Estados de mensaje imprecisos; cancelar enviados | P-13: estados, `stale`, comprobaciones previas, resolución de destinatario al enviar | Resuelto; `appointment.rescheduled` (D-21) | CA-7, CA-19 |
| H-16 | 8.3 | Garantías del proveedor no verificadas | Leído contrato y middleware: 24 h, sin comparación de payload; clasificación de errores; 5 intentos; `UNCERTAIN` | Resuelto | CA-19 |
| H-17 | 9 | Fuente de verdad temporal; cambio de zona; DST; citas simultáneas | P-16: zona congelada en evento, reglas DST, advisory lock por vendedor | Resuelto; zona bloqueada tras primera ocupación (D-23) | CA-9, CA-15 |
| H-18 | 10.1 | `isDemo` no aísla | Instalación demo separada con `APP_MODE=rehearsal` y seed propio (D-22) | Resuelto | CA-10 |
| H-19 | 10.2 | Recuperación del propietario | P-19: CLI en servidor + enlace por P + SMTP opcional | Resuelto | CA-22 |
| H-20 | 10.3 | Restauración ciega; consistencia dump/archivos; alertas | P-20: ventana de mantenimiento, orden dump→archivos, `post-restore`, `verify-restore`, webhook de alertas | Resuelto | CA-10, CA-24 |
| H-21 | 11 | Rangos en vez de versiones; afirmaciones no verificadas | Tabla §6.2 con versiones exactas, licencias, engines/peers y fuentes; retiradas afirmaciones | Resuelto (pendientes O-06) | — |
| H-22 | 12 | Entregas: Compose en V0, worker en imagen, confirmación por excepción en V2, comisiones desde V3 | §12 y §6.1 actualizados | Resuelto | CA-21, CA-24 |
| H-23 | 2.3 / 10 | Módulos por cliente vs. exclusión de feature flags comerciales | D-24: interruptor local + env; misma imagen; sin planes ni forks | Resuelto (r4) | CA-25 |
| H-24 | 7 | Riesgo de pintar negocio antes de un sistema visual | D-25: V0.5 + puerta de aprobación; DoD de pantalla | Resuelto (r4) | CA-25, CA-26 |
