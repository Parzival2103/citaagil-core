# Eventos y cotizaciones

> Estado: Disponible (V1, V2, V3) · Revisado: 2026-10-21 contra `31bb76f` · Fuente: spec §3.1, §3.2, §4.3, §5.6, §7.2, D-04, D-08, D-19, D-20, D-26

## Qué resuelve

Una reserva empieza con tres datos: quién es el cliente, en qué salón y qué fecha le interesa. Esa captura rápida guarda un borrador que todavía no aparta la fecha. Después se arma el precio con paquetes, servicios y, si hace falta, un descuento. Cada renglón conserva el importe que tenía al agregarse, así que un cambio posterior en el catálogo no mueve lo que ya se cotizó. Esta página explica el borrador y la cotización; apartar la fecha, confirmarla y cancelarla se explica en [Calendario y disponibilidad](calendario-y-disponibilidad.md).

## Quién puede hacerlo

| Acción                                                                     | Propietario                      | Administrador      | Vendedor                                                                                            |
| -------------------------------------------------------------------------- | -------------------------------- | ------------------ | --------------------------------------------------------------------------------------------------- |
| Abrir un evento y ver su precio e historial                                | Sí                               | Sí, en sus salones | Sí, en sus salones                                                                                  |
| Crear un borrador (captura rápida)                                         | Sí                               | Sí, en sus salones | Sí, en sus salones                                                                                  |
| Editar asistentes y notas; la fecha de interés solo en borrador o cotizado | Sí                               | Sí, en sus salones | Sí, en sus salones                                                                                  |
| Editar el tipo de evento                                                   | Sí                               | Sí, en sus salones | Sí, salvo con el evento confirmado                                                                  |
| Agregar un paquete o servicio del catálogo                                 | Sí                               | Sí, en sus salones | Sí, en sus salones                                                                                  |
| Agregar una línea de importe libre                                         | Sí                               | Sí, en sus salones | No                                                                                                  |
| Agregar un descuento                                                       | Sí, sin tope                     | Sí, sin tope       | Sí, hasta su tope (hoy 0 %)                                                                         |
| Quitar una línea                                                           | Sí                               | Sí, en sus salones | Sí, salvo importes libres, líneas con abonos o con el evento confirmado (ver EVT-RN-12 y EVT-RN-14) |
| Cambiar el vendedor del evento                                             | Sí                               | Sí, en sus salones | No                                                                                                  |
| Editar el catálogo de paquetes y servicios                                 | Sí (sin pantalla, ver EVT-RN-08) | No                 | No                                                                                                  |

Detalle por estado: [matriz de permisos de QA](../qa/permisos.md) · spec §4.3.

## Estados y cambios de estado

Esta página cubre el primer tramo del estado de la reserva: de borrador a cotizado. Los demás estados (apartado, confirmado, vencido, cancelado y realizado) están en el diagrama completo de [Calendario y disponibilidad](calendario-y-disponibilidad.md#estados-y-cambios-de-estado).

```mermaid
stateDiagram-v2
    [*] --> Borrador : captura rapida
    Borrador --> Cotizado : primera linea con importe positivo
    Cotizado --> Cotizado : se agregan o se quitan lineas
    Borrador --> Apartado : Apartar
    Cotizado --> Apartado : Apartar
```

| Desde    | Hacia    | Quién   | Qué lo dispara                                                                                                                          |
| -------- | -------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| (alta)   | Borrador | P, A, V | «Guardar borrador» en la hoja «Nueva reserva» del calendario, o «Nueva reserva» en la ficha del cliente.                                |
| Borrador | Cotizado | P, A, V | Se guarda la primera línea de precio con importe mayor a cero («Agregar línea»). Una línea de descuento sola no cuenta (ver EVT-RN-10). |
| Cotizado | Cotizado | P, A, V | Se agregan o se quitan líneas. Quitar todas las líneas no devuelve el evento a borrador (ver EVT-RN-07).                                |

## Reglas

- **EVT-RN-01** Si se guarda la hoja «Nueva reserva», el sistema crea un borrador que **no** aparta la fecha ni ocupa el calendario. La persona ve «Guardado como borrador» y «La fecha no está apartada.»; antes de guardar, el formulario ya lo avisa con «Al guardar queda como borrador. La fecha no queda apartada.». El botón «Completar» lleva al detalle del evento. Un borrador aparece en el calendario como «Interés», no como ocupación. Fuente: spec §3.2, §7.2, D-04.
- **EVT-RN-02** ⚠ difiere del spec. Tras guardar, la hoja ofrece solo «Completar». Las acciones «Apartar ahora» y «Apartar y abonar» que el spec prevé en ese momento se hacen desde el detalle del evento. Ver H-07. Fuente: spec §7.2.
- **EVT-RN-03** La captura pide nombre (de 2 a 120 caracteres), teléfono de 10 dígitos seguidos, por ejemplo `5500000000` («Teléfono a 10 dígitos» si no cumple) y fecha de interés. Si la persona tiene un solo salón, se usa ese; con más de uno la hoja deja uno preseleccionado; «Elige un salón» solo sale si el servidor recibe la captura sin salón. Un salón archivado o que no existe responde «Salón no encontrado», y uno fuera del alcance de la persona, «Este salón está fuera de tu alcance». Una fecha que no existe en el calendario, como 31 de febrero, se rechaza con «Fecha inválida». Si el teléfono ya pertenece a otro cliente, se aplica el aviso de [Clientes](clientes.md) (CLI-RN-04). Fuente: spec §3.2, §4.2, §7.2, D-02.
- **EVT-RN-04** Quien crea el borrador queda como vendedor del evento, y la tasa de comisión de ese usuario se copia al evento en ese momento. La tasa del evento no se edita desde ninguna pantalla. Fuente: spec §3.2, §5.2 (I-07), D-19.
- **EVT-RN-05** Un evento se ve solo con alcance sobre su salón. Si un Administrador o un Vendedor abre la dirección de un evento de un salón que no tiene asignado, la página responde como no encontrada y no revela nada del evento. La lista del calendario, la agenda y el historial del cliente se filtran igual. Fuente: spec §4.1, §4.2, D-20, CA-1. Ver ACC-RN-04.
- **EVT-RN-06** Al abrir un evento la persona ve una cabecera con la fecha con día de la semana, el nombre del cliente, el salón, el vendedor y una insignia de estado con texto («Borrador», «Cotizado», «Apartado», «Confirmado», «Realizado», «Cancelado» o «Vencido»), además de Contratado, Cobrado, Pendiente y Saldo a favor. Debajo hay pestañas: Datos, Precio, Pagos, Documentos (en Plus y Max; en Starter no está) e Historial. Fuente: spec §7.2, D-24, D-25. Ver DCM-RN-17.
- **EVT-RN-07** Si en un borrador se guarda una línea de precio con importe mayor a cero, el evento pasa a Cotizado. Quitar líneas después no lo regresa a borrador, aunque no quede ninguna. Un cliente en etapa Contactado pasa solo a Cotizado (ver CLI-RN-07 y H-18). Quitar una línea no la borra: queda anulada, deja de contar en el contratado y el Historial registra «Línea quitada». Fuente: spec §3.2, §5.2 (I-10).
- **EVT-RN-08** ⚠ difiere del spec. Solo el Propietario edita el catálogo de paquetes y servicios, pero en `main` no hay pantalla para hacerlo: el catálogo solo se puede llenar por el servicio. Mientras esté vacío, la pestaña Precio dice «El catálogo aún no tiene precios.» y solo se podrían cotizar importes libres (Propietario y Administrador). Un paquete o servicio archivado ya no se puede cotizar y dice «Paquete no encontrado» o «Servicio no encontrado». Ver H-12. Fuente: spec §4.2, §4.3, D-20.
- **EVT-RN-09** Cada línea de precio guarda su propio nombre, cantidad, importe unitario e importe total (precio por cantidad; la cantidad va de 1 a 10 000). Los paquetes y servicios toman el precio vigente del catálogo en el momento de agregarlos. Si después el Propietario cambia el precio del paquete, las reservas ya cotizadas no cambian. Si el precio se cambia justo mientras se agrega la línea, la línea toma el precio con que quede ese cambio. «Contratado» es la suma de las líneas que no se han quitado. Fuente: spec §3.2, §5.2 (I-06), D-08.
- **EVT-RN-10** Un descuento es una línea con importe negativo y una descripción obligatoria que explica el motivo. Si el importe no es negativo, dice «El descuento debe ser negativo». El total contratado nunca queda por debajo de cero, quien lo intente sea quien sea: «El total contratado no puede quedar negativo». Por eso un descuento solo, sin una línea positiva, no cotiza un borrador. Fuente: spec §3.2, §5.6, D-08.
- **EVT-RN-11** En Plus y Max el Vendedor cotiza solo con el catálogo: elige «Paquete del catálogo» o «Servicio del catálogo», con su cantidad. No ve «Importe libre» (que es del Propietario y del Administrador) y, si lo intentara por otra vía, el servidor responde «No tienes permiso para esta acción». Un descuento del Vendedor no puede superar su tope, que es un porcentaje de la suma de las líneas positivas; hoy el tope es 0 %, así que no puede dar descuentos y ve «El descuento excede el máximo permitido para tu rol». El tope cuenta también los descuentos que ya había guardado. El Propietario y el Administrador no tienen tope. El tope no se cambia desde ninguna pantalla (ver H-06 y CFG-RN-12). En Starter el precio es un solo renglón «Precio del evento»: el Vendedor puede guardarlo, y no hay segundo renglón, ni catálogo, ni descuento. Fuente: spec §4.3, D-20, D-24.
- **EVT-RN-12** Quitar una línea sigue las mismas reglas que agregar, con estos cuidados. El Vendedor no puede quitar una línea de importe libre («Solo un administrador puede quitar una línea de importe libre»), ni la línea positiva que sostiene un descuento si eso deja su descuento por encima de su tope («Quitar esta línea dejaría un descuento mayor al que tu rol permite; pide ayuda a un administrador»). Nadie puede quitar una línea si el total contratado queda negativo: «Quitar esta línea dejaría el total contratado en negativo; quita antes el descuento». Fuente: spec §4.3, §5.6, D-20.
- **EVT-RN-13** Qué se puede cambiar del precio depende del estado y de si ya hay dinero cobrado. Borrador, cotizado y apartado sin abonos: Propietario, Administrador y Vendedor agregan y quitan líneas sin dar motivo. Apartado con abonos y confirmado: Propietario y Administrador cambian el precio, y deben escribir un «Motivo del cambio» que queda en el historial («Escribe el motivo del cambio» si falta). Realizado, cancelado y vencido: nadie cambia el precio, y la pestaña Precio dice «El evento ya no admite cambios de precio en este estado». Fuente: spec §4.3, §5.2 (I-10).
- **EVT-RN-14** Con dinero ya cobrado, el Vendedor sigue pudiendo agregar un paquete o servicio del catálogo a precio de catálogo, sin motivo, pero no quitar líneas: la pestaña Precio le dice «Puedes agregar paquetes y servicios del catálogo. Quitar una línea la hace un administrador, con motivo.». Si intenta un descuento o un importe libre, el servidor responde «Con abonos solo puedes agregar paquetes y servicios del catálogo.». Con el evento confirmado y sin abonos (por excepción), el precio queda cerrado para el Vendedor: «Solo un administrador cambia el precio.». Fuente: spec §4.3, D-26.
- **EVT-RN-15** Agregar o quitar una línea puede reintentarse sin duplicarse. Si falla la red y la persona vuelve a pulsar el botón, el sistema reutiliza la misma clave de operación y registra una sola línea; la clave se conserva mientras la operación falle y se renueva cuando termina bien. Fuente: spec §5.5, I-11.
- **EVT-RN-16** Cada cambio de un evento espera a que termine el que otra persona esté haciendo sobre el mismo evento y revisa el estado ya actualizado. Si alguien aparta la fecha mientras otra persona cotiza, la línea se guarda y el evento sigue apartado: no regresa a cotizado. Si alguien aparta la fecha mientras otra persona guarda una fecha de interés nueva en Datos, el guardado falla y la fecha no se mueve. Fuente: spec §5.4; correcciones de V2 (C-1).
- **EVT-RN-17** ⚠ difiere del spec. Una línea ya guardada no se edita: para cambiar un importe se quita la línea y se agrega otra. El spec da al Propietario y al Administrador la acción de cambiar importes unitarios. Ver H-25. Fuente: spec §4.3.
- **EVT-RN-18** La pestaña Datos permite capturar asistentes (de 0 a 100 000), tipo de evento (texto libre de hasta 60 caracteres) y notas (hasta 4 000 caracteres), y mientras el evento es borrador o cotizado también la fecha de interés. Con el evento apartado o confirmado, la fecha y el horario ya no se cambian aquí: se cambian con «Reprogramar» y, si se intenta por otra vía, dice «La fecha y el horario se cambian con «Reprogramar»». Con el evento confirmado, el Vendedor cambia asistentes y notas pero no el tipo («En un evento confirmado solo puedes cambiar asistentes y notas»). En realizado, cancelado y vencido, los datos se muestran sin formulario. Fuente: spec §4.3, §5.2 (I-02b).
- **EVT-RN-19** ⚠ difiere del spec. La pestaña Datos, cuando ya no se puede editar, explica «Los datos se editan mientras el evento es borrador o cotización. Para cambiar fecha u horario de un apartado o confirmado se usa Reprogramar.». El texto es incompleto: en apartado y confirmado sí se editan asistentes, tipo y notas. Ver H-26. Fuente: spec §4.3.
- **EVT-RN-20** Cambiar el vendedor del evento es cosa del Propietario y del Administrador (el Vendedor no ve el formulario «Cambiar vendedor»). Se puede mientras el evento sigue vivo: borrador, cotizado, apartado y confirmado. Se elige a un usuario de la lista y se escribe un motivo (de 3 a 500 caracteres). La lista incluye a los propietarios y a quienes tienen asignado el salón del evento; un usuario archivado no aparece. Si se elige al mismo vendedor que ya tiene el evento, dice «Ese vendedor ya tiene asignado el evento» y no cambia nada. Si el sistema recibe a un vendedor sin ese salón, dice «Ese vendedor no tiene asignado el salón del evento». En realizado, cancelado o vencido dice «El evento ya no admite cambio de vendedor en este estado». Fuente: spec §4.3, D-05, D-19.
- **EVT-RN-21** Al cambiar de vendedor, la tasa de comisión del evento pasa a ser la del vendedor nuevo; no hay forma de editarla a mano. Cambiar al mismo vendedor nunca reescribe la tasa. La comisión de abonos que ya se registraron conserva el vendedor y la tasa con que se registró. Fuente: spec §5.2 (I-07), D-19, CA-12.
- **EVT-RN-22** ⚠ difiere del spec. La pestaña Historial lista, en orden, lo que pasó con el evento: quién, cuándo y el motivo cuando lo hubo, con textos como «Creado como borrador», «Línea agregada», «Línea quitada», «Datos actualizados» y «Vendedor cambiado». Lo ve quien puede abrir el evento; no hace falta ser Propietario. Si no hay hechos dice «Sin hechos registrados.». El spec da la consulta de Auditoría solo al Propietario (§4.3). Ver H-39. Fuente: spec §5.2 (I-09), §7.2.

## Límites actuales

- **Catálogo**: solo nombre y precio, sin categorías, variantes ni imágenes, y sin pantalla para editarlo (H-12).
- **Tipo de línea por persona** (`PER_PERSON`): el spec la nombra; el sistema no la tiene (H-14). Por eso la regla del spec para el Vendedor con el evento confirmado «solo comentarios y asistentes si no hay línea por persona» hoy se cumple siempre.
- **Descuento máximo del Vendedor**, horas del apartado y demás políticas: valores fijos sin pantalla (H-06).
- **Fecha de interés pasada**: ninguna pantalla impide capturar una fecha anterior a hoy.
- **Editar una línea**: no existe; se quita y se agrega (H-25).
- **Citas comerciales** y su relación con el evento: En construcción (V5), fuera de esta página.

## Dónde se ve

- Captura rápida: Calendario (`/calendario`), «Nueva reserva» en la hoja del día. También «Nueva reserva» en la ficha del cliente (`/clientes/[id]`).
- Detalle del evento: `/eventos/[id]`, con las pestañas Datos (formulario «Guardar datos»), Precio («Agregar línea», «Quitar») e Historial. «Cambiar vendedor» y «Cancelar evento» están en la pestaña «Acciones», que solo ven el Propietario y el Administrador y solo en Borrador, Cotizado, Apartado o Confirmado.
- Menú inferior (móvil) o lateral (escritorio): Calendario.

## Referencias

- Spec del producto §3.1, §3.2, §4.1, §4.2, §4.3, §5.2, §5.4, §5.5, §5.6, §7.2; decisiones D-02, D-04, D-08, D-19, D-20, D-24, D-25 y D-26 (en [docs/decisions.md](../decisions.md)); criterios CA-1 y CA-12.
- Alcance de las entregas: [V1 clientes y calendario](../superpowers/plans/2026-10-14-v1-clientes-calendario-scope.md), [V2 ocupación y apartados](../superpowers/plans/2026-10-14-v2-ocupacion-apartados-scope.md), [correcciones de V2](../superpowers/plans/2026-10-16-v2-correcciones-scope.md) y [V3 pagos y saldo](../superpowers/plans/2026-10-16-v3-pagos-saldo-scope.md).
- Pruebas por regla:
  - EVT-RN-01 a EVT-RN-04: `tests/db/quick-capture.test.ts`, `tests/e2e/quick-capture.spec.ts`.
  - EVT-RN-05: `tests/db/ca1-isolation.test.ts`, `tests/db/events-queries.test.ts`.
  - EVT-RN-07 a EVT-RN-12: `tests/db/quote-event-line.test.ts`.
  - EVT-RN-13 y EVT-RN-14: `tests/db/line-changes.test.ts`, `tests/unit/movements.test.ts`.
  - EVT-RN-15 y EVT-RN-16: `tests/db/line-idempotency.test.ts`, `tests/db/v1-mutations-lock.test.ts`.
  - EVT-RN-18: `tests/db/events-service.test.ts`, `tests/unit/non-monetary.test.ts`.
  - EVT-RN-20 y EVT-RN-21: `tests/db/events-service.test.ts`, `tests/unit/event-detail-seller-change.test.ts`.
  - EVT-RN-06, EVT-RN-08, EVT-RN-19 y EVT-RN-22: sin prueba automática propia; QA las cubrirá.
