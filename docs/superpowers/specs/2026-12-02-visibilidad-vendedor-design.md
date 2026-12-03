# Visibilidad del vendedor — diseño

**Estado:** aprobado por el usuario el 2026-12-02 · 2026-12-02 · contrastado con `main` en `28aef42`.
**Versión:** sin migración y sin variable de entorno. El número lo fija el cierre de la entrega.
**Relacionados:** `2026-10-12-cita-agil-single-tenant-design.md` §4.2 y §4.3 (este diseño los parchea), `docs/funciones/eventos-y-cotizaciones.md`, `docs/funciones/citas.md`, `docs/qa/permisos.md`.

## 1. Problema y objetivo

Hoy el alcance del vendedor es el salón. Si dos vendedores tienen el mismo salón, cualquiera de los dos abre, edita, cotiza, aparta, cobra y emite documentos de los eventos de ese salón, sean suyos o de un compañero. Cada evento ya guarda un vendedor asignado. La cita sí distingue «propia» de «de otro»; el evento no.

Objetivo: el detalle completo de un evento o de una cita queda para el propietario, el administrador del salón y el vendedor asignado. Otro vendedor del mismo salón solo ve una fila de ocupación.

## 2. Decisiones tomadas con el usuario (2026-12-02)

| # | Decisión |
|---|---|
| D-1 | El detalle completo lo ven el propietario (todos los salones), el administrador (sus salones) y el vendedor asignado a ese evento o a esa cita. |
| D-2 | Otro vendedor del mismo salón ve una fila, en cualquier estado: borrador, cotizado, apartado, confirmado, realizado, vencido o cancelado. |
| D-3 | La fila del evento lleva salón, fecha, horario, estado y nombre del vendedor. La de la cita lleva fecha, hora, salón si hay, estado y nombre del vendedor. Sin cliente, tipo, notas, asistentes, precio, abonos ni documentos. |
| D-4 | Esa fila aparece en el calendario, en Inicio y en la ficha del cliente. Abrir la dirección muestra solo esos datos, sin pestañas y sin acciones. |
| D-5 | En la ficha del cliente, Pagos lista solo abonos de eventos con detalle completo. Un PDF, un recibo o un comprobante de un evento ajeno responde como si no existiera. |
| D-6 | Si el propietario o el administrador cambian el vendedor, el detalle pasa al vendedor nuevo. El anterior se queda con la fila. |
| D-7 | Una cita sin salón sigue la regla actual de quién puede verla (quien comparte salón con ese vendedor, y el propietario). Entre ellos, el detalle completo es solo del vendedor asignado. |
| D-8 | La decisión vive en el servidor. Cada lectura devuelve o el detalle completo o la fila. La pantalla no es la que esconde los datos. |
| D-9 | Para el propietario, el administrador y el vendedor asignado, el calendario sigue como hoy: vencido y cancelado no se pintan ahí. Esos estados sí aparecen como fila para el otro vendedor. |

## 3. Alcance

**Entra:** la clasificación completo / fila / nada; las lecturas del calendario, de Inicio, de la ficha del cliente y de la dirección del evento y de la cita; el rechazo de las mutaciones de un evento ajeno; Pagos, PDF, recibo y comprobante; el parche de §4.2 y §4.3; las pruebas de este documento.

**No entra:** cambiar quién ve la ficha del cliente (el cliente sigue visible para todo usuario activo); Reportes; Cobros; Comisiones; Mensajes de WhatsApp; la página pública; avisos al grupo; un buscador nuevo.

## 4. Regla

Tres resultados, calculados en el servidor para la persona que pregunta:

| Resultado | Cuándo |
|---|---|
| Completo | Propietario con el salón en alcance (todos). Administrador con el salón en alcance. Vendedor si `sellerId` es el suyo y el salón está en su alcance. En una cita sin salón, el alcance es el de hoy (D-7). |
| Fila | Vendedor con el salón en alcance cuyo `sellerId` es otro. |
| Nada | Salón fuera de alcance, o cita sin salón que hoy ya está fuera de alcance. La respuesta no dice si el registro existe. |

El actor de sistema no pasa por esta regla: el worker, la importación y la siembra siguen leyendo y escribiendo como hoy.

Un evento sin `sellerId` no se produce al crear. Si la fila viniera vacía, solo el propietario y el administrador tienen el detalle completo; el vendedor del salón ve la fila.

## 5. Dónde vive

Una función junto a las consultas, del mismo estilo que `src/modules/appointments/access.ts`.

- Eventos: `src/modules/events/visibility.ts`. Clasifica con el rol, el alcance del salón y `sellerId`.
- Citas: la misma clasificación se agrega en `src/modules/appointments/access.ts`. `assertAppointmentAccess` sigue impidiendo que un vendedor edite la cita de otro.

Las consultas devuelven una unión. La variante fila no tiene campos de cliente, teléfono, notas, precio ni abonos. La página no puede leerlos porque no vienen en el resultado. El mapeo ocurre dentro del módulo, antes de salir.

Lecturas que pasan por esa unión:

- `eventsQueries.listOnDate`, `listByMonth`, `listAgenda` y `getDetailInScope`.
- El historial, las líneas, los abonos y los documentos de un evento. Con resultado fila, esas listas no salen.
- `customersQueries.getWithEventsInScope`.
- `paymentsQueries.listForCustomer` (solo abonos de eventos con detalle completo).
- `appointmentsQueries.listRange`, `upcoming`, `forCustomer` y `getForView`.
- `openDocument` y `openPaymentProof`.

Para el vendedor, el calendario y Inicio conservan el filtro de estados de hoy en sus propios eventos, y las mismas fechas que ya consultan. Los de un compañero entran además en vencido y cancelado, como fila, dentro de esas fechas (D-9). La ficha del cliente ya lista todos los estados: los ajenos salen como fila.

`appointmentScopeWhere` hoy deja al vendedor solo con sus citas. La lista pasa a incluir las citas de compañeros que ya están en su alcance, y el presentador las reduce a fila. El filtro de Mensajes no se ensancha: esas consultas exigen `message.manage`, que el vendedor no tiene, y siguen usando el alcance de hoy.

Toda mutación de un evento ya guardado, después de comprobar el salón, llama a la misma clasificación. El actor de sistema, el propietario y el administrador pasan. El vendedor pasa solo si él es el asignado. Cubre datos, precio, apartado, abono, emisión de documento, reprogramar y cancelar. Crear un borrador no cambia: quien lo crea queda como vendedor, como hoy.

## 6. Qué se pinta

Donde hoy el título es el nombre del cliente (calendario, hoja del día, Inicio), la fila usa el nombre del vendedor. La línea de detalle sigue con el estado y el salón, y el horario cuando existe.

En la ficha del cliente la fila no repite el nombre del cliente. El evento ajeno muestra fecha, horario si existe, estado, salón y vendedor. La cita ajena muestra fecha, hora, salón si hay, estado y vendedor. Abrir esa fila lleva a la página reducida.

La página reducida no tiene pestañas ni botones de cambio. El vendedor asignado, el administrador y el propietario siguen en la página de hoy, con las acciones que su rol ya tiene. En un confirmado, el vendedor asignado sigue limitado a asistentes y notas.

«Registrar pago» en una ficha sin abonos solo enlaza un evento con detalle completo. Si no hay ninguno, el botón lleva a «Nueva reserva» y no abre un evento ajeno.

## 7. Respuestas

- Nada: la misma respuesta de hoy cuando el salón está fuera de alcance. No se revela el registro.
- Abrir la dirección de un evento o una cita ajenos: la página de la fila.
- Mutar un evento ajeno: `ForbiddenError`, con el texto ya existente «No tienes permiso para esta acción». No se escribe nada.
- PDF o recibo ajeno: `NotFoundError('Documento')`, «Documento no encontrado».
- Comprobante ajeno: `NotFoundError('Comprobante')`, «Comprobante no encontrado».
- Esas dos frases son las que ya usa un archivo que no existe.

Reportes, Cobros y Comisiones no cambian. El vendedor no entra a Reportes ni a Cobros.

## 8. Parche al spec

Al implementar, y con este documento aprobado, se parchea el spec §4.2 y §4.3:

- El vendedor ve el detalle completo solo de los eventos y citas cuyo `sellerId` es el suyo.
- En el mismo salón, el evento o la cita de otro vendedor es la fila de D-3, en cualquier estado (D-2, D-9).
- Las filas de §4.3 en las que el vendedor edita, cotiza, aparta, abona o emite quedan limitadas al evento asignado. El administrador y el propietario no cambian.
- La fila «Citas de otros vendedores» sigue sin edición para el vendedor, y suma la fila de solo lectura.

`docs/funciones/eventos-y-cotizaciones.md`, `docs/funciones/citas.md` y `docs/qa/permisos.md` se actualizan en la misma entrega para citar el spec y no copiar esta regla en otro sitio.

## 9. Pruebas

Sin base de datos: la clasificación devuelve completo, fila o nada para propietario, administrador dentro y fuera del salón, vendedor asignado, vendedor compañero del mismo salón, vendedor de otro salón y cita sin salón.

Con PostgreSQL, dos vendedores del mismo salón:

- El compañero no recibe cliente, notas, precio ni abonos en el calendario, en Inicio ni en la ficha.
- La dirección del evento y de la cita abre la fila, sin pestañas.
- Un guardado del evento ajeno responde «No tienes permiso para esta acción» y no persiste.
- El PDF responde «Documento no encontrado» y el comprobante «Comprobante no encontrado».
- Pagos de la ficha no lista abonos del evento ajeno.
- El vendedor asignado, el administrador y el propietario siguen con el detalle completo.
- Al cambiar el vendedor, el detalle pasa al nuevo y el anterior se queda con la fila.
- Una cita del compañero aparece como fila y no se puede editar.
- Un vencido o un cancelado ajeno aparece como fila en el calendario, en Inicio y en la ficha. Para el vendedor asignado, ese estado sigue fuera del calendario y de Inicio.
