# Clientes

> Estado: Disponible (V1, V2; CLI-RN-12: En construcción, importador) · Revisado: 2026-11-23 contra `bc01dc0` · Fuente: spec §2.1, §3.3, §4.2, §4.3, §7.2 (Clientes), D-02, D-13, D-20

## Qué resuelve

Cada persona que quiere rentar un salón se guarda una sola vez, aunque haga varias reservas, y todo el equipo la encuentra por nombre o por teléfono. Si alguien intenta dar de alta a un cliente con un teléfono que ya existe, el sistema avisa antes de crear un duplicado. Desde la ficha del cliente se ven sus eventos y sus abonos, y se arranca una reserva nueva.

## Quién puede hacerlo

| Acción                                           | Propietario | Administrador               | Vendedor                                                                   |
| ------------------------------------------------ | ----------- | --------------------------- | -------------------------------------------------------------------------- |
| Buscar clientes y abrir su ficha                 | Sí          | Sí                          | Sí                                                                         |
| Dar de alta un cliente                           | Sí          | Sí                          | Sí                                                                         |
| Editar un cliente y su etapa                     | Sí          | Sí                          | No                                                                         |
| Archivar un cliente                              | Sí          | Sí                          | No                                                                         |
| Crear una reserva (borrador) desde la ficha      | Sí          | Sí, en sus salones          | Sí, en sus salones                                                         |
| Ver los eventos y abonos del cliente en la ficha | Sí, todos   | Sí, solo los de sus salones | Evento propio con detalle y sus abonos; el de un compañero, fila sin abono |

Detalle por estado: [matriz de permisos de QA](../qa/permisos.md) · spec §4.3.

## Estados y cambios de estado

La etapa comercial es el seguimiento de ventas del cliente. Es independiente del estado de sus reservas y de lo que debe: cambiarla a mano no mueve a las otras. El sistema la mueve solo en tres casos: al cotizar, al registrar un abono y al cancelar un evento (CLI-RN-07).

```mermaid
stateDiagram-v2
    [*] --> Contactado
    Contactado --> Cotizado
    Cotizado --> Ganado
    Contactado --> Ganado
    Ganado --> Perdido
    Cotizado --> Perdido
```

El diagrama muestra el recorrido habitual; a mano, el Propietario y el Administrador pueden elegir cualquier etapa.

| Desde           | Hacia          | Quién   | Qué lo dispara                                                                                                                            |
| --------------- | -------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| (alta)          | Contactado     | P, A, V | Se da de alta al cliente.                                                                                                                 |
| Cualquier etapa | Cualquier otra | P, A    | La persona la elige a mano en «Etapa» de la ficha y pulsa «Guardar cambios». El Vendedor no.                                              |
| Contactado      | Cotizado       | Sistema | La primera línea de precio de una reserva en borrador del cliente (ver CLI-RN-07). Una etapa más avanzada no cambia.                      |
| Cualquier etapa | Ganado         | Sistema | Se registra un abono en cualquier reserva del cliente, con cualquier método, también una transferencia pendiente de revisión (CLI-RN-07). |
| Cualquier etapa | Perdido        | Sistema | Se cancela una reserva del cliente y no le queda otra reserva viva con un abono que cuente (CLI-RN-07).                                   |

## Reglas

- **CLI-RN-01** Cualquier usuario activo (Propietario, Administrador o Vendedor) da de alta a un cliente con nombre y teléfono; el origen es opcional. El nombre pide de 2 a 120 caracteres. El teléfono es de México y se puede escribir con máscara, como `(664) 123-4567`, con lada (`52` o `+52`), con `01` o con `521`; siempre queda guardado en 10 dígitos, por ejemplo `6641234567`, y al salir del campo se muestra con máscara. Un `+1` u otro largo se rechaza con «Teléfono a 10 dígitos». Al terminar, un aviso al centro de la pantalla dice «Cliente creado.» y se va solo a los 4 segundos. La etapa inicial es Contactado. Fuente: spec §2.1, §4.3, D-13.
- **CLI-RN-02** Un cliente no pertenece a un salón: es compartido, y todo usuario activo lo busca y abre su ficha, aunque no tenga salones asignados. Lo que se filtra por salón es su historial (CLI-RN-10). Fuente: spec §4.2, D-02, D-20.
- **CLI-RN-03** La búsqueda de Clientes acepta una parte del nombre o del teléfono, sin distinguir mayúsculas de minúsculas, y muestra hasta 50 clientes ordenados por nombre. Sin texto muestra los primeros 50. Si nadie coincide, dice «Sin clientes que coincidan.». Los clientes archivados no aparecen. Fuente: spec §7.2.
- **CLI-RN-04** Si el teléfono que se escribe ya pertenece a otro cliente, el sistema avisa antes de crear un duplicado. Al completar un teléfono válido, y sin pulsar nada, aparece «Ya existe un cliente con este teléfono:» con el nombre y el teléfono de cada coincidencia y el enlace «Ver cliente existente». Si la persona guarda con el teléfono repetido, el servidor no crea el cliente y vuelve a mostrar el aviso con el botón «Crear uno nuevo de todos modos»; el cliente se crea hasta que la persona pulsa ese botón y vuelve a pulsar «Crear cliente». El aviso no bloquea y no cuenta a los clientes archivados. La captura rápida de una reserva, en el calendario, muestra la misma sugerencia con «Usar este cliente», que enlaza la reserva al cliente que ya existe sin crear otro. Fuente: spec §2.1, §7.2; alcance V1 y V2.
- **CLI-RN-05** Editar a un cliente es del Propietario y del Administrador. El Vendedor no ve «Editar» y el servidor responde «No tienes permiso para esta acción». Si el teléfono del formulario (aunque no lo haya cambiado) coincide con el de otro cliente activo, el servidor avisa con «Ese teléfono ya pertenece a otro cliente:» y el botón «Guardar de todos modos»; no guarda hasta que la persona pulsa ese botón y vuelve a pulsar «Guardar cambios». El aviso nunca cuenta al propio cliente: guardar sin que nadie más comparta ese teléfono no avisa. Al terminar, un aviso al centro dice «Cliente actualizado.». El teléfono se escribe y se guarda igual que al dar de alta (CLI-RN-01). Fuente: spec §2.1, §4.3, D-35; alcance V2.
- **CLI-RN-06** La etapa comercial es Contactado, Cotizado, Ganado o Perdido (cambio aprobado por el usuario, 2026-11-15: ya no existe «Seguimiento»). El Propietario y el Administrador la eligen a mano en «Etapa», en la ficha, y pueden pasar de cualquier etapa a cualquier otra, también para corregir lo que el sistema puso solo. El Vendedor la ve y no la cambia a mano. Elegirla no cambia el estado de ninguna reserva, ni la disponibilidad del calendario, ni lo que el cliente debe. En la lista y en la ficha la etapa lleva su nombre escrito y un color: Contactado en amarillo, Cotizado en el color principal de la instalación, Ganado en verde y Perdido en rojo. Fuente: spec §3.3, D-13, D-35.
- **CLI-RN-07** El sistema mueve la etapa solo en tres casos, en el mismo momento del hecho (cambio aprobado por el usuario, 2026-11-15). **Cotizar:** cuando una reserva del cliente pasa de borrador a cotizada al agregar su primera línea de precio, y el cliente sigue en Contactado, pasa a Cotizado; si ya estaba en una etapa más avanzada, no la toca. **Abonar:** al registrar un abono en cualquier reserva del cliente, con cualquier método, el cliente pasa a Ganado; una transferencia o depósito que queda pendiente de revisión cuenta desde que se registra, y si después se rechaza la etapa no regresa sola. **Cancelar:** al cancelar una reserva, el cliente pasa a Perdido, salvo que tenga otra reserva que no esté cancelada y con al menos un abono que no esté rechazado; en ese caso conserva su etapa. Confirmar una reserva sin abono no mueve la etapa. La carga desde un sistema anterior no pasa por estas reglas (IMP-RN-08). Fuente: spec §3.3, D-13.
- **CLI-RN-08** Archivar un cliente es cosa del Propietario y del Administrador: el Vendedor no ve el botón «Archivar» y el servidor también se lo rechaza. Pide confirmación en una ventana al centro, con el fondo atenuado («Sí, archivar» o «No, conservar»), pero no pide motivo. Al archivar, el cliente sale de la lista, de las búsquedas y de los avisos de teléfono repetido; su ficha responde como no encontrada y no se puede editar ni usar para una reserva nueva. Sus eventos, abonos e historial se conservan. No hay botón para desarchivar. Fuente: spec §4.3, §5.2.
- **CLI-RN-09** Desde la ficha, el formulario «Nueva reserva» pide la fecha de interés y, si la persona tiene más de un salón, el salón. Crea un borrador del mismo cliente, con quien lo crea como vendedor. Tiene los mismos dos botones que la hoja del calendario: «Guardar y continuar» abre directo el evento; «Guardar borrador» abre una ventana al centro que dice «Guardado como borrador» y «La fecha no está apartada.», con el botón «Completar» y una cruz «Cerrar» que la cierra y deja el formulario vacío (EVT-RN-01). La fecha de interés es hoy o un día posterior; una fecha anterior se rechaza con «Elige hoy o un día posterior». Si el salón ya tiene esa fecha tomada (un evento o un bloqueo), dice «<Salón> ya está ocupado el <fecha>. Elige otra fecha.» y la fecha escrita se conserva (EVT-RN-03). Quien no tiene salones asignados ve «No tienes salones asignados para crear una reserva.». Fuente: spec §7.2 (captura rápida), §3.2; alcance V2.
- **CLI-RN-10** En la ficha, los eventos y los abonos del cliente se limitan a los salones de la persona que mira: el Propietario ve todos; el Administrador, los de sus salones. El Vendedor ve el detalle completo solo en los eventos que tiene asignados; el de un compañero en su alcance sale como fila (fecha, salón, estado y vendedor), no abre el detalle y no muestra dinero. Los abonos de la ficha son solo los de eventos que esa persona puede abrir con detalle completo. Fuera del salón no hay conteos ni pistas. Cada evento con detalle muestra la fecha (mes, día y día de la semana), el salón y su estado. Cada abono muestra su fecha, su importe, el evento al que pertenece y las marcas «Anulado» o «Devuelto». Sin eventos dice «Sin eventos registrados»; sin abonos, «Sin pagos registrados». Fuente: spec §4.2, D-20, D-34, CA-1.
- **CLI-RN-11** Disponible (V5): la pestaña «Citas» de la ficha lista las citas del cliente en el alcance de la persona. Las propias muestran fecha y hora, tipo, salón o «Sin salón» y estado. La de un compañero en alcance es una fila con fecha, hora, salón si hay, estado y vendedor, sin cliente, teléfono ni notas. Sin citas dice «Sin citas registradas» y ofrece «Nueva cita» con el cliente ya puesto. Fuente: spec §4.2, §7.2, D-34; alcance de V5.
- **CLI-RN-12** En construcción (importador): un cliente que viene de un sistema anterior puede no tener teléfono. Entra con el teléfono vacío y la nota «Importado sin teléfono» al inicio de sus notas, y nunca se fusiona con otro. Donde se muestra el teléfono (lista de Clientes, ficha, formulario y detalle de una cita, coincidencias de teléfono repetido y detalle del evento), un teléfono vacío se ve como «Sin teléfono»; no hay botón para llamar ni enlace de WhatsApp sin número. La búsqueda de teléfono repetido nunca compara un teléfono vacío. Al editar a ese cliente, la aplicación exige escribir el teléfono, como siempre (CLI-RN-01). Dar de alta un cliente a mano sigue exigiendo teléfono. Fuente: spec §5.1, D-30; [Importación](importacion.md) (IMP-RN-06).

## Límites actuales

- **Fusionar clientes duplicados**: sin pantalla. El spec lo prevé para el Propietario y el Administrador; el alcance de V1 lo difirió porque reasigna eventos, citas y abonos. Mientras tanto, solo se avisa del duplicado.
- Eventos, Citas y Pagos son tres pestañas. Se ve una a la vez.
- **Correo y notas**: el alta pide nombre, teléfono y origen; el correo no tiene campo en ninguna pantalla y las notas se capturan solo al editar.
- **Citas de la ficha**: Disponible (V5); contrastar con el código.

## Dónde se ve

- Lista y búsqueda: `/clientes`. Cada cliente es una tarjeta con iniciales, nombre, teléfono y la etapa en color (Contactado en amarillo, Cotizado en el color principal, Ganado en verde, Perdido en rojo). «Nuevo cliente» es el botón azul con «+», a la derecha del título. El formulario empieza oculto: en escritorio abre al lado y corre la lista; en el teléfono sale desde abajo y se cierra con la X. La caja dice «Buscar por nombre o teléfono». Menú inferior (móvil) o lateral (escritorio): Clientes.
- Ficha: `/clientes/[id]`. Arriba, iniciales, nombre, teléfono y etapa. «Nueva cita» es el botón primario, al lado está el teléfono para marcar, y «Archivar» (Propietario y Administrador) queda a la derecha. «Editar» está en «Información del cliente» para el Propietario y el Administrador, y abre el formulario en una ventana flotante: hoja desde abajo en el teléfono (hasta 1023 px de ancho) y ventana al centro en escritorio. El Vendedor ve los mismos datos y no ve «Editar». La tarjeta sigue mostrando los datos; al guardar con éxito la ventana se cierra y un aviso dice «Cliente actualizado.»; con el aviso de teléfono repetido no se cierra hasta guardar. Después, «Nueva reserva». Abajo, las pestañas Eventos, Citas y Pagos. En Pagos, el Vendedor solo ve abonos de eventos que puede abrir.
- Captura rápida con sugerencia de cliente existente: Calendario, «Nueva reserva» (`/calendario`).

## Referencias

- Spec del producto §2.1, §3.2, §3.3, §4.2, §4.3, §7.2; decisiones D-02, D-13 y D-20; criterio CA-1.
- Alcance de las entregas: [V1 clientes y calendario](../superpowers/plans/2026-10-14-v1-clientes-calendario-scope.md), [V2 ocupación y apartados](../superpowers/plans/2026-10-14-v2-ocupacion-apartados-scope.md) y [V5 citas y WhatsApp](../superpowers/plans/2026-10-20-v5-citas-whatsapp-scope.md).
- Importación de clientes sin teléfono: [Importación desde un sistema anterior](importacion.md).
- Pruebas: `tests/db/customers.test.ts`, `tests/db/quick-capture.test.ts`, `tests/db/payments-queries.test.ts`, `tests/db/quote-event-line.test.ts`, `tests/e2e/quick-capture.spec.ts`.
