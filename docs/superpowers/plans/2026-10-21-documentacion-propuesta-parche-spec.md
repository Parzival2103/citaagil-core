# Propuesta de parche al spec del producto

Origen: hallazgos de la entrega de documentación (`2026-10-21-documentacion-hallazgos.md`), grupos A, B (solo H-07, H-24 y H-25), C y D (solo H-08 y H-19).

**Estado: aprobada por el usuario y aplicada el 2026-10-22 como r6 del spec** (`docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md`), con el ajuste de `AGENTS.md` (patrón de Server Action). Las precisiones de V3 quedaron en §3.4.1 y las de V4 en §8.2.1; las de V5 ya estaban en §8.1.1 (r5) y se completaron con teléfono del usuario, variables con respaldo y scopes. El texto de abajo es lo que se propuso. Cada punto dice dónde entra, qué dice hoy el spec y qué texto se propone. Todo lo que aquí se propone ya es el comportamiento del código en `main` o una decisión marcada `[spec]` en los alcances de V3, V4 y V5.

Cómo decidir: aprobar todo el parche, aprobar por grupo, o devolver puntos concretos. Los puntos rechazados se quedan como hallazgo abierto con la decisión que se tome (cambiar el código o dejar la diferencia anotada).

## A. Decisiones aprobadas que faltan en el spec

| Hallazgo | Dónde entra en el spec | Hoy dice | Texto propuesto |
|---|---|---|---|
| H-02 | Cabecera (revisión r4) | «implementación no iniciada» | Estado actual: V0 a V5 integradas en `main`; remitir a `docs/status.md` para el detalle y no repetir fechas en el spec |
| H-05 | Decisiones (junto a D-25) | D-26 y D-27 solo están en `docs/decisions.md` | Copiar D-26 y D-27 con su motivo y sus secciones (§4.3, §7.2, §8.2), tal como están en el índice |
| H-14 | §5.1 (modelo) | `Settings.sellerMaxDiscountPct`; línea de evento `PER_PERSON` | `sellerMaxDiscountBps` (puntos base); `EventLineKind`: `BASE`, `PACKAGE`, `SERVICE`, `DISCOUNT`. Quitar `PER_PERSON` o marcarlo como no implementado |
| H-22 | §3.2 y D-14 | un apartado vencido no expira si existe algún `Payment POSTED` | no expira si el dinero **neto** cobrado es mayor a cero; con todos los abonos anulados o devueltos vuelve a expirar solo (V3, decisión 2) |
| H-27 | §3.4, tabla «Registrar pago» | no lista Cancelado | Un evento Cancelado admite abonos solo de P/A, hasta el cargo por cancelación pendiente, y no confirma nada (V3, decisión 3) |
| H-28 | §3.4 y §7.2 (Registrar abono) | «fecha efectiva (default hoy)» | Anticipo fijo topado al contratado; con contratado 0 ningún abono confirma. Fecha efectiva: hoy para V; hoy o un día pasado (a las 12:00 locales) para P/A; nunca futura. La liquidación solo avisa (V3, decisiones 5, 6 y 7) |
| H-35 | §3.6 y §5.6 | los asientos de comisión no se condicionan | Los asientos se escriben siempre, aunque el módulo Comisiones esté apagado (V3, decisión 1) |
| H-29 | §8.2 y §4.3 | wa.me con adjunto a mano; sin estados permitidos por documento | Plantillas fijas sin editor; contrato automático encendido por defecto (O-02 se cierra); folio `C-000123` (O-04 se cierra); recibo y contrato se emiten con Documentos apagado; un recibo original por pago re-emitible en V6; scope `document.reissue`. «Compartir» abre la hoja nativa con el PDF y deja wa.me como respaldo. El contrato manual solo en Confirmado o Realizado; el estado de cuenta en cualquier estado menos Borrador (V4, decisiones 1, 3, 4, 5, 6, 8, 9, 10 y 11) |
| H-30 | D-24 y §2.1 | no clasifica las citas; el worker no programa colas de un módulo apagado | Las citas son núcleo. Apagar Notificaciones oculta Mensajes y Plantillas y no genera avisos; los trabajos `reminders.*` quedan programados y sin efecto, con motivo de cancelación `MODULE_DISABLED` (V5, decisiones 3 y 7) |
| H-31 | §8.1 | plantilla deshabilitada: `FAILED` y `CANCELLED` a la vez | `CANCELLED(TEMPLATE_DISABLED)`. Cerrar la cita cancela los avisos pendientes con `APPOINTMENT_CLOSED`. El reintento manual no aplica la tolerancia de avisos tardíos (V5, decisiones 5, 6 y 8) |
| H-32 | §4.3 y §7.2 | no menciona el teléfono del usuario | El Propietario edita el teléfono de cada usuario en Configuración → Equipo; sin él los avisos al personal fallan (V5, decisión 12) |
| H-33 | §8.1 y §5.5 | plantillas versionadas; panel del proveedor simulado; sin variables de respaldo | Plantillas editables en su sitio, sin versiones; sin panel de inspección; variables con texto de respaldo y variable desconocida rechazada al guardar; ocho scopes de idempotencia nuevos (V5, decisiones 9, 10, 13 y 15) |

## B. Pantallas del spec que se acepta que son distintas (solo H-07, H-24 y H-25)

| Hallazgo | Dónde entra en el spec | Hoy dice | Texto propuesto |
|---|---|---|---|
| H-07 | §7 (Captura rápida) | tras guardar: «Completar», «Apartar ahora» y «Apartar y abonar» | tras guardar: «Completar»; apartar y abonar se hacen desde el detalle del evento |
| H-24 | §7.2 (Calendario) | chips de texto, filtro por estado, mes por defecto | puntos de color con leyenda y descripción de texto; filtro por salón; el parámetro `?mes=` cambia de mes (los botones de mes quedan como mejora futura) |
| H-25 | §4.3 | P y A «cambian unitarios» de líneas | las líneas guardadas no se editan: se quitan y se vuelven a agregar |

Los otros hallazgos del grupo B (H-06, H-12, H-15, H-16, H-17, H-23 y H-34) no cambian el spec: piden construir las pantallas. No entran en este parche.

## C. Arquitectura: el spec se ajusta a lo que hay

| Hallazgo | Dónde entra en el spec | Hoy dice | Texto propuesto |
|---|---|---|---|
| H-09 | §6.4 y `AGENTS.md` | Server Action = `parse(Zod) → requireCtx() → usecase` | La acción llama a `requireCtx()` y delega; la validación con Zod vive en el caso de uso o en el servicio. Las mutaciones de un solo módulo pueden ir directo al `service.ts` del módulo, que abre su propia transacción |
| H-10 | §6.3 | un servicio escribe solo sus tablas; fronteras con `import/no-cycle` y lista blanca | `event_lines` la escriben los casos de uso. `events` y `company.timeZoneLockedAt` pueden cambiar desde casos de uso con escritura condicional. Las fronteras entre módulos se verifican por revisión; no hay regla de lint (quedan como mejora futura) |
| H-11 | §10 | `verify-restore` revisa migración, `contentHash`, login y lectura de un evento; existe `post-restore`; los comandos autorizan su acción | `verify-restore` revisa migraciones terminadas, conteos y las filas de empresa y configuración; `post-restore` queda para V9; los comandos del operador no usan `authorize` |
| H-13 | §6.1 y §10 | imagen con Next `standalone` y `worker.js` con `tsup` | la imagen arranca con `pnpm start`; el worker y el CLI corren con `tsx` desde `src`; compilar la imagen queda para V9 |

`AGENTS.md` repite la regla de H-09 en «Arquitectura que no se negocia». Si se aprueba el cambio, ese renglón se ajusta con el mismo texto en el mismo commit.

## D. Nombres (solo H-08 y H-19)

| Hallazgo | Dónde entra en el spec | Texto propuesto |
|---|---|---|
| H-08 | §7.2 y glosario | El calendario agrupa Borrador y Cotizado bajo el rótulo «Interés» |
| H-19 | D-25 y §7.1 | «Esquema claro/oscuro» (cambia fondos, textos y bordes de toda la interfaz), no solo «menú claro/oscuro» |

## Qué NO cambia

Nada del código. Los hallazgos de pantallas y textos del grupo D, las pruebas del grupo F y los candados de operación del grupo E se atienden en una entrega aparte (ver la columna «Decisión» de los hallazgos).
