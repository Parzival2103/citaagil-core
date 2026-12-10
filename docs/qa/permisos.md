# Permisos por rol

> Estado: Disponible (V0–V8); En construcción (acción `whatsapp.connect`, 1.2.0); En construcción (marca pública del catálogo, 1.3.0) · Revisado: 2026-11-26 contra `55ef2c8` · Fuente: spec §4.1–§4.4, `src/lib/authz.ts`, catálogo de funciones, pantallas `/citas`, `/mensajes`, `/reportes`, `/empezar`, Plantillas WhatsApp y Equipo

Esta página dice, acción por acción, qué ve y qué logra cada rol. Sirve para escribir y ejecutar los casos negativos de QA: «el Vendedor intenta X y no puede». Solo incluye acciones **Disponibles**; las Planeadas aparecen al final, sin celdas.

La matriz sale de tres fuentes, en este orden: el rol de cada acción en `src/lib/authz.ts`; si la pantalla oculta el control; y la [matriz del spec §4.3](../superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md#43-matriz-acción--estado--rol). Cuando el código y el spec dicen cosas distintas, la celda lleva ⚠ y cita el hallazgo. Las reglas completas de cada acción están en el [catálogo de funciones](../funciones/README.md); la columna «Regla» dice cuáles.

## Cómo leer las celdas

| Valor                              | Significa                                                                                                                                        |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Permitido                          | La persona ve el control y la acción funciona, sin importar el salón.                                                                            |
| Permitido en sus salones           | Funciona solo en los salones asignados a la persona. Con un salón que no tiene asignado, ve «Este salón está fuera de tu alcance».               |
| Oculto                             | El control no aparece. Para el caso negativo basta con entrar con ese rol y comprobar que no está.                                               |
| Bloqueado: «mensaje»               | El control aparece, pero el servidor rechaza la acción y la pantalla muestra ese mensaje. Cuando no hay mensaje propio, se describe la pantalla. |
| Solo propias                       | Solo sobre las citas cuyo vendedor es la persona (acción `appointment.write` cuando la cita es suya).                                            |
| ⚠ (junto a una celda o una acción) | El código y el spec §4.3 no coinciden. El número remite al archivo de [hallazgos](../superpowers/plans/2026-10-21-documentacion-hallazgos.md).   |

El Propietario ve todos los salones, incluidos los que se creen después. El Administrador y el Vendedor ven solo los suyos (ACC-RN-02, ACC-RN-03). Un Administrador o un Vendedor sin ningún salón asignado no ve actividad de ningún salón.

## Matriz de acciones

La columna «Regla» cita las reglas del catálogo donde se explica la acción: [Acceso y equipo](../funciones/acceso-y-equipo.md), [Configuración](../funciones/configuracion.md), [Clientes](../funciones/clientes.md), [Eventos y cotizaciones](../funciones/eventos-y-cotizaciones.md), [Calendario y disponibilidad](../funciones/calendario-y-disponibilidad.md), [Pagos y saldo](../funciones/pagos-y-saldo.md), [Documentos](../funciones/documentos.md), [Comisiones](../funciones/comisiones.md), [Citas](../funciones/citas.md), [Mensajes de WhatsApp](../funciones/mensajes-whatsapp.md) y [Panel y reportes](../funciones/panel-y-reportes.md) e [Importación](../funciones/importacion.md).

### Acceso

| Acción (en palabras de la interfaz)                                     | Propietario | Administrador                                         | Vendedor                                              | Regla                |
| ----------------------------------------------------------------------- | ----------- | ----------------------------------------------------- | ----------------------------------------------------- | -------------------- |
| Entrar con correo y contraseña («Entrar») y «Salir»                     | Permitido   | Permitido                                             | Permitido                                             | ACC-RN-10            |
| Ver Inicio, Calendario y la lista de salones                            | Permitido   | Permitido en sus salones                              | Permitido en sus salones                              | ACC-RN-02, ACC-RN-03 |
| Abrir por su dirección (`/eventos/…`) un evento de un salón no asignado | Permitido   | Bloqueado: página no encontrada, sin datos del evento | Bloqueado: página no encontrada, sin datos del evento | ACC-RN-04, EVT-RN-05 |

### Configuración

| Acción (en palabras de la interfaz)                                                                                                                                              | Propietario                                        | Administrador                                | Vendedor                                     | Regla                                                 |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | -------------------------------------------- | -------------------------------------------- | ----------------------------------------------------- |
| Ver Empresa, Apariencia, Salones y Equipo en el menú de Inicio y Configuración (desde Calendario, Clientes o el detalle del evento no hay enlace; hay que volver a Inicio; H-42) | Permitido                                          | Oculto                                       | Oculto                                       | CFG-RN-01, ACC-RN-06                                  |
| Abrir `/configuracion/empresa`, `/configuracion/salones` o `/configuracion/equipo` por su dirección                                                                              | Permitido                                          | Bloqueado: «No tienes permiso para ver esto» | Bloqueado: «No tienes permiso para ver esto» | CFG-RN-01, ACC-RN-06                                  |
| Abrir `/configuracion/apariencia` por su dirección                                                                                                                               | Permitido                                          | Bloqueado: página no encontrada (404)        | Bloqueado: página no encontrada (404)        | CFG-RN-01                                             |
| Empresa: cambiar datos y zona horaria («Guardar»)                                                                                                                                | Permitido                                          | Oculto                                       | Oculto                                       | CFG-RN-02, CFG-RN-04                                  |
| Empresa: encender o apagar «Emitir el contrato automáticamente al confirmar»                                                                                                     | Permitido                                          | Oculto                                       | Oculto                                       | CFG-RN-03                                             |
| Salones: crear un salón («Crear salón»)                                                                                                                                          | Permitido                                          | Oculto                                       | Oculto                                       | CFG-RN-05, CFG-RN-06                                  |
| Salones: «Archivar» un salón                                                                                                                                                     | Permitido                                          | Oculto                                       | Oculto                                       | CFG-RN-08                                             |
| Apariencia: cambiar nombre, color, esquema y logo («Vista previa», «Guardar», «Restablecer»)                                                                                     | Permitido                                          | Oculto                                       | Oculto                                       | CFG-RN-14, CFG-RN-15, CFG-RN-16, CFG-RN-17, CFG-RN-19 |
| Apariencia: encender o apagar áreas                                                                                                                                              | No existe: el plan lo fija quien opera el servidor | Oculto                                       | Oculto                                       | CFG-RN-20, CFG-RN-21                                  |
| Equipo: ver la lista y dar de alta un usuario con sus salones («Crear usuario»)                                                                                                  | Permitido                                          | Oculto                                       | Oculto                                       | ACC-RN-06, ACC-RN-07                                  |
| Equipo: editar el teléfono de un usuario («Guardar teléfono»)                                                                                                                    | Permitido                                          | Oculto                                       | Oculto                                       | MSG-RN-10                                             |
| Plantillas de WhatsApp: editar texto, destinatarios y «Habilitada» («Guardar»), si el plan es Max                                                                                | Permitido                                          | Oculto                                       | Oculto                                       | MSG-RN-13, CFG-RN-20                                  |
| Abrir `/configuracion/plantillas-whatsapp` fuera de Max                                                                                                                          | Bloqueado: «Tu plan no incluye avisos de WhatsApp» | Oculto (sin `template.manage`)               | Oculto (sin `template.manage`)               | MSG-RN-22                                             |
| Configuración → WhatsApp: ver el estado del número y escanear el QR, si el plan es Max (En construcción, 1.2.0)                                                                  | Permitido                                          | Oculto                                       | Oculto                                       | MSG-RN-24                                             |
| Configuración → Catálogo: «Mostrar en la página pública» de un paquete o servicio, si el plan es Plus o Max (En construcción, 1.3.0)                                             | Permitido                                          | Oculto                                       | Oculto                                       | CFG-RN-22, PUB-RN-16                                  |
| Abrir `/configuracion/whatsapp` sin ser Propietario                                                                                                                              | —                                                  | Bloqueado: «No tienes permiso para ver esto» | Bloqueado: «No tienes permiso para ver esto» | MSG-RN-24                                             |
| Abrir `/configuracion/whatsapp` fuera de Max                                                                                                                                     | Bloqueado: página no encontrada (404)              | Bloqueado: «No tienes permiso para ver esto» | Bloqueado: «No tienes permiso para ver esto» | MSG-RN-24                                             |
| Ver el nombre y la marca de la empresa en la aplicación                                                                                                                          | Permitido                                          | Permitido                                    | Permitido                                    | CFG-RN-14                                             |
| Asistente de arranque: abrir `/empezar` o uno de sus pasos por su dirección                                                                                                      | Permitido                                          | Bloqueado: llega a Inicio                    | Bloqueado: llega a Inicio                    | CFG-RN-23                                             |
| Inicio: ver y desplegar la franja «Primeros pasos» mientras falte algo del arranque                                                                                              | Permitido                                          | Oculto                                       | Oculto                                       | REP-RN-11                                             |

### Clientes

| Acción (en palabras de la interfaz)                  | Propietario | Administrador            | Vendedor                                                                                           | Regla                           |
| ---------------------------------------------------- | ----------- | ------------------------ | -------------------------------------------------------------------------------------------------- | ------------------------------- |
| Buscar clientes y abrir una ficha                    | Permitido   | Permitido                | Permitido                                                                                          | CLI-RN-02, CLI-RN-03            |
| Dar de alta un cliente («Crear cliente»)             | Permitido   | Permitido                | Permitido                                                                                          | CLI-RN-01, CLI-RN-04            |
| Editar un cliente y su etapa («Guardar cambios»)     | Permitido   | Permitido                | Oculto: no ve «Editar» y el servidor lo rechaza                                                    | CLI-RN-05, CLI-RN-06            |
| «Archivar» un cliente                                | Permitido   | Permitido                | Oculto                                                                                             | CLI-RN-08                       |
| Crear una reserva desde la ficha («Nueva reserva»)   | Permitido   | Permitido en sus salones | Permitido en sus salones                                                                           | CLI-RN-09                       |
| Ver los eventos y los abonos del cliente en su ficha | Permitido   | Permitido en sus salones | Evento propio con detalle; compañero en alcance, fila; abonos solo de eventos con detalle completo | CLI-RN-10                       |
| Ver las citas del cliente en su ficha y «Nueva cita» | Permitido   | Permitido en sus salones | Propias con detalle; compañero en alcance, fila                                                    | CIT-RN-15, CIT-RN-19, CIT-RN-23 |

### Calendario y reservas

| Acción (en palabras de la interfaz)                                            | Propietario | Administrador            | Vendedor                                                            | Regla                           |
| ------------------------------------------------------------------------------ | ----------- | ------------------------ | ------------------------------------------------------------------- | ------------------------------- |
| Ver «Mes», «Agenda» y la hoja de un día                                        | Permitido   | Permitido en sus salones | Permitido en sus salones                                            | CAL-RN-01, CAL-RN-03, CAL-RN-04 |
| «Nueva reserva» → «Guardar borrador»                                           | Permitido   | Permitido en sus salones | Permitido en sus salones                                            | EVT-RN-01, EVT-RN-03, EVT-RN-04 |
| «Apartar» una fecha y «Re-apartar» un apartado vencido                         | Permitido   | Permitido en sus salones | Permitido en sus salones                                            | CAL-RN-05, CAL-RN-19            |
| «Apartar y abonar» (casilla «Registrar abono ahora» desde Borrador o Cotizado) | Permitido   | Permitido en sus salones | Permitido en sus salones                                            | CAL-RN-14, PAG-RN-03            |
| «Re-apartar y abonar» (con «Motivo»)                                           | Permitido   | Permitido en sus salones | Oculto: la casilla «Registrar abono ahora» no aparece al re-apartar | CAL-RN-14, CAL-RN-19            |
| «Extender apartado», con o sin abono («Extender y abonar»)                     | Permitido   | Permitido en sus salones | Oculto                                                              | CAL-RN-12, CAL-RN-14, PAG-RN-03 |
| «Confirmar sin anticipo»                                                       | Permitido   | Permitido en sus salones | Oculto                                                              | CAL-RN-13                       |
| «Reprogramar»                                                                  | Permitido   | Permitido en sus salones | Oculto                                                              | CAL-RN-15, CAL-RN-16            |
| «Marcar realizado»                                                             | Permitido   | Permitido en sus salones | Oculto                                                              | CAL-RN-18                       |
| «Agregar comentario» (evento Realizado)                                        | Permitido   | Permitido en sus salones | Oculto; el vendedor asignado lee la lista                           | EVT-RN-24                       |
| «Cancelar evento»                                                              | Permitido   | Permitido en sus salones | Oculto                                                              | CAL-RN-17                       |
| «Bloquear esta fecha» y «Quitar bloqueo»                                       | Permitido   | Permitido en sus salones | Oculto                                                              | CAL-RN-20, CAL-RN-21, CAL-RN-22 |
| «Cambiar vendedor» (con motivo)                                                | Permitido   | Permitido en sus salones | Oculto                                                              | EVT-RN-20, EVT-RN-21            |

### Datos y precio del evento

| Acción (en palabras de la interfaz)                                                                   | Propietario | Administrador            | Vendedor                                                                                                       | Regla                           |
| ----------------------------------------------------------------------------------------------------- | ----------- | ------------------------ | -------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| Abrir un evento y ver su cabecera y las pestañas Datos, Precio y Pagos                                | Permitido   | Permitido en sus salones | Solo si es el vendedor asignado                                                                                | EVT-RN-05, EVT-RN-06, EVT-RN-23 |
| Ver u abrir un evento de otro vendedor del mismo salón (fila de ocupación)                            | Permitido   | Permitido en sus salones | Permitido: tarjeta con cliente y vendedor a la derecha; sin detalle, dinero ni acciones                        | EVT-RN-23                       |
| Datos: guardar asistentes y notas («Guardar datos»)                                                   | Permitido   | Permitido en sus salones | Solo si es el vendedor asignado                                                                                | EVT-RN-18, EVT-RN-23            |
| Datos: cambiar el tipo de evento con el evento Confirmado                                             | Permitido   | Permitido en sus salones | Oculto                                                                                                         | EVT-RN-18, EVT-RN-23            |
| Historial: ver la pestaña Historial del evento ⚠ H-39                                                 | Permitido   | Permitido en sus salones | Solo si es el vendedor asignado ⚠ H-39                                                                         | EVT-RN-22, EVT-RN-23            |
| Precio: «Agregar línea» de un «Paquete del catálogo» o «Servicio del catálogo»                        | Permitido   | Permitido en sus salones | Solo si es el vendedor asignado (en Confirmado sin abonos, ver los avisos más abajo)                           | EVT-RN-09, EVT-RN-11, EVT-RN-14 |
| Precio: «Agregar línea» con «Importe libre»                                                           | Permitido   | Permitido en sus salones | Oculto: la opción «Importe libre» no aparece                                                                   | EVT-RN-11                       |
| Precio: «Agregar línea» con «Descuento»                                                               | Permitido   | Permitido en sus salones | Bloqueado: «El descuento excede el máximo permitido para tu rol»                                               | EVT-RN-10, EVT-RN-11, CFG-RN-12 |
| Precio: «Quitar» una línea de catálogo (sin abonos y con el evento sin confirmar)                     | Permitido   | Permitido en sus salones | Solo si es el vendedor asignado                                                                                | EVT-RN-12, EVT-RN-13            |
| Precio: «Quitar» una línea de catálogo que sostiene un descuento                                      | Permitido   | Permitido en sus salones | Bloqueado: «Quitar esta línea dejaría un descuento mayor al que tu rol permite; pide ayuda a un administrador» | EVT-RN-12                       |
| Precio: «Quitar» una línea de importe libre                                                           | Permitido   | Permitido en sus salones | Bloqueado: «Solo un administrador puede quitar una línea de importe libre»                                     | EVT-RN-12                       |
| Precio: quitar una línea con abonos o con el evento Confirmado (pide «Motivo del cambio» al quitarla) | Permitido   | Permitido en sus salones | Oculto: el botón «Quitar» no aparece                                                                           | EVT-RN-13, EVT-RN-14            |

### Pagos

| Acción (en palabras de la interfaz)                                                                                                  | Propietario | Administrador            | Vendedor                                                                               | Regla                           |
| ------------------------------------------------------------------------------------------------------------------------------------ | ----------- | ------------------------ | -------------------------------------------------------------------------------------- | ------------------------------- |
| Pagos: ver los abonos del evento y su saldo                                                                                          | Permitido   | Permitido en sus salones | Solo si es el vendedor asignado                                                        | PAG-RN-16, PAG-RN-25, EVT-RN-23 |
| «Registrar abono» con la fecha de hoy (Apartado vigente, Confirmado o Realizado)                                                     | Permitido   | Permitido en sus salones | Solo si es el vendedor asignado                                                        | PAG-RN-02, PAG-RN-05, PAG-RN-12 |
| «Registrar abono» con fecha efectiva anterior a hoy                                                                                  | Permitido   | Permitido en sus salones | Oculto: el campo no aparece y la pantalla dice «Fecha efectiva: hoy.»                  | PAG-RN-08                       |
| «Registrar abono» suelto en un Apartado vencido                                                                                      | Oculto      | Oculto                   | Oculto                                                                                 | PAG-RN-04                       |
| «Registrar abono» en un Borrador, Cotizado o Vencido                                                                                 | Oculto      | Oculto                   | Oculto                                                                                 | PAG-RN-01                       |
| «Registrar abono» para cobrar el cargo de un evento Cancelado ⚠ H-27                                                                 | Permitido   | Permitido en sus salones | Oculto: la pestaña dice «Solo un administrador cobra el cargo de un evento cancelado.» | PAG-RN-02, PAG-RN-17            |
| «Anular abono»                                                                                                                       | Permitido   | Permitido en sus salones | Oculto                                                                                 | PAG-RN-19, PAG-RN-20, PAG-RN-22 |
| «Devolución parcial»                                                                                                                 | Permitido   | Permitido en sus salones | Oculto                                                                                 | PAG-RN-21                       |
| «Anular devolución»                                                                                                                  | Permitido   | Permitido en sus salones | Oculto                                                                                 | PAG-RN-23                       |
| «Recibir garantía» (sola o con un abono)                                                                                             | Permitido   | Permitido en sus salones | Solo si es el vendedor del evento                                                      | PAG-RN-40                       |
| Aceptar o rechazar una garantía                                                                                                      | Permitido   | Permitido en sus salones | Oculto                                                                                 | PAG-RN-42                       |
| «Devolver completa», «Retener una parte», «Anular» y «Anular resolución» de una garantía                                             | Permitido   | Permitido en sus salones | Oculto                                                                                 | PAG-RN-43                       |
| Registrar un abono con Transferencia o «Depósito u otro» (con comprobante)                                                           | Permitido   | Permitido en sus salones | Solo si es el vendedor asignado (solo con fecha de hoy)                                | PAG-RN-30, PAG-RN-32            |
| Abrir «Ver comprobante» de un abono                                                                                                  | Permitido   | Permitido en sus salones | Solo si es el vendedor asignado; ajeno: «Comprobante no encontrado»                    | PAG-RN-37, EVT-RN-23            |
| Abrir «Cobros» (`/cobros`)                                                                                                           | Permitido   | Permitido en sus salones | Bloqueado: página no encontrada (no está en su barra)                                  | CAJ-RN-15                       |
| «Movimientos»: resumen del mes de eventos y «Dinero de otros meses (liquidez)» (los gastos, la comisión y el resultado, solo en Max) | Permitido   | Permitido en sus salones | Oculto (no hay Cobros)                                                                 | CAJ-RN-19, CAJ-RN-20            |
| Aceptar o rechazar un abono en revisión                                                                                              | Permitido   | Permitido en sus salones | Oculto (no hay Cobros)                                                                 | PAG-RN-33, PAG-RN-34            |
| Comisiones: ver el aviso «Comisión sobre la base…» en la cabecera del evento                                                         | Permitido   | Permitido en sus salones | Oculto                                                                                 | COM-RN-09                       |

### Documentos

La pestaña Documentos existe en Plus y Max. En Starter nadie la ve (CFG-RN-21, DCM-RN-17).

| Acción (en palabras de la interfaz)                                          | Propietario | Administrador            | Vendedor                                                          | Regla                           |
| ---------------------------------------------------------------------------- | ----------- | ------------------------ | ----------------------------------------------------------------- | ------------------------------- |
| Ver, «Descargar» y «Compartir» recibos, contratos y estados de cuenta        | Permitido   | Permitido en sus salones | Solo si es el vendedor asignado; ajeno: «Documento no encontrado» | DCM-RN-13, DCM-RN-16, EVT-RN-23 |
| «Emitir contrato» a mano (Confirmado o Realizado, si no hay contrato) ⚠ H-29 | Permitido   | Permitido en sus salones | Solo si es el vendedor asignado                                   | DCM-RN-06, DCM-RN-07            |
| «Nueva versión» del contrato (Confirmado, con motivo)                        | Permitido   | Permitido en sus salones | Oculto                                                            | DCM-RN-08                       |
| «Generar estado de cuenta» (cualquier estado menos Borrador) ⚠ H-29          | Permitido   | Permitido en sus salones | Solo si es el vendedor asignado                                   | DCM-RN-10                       |
| «Reintentar» un PDF que no se pudo generar                                   | Permitido   | Permitido en sus salones | Solo si es el vendedor asignado                                   | DCM-RN-13, DCM-RN-14            |

### Citas

La lista vive en «Más» → «Citas» (`/citas`). Las citas no ocupan el salón ni aparecen en Calendario.

| Acción (en palabras de la interfaz)                                                  | Propietario | Administrador            | Vendedor                                                                         | Regla                           |
| ------------------------------------------------------------------------------------ | ----------- | ------------------------ | -------------------------------------------------------------------------------- | ------------------------------- |
| Ver «Citas» (Día / Semana) y «Próximas citas» en Inicio                              | Permitido   | Permitido en sus salones | Propias con detalle; compañero en alcance, fila                                  | CIT-RN-15, CIT-RN-21, CIT-RN-23 |
| «Nueva cita» → «Agendar cita» (o «Agendar de todos modos» con «Motivo para encimar») | Permitido   | Permitido en sus salones | Solo propias; sin «Motivo para encimar»                                          | CIT-RN-07, CIT-RN-08            |
| Abrir una cita de otro vendedor                                                      | Permitido   | Permitido en sus salones | Compañero en alcance: fila, sin acciones; fuera de alcance: página no encontrada | CIT-RN-15, CIT-RN-23            |
| «Reprogramar» → «Guardar nueva hora»                                                 | Permitido   | Permitido en sus salones | Solo propias                                                                     | CIT-RN-10                       |
| «Editar datos» → «Guardar datos»                                                     | Permitido   | Permitido en sus salones | Solo propias                                                                     | CIT-RN-11                       |
| «Cambiar vendedor» (con «Motivo del cambio»)                                         | Permitido   | Permitido en sus salones | Oculto                                                                           | CIT-RN-06                       |
| «Cancelar cita» → «Sí, cancelar la cita» (con motivo)                                | Permitido   | Permitido en sus salones | Solo propias                                                                     | CIT-RN-14                       |
| «Marcar realizada» / «No asistió» (desde la hora de inicio)                          | Permitido   | Permitido en sus salones | Solo propias                                                                     | CIT-RN-12                       |
| Filtrar la lista por «Vendedor» («Filtrar»)                                          | Permitido   | Permitido en sus salones | Oculto                                                                           | CIT-RN-21                       |
| Ver avisos de WhatsApp en el detalle de la cita                                      | Permitido   | Permitido en sus salones | Oculto                                                                           | MSG-RN-21                       |

### Mensajes de WhatsApp

La pantalla Mensajes y las acciones de reintento existen solo en Max. Fuera de Max nadie las ve (MSG-RN-22). Solo Propietario y Administrador (`message.manage`). La pantalla Configuración → WhatsApp usa la acción `whatsapp.connect`, solo del Propietario.

| Acción (en palabras de la interfaz)                                                        | Propietario  | Administrador            | Vendedor                              | Regla     |
| ------------------------------------------------------------------------------------------ | ------------ | ------------------------ | ------------------------------------- | --------- |
| Ver «Mensajes» (pestañas Pendientes, Aceptados, Enviados, Fallidos, Inciertos, Cancelados) | Permitido    | Permitido en sus salones | Oculto                                | MSG-RN-21 |
| «Reintentar» → «Sí, reintentar» un aviso Fallido o «El proveedor no lo entregó»            | Permitido    | Permitido en sus salones | Oculto                                | MSG-RN-19 |
| «Confirmar enviado» → «Sí, marcar enviado» (con «Cómo lo confirmaste»)                     | Permitido    | Permitido en sus salones | Oculto                                | MSG-RN-20 |
| «Reenviar como nuevo» → «Sí, reenviar»                                                     | Permitido    | Permitido en sus salones | Oculto                                | MSG-RN-20 |
| «Reintentar» un aviso Incierto cuando el proveedor es Green API (sin idempotencia)         | No se ofrece | No se ofrece             | Oculto                                | MSG-RN-26 |
| Abrir `/mensajes` sin `message.manage` o fuera de Max                                      | —            | —                        | Bloqueado: página no encontrada (404) | MSG-RN-22 |

### Reportes

La pantalla vive en «Más» en el celular y en la barra lateral en la computadora (`/reportes`), después de Citas. El Vendedor no ve la entrada.

| Acción (en palabras de la interfaz)                                                                                | Propietario                    | Administrador                  | Vendedor                                                 | Regla                |
| ------------------------------------------------------------------------------------------------------------------ | ------------------------------ | ------------------------------ | -------------------------------------------------------- | -------------------- |
| Abrir «Reportes» y cambiar de mes («Mes anterior», «Mes siguiente»)                                                | Permitido                      | Permitido en sus salones       | Oculto; `/reportes` es página no encontrada              | REP-RN-10            |
| «Exportar CSV» y, en «Flujo de caja», «Exportar movimientos»                                                       | Permitido                      | Permitido en sus salones       | Oculto (no hay Reportes); la descarga no entrega archivo | REP-RN-10            |
| Ver «Cobrado de eventos del mes» y «Resultado del mes» en Inicio (Plus solo la primera; Max las dos)               | Permitido                      | Permitido en sus salones       | Oculto                                                   | REP-RN-12, REP-RN-13 |
| Ver «Pendiente a 30 días» en Inicio (sin la frase «Cuenta desde hoy»; en Reportes siguen «A 7 días» y «A 30 días») | Permitido                      | Permitido en sus salones       | Oculto                                                   | REP-RN-02, REP-RN-07 |
| Ver «Ventas por vendedor»                                                                                          | Solo en Reportes, no en Inicio | Solo en Reportes, no en Inicio | Oculto                                                   | REP-RN-02, REP-RN-05 |
| Ver en Inicio «Apartado vencido con abono», «Confirmado con anticipo insuficiente» y «No se pudo generar»          | Permitido                      | Permitido en sus salones       | Oculto                                                   | REP-RN-04            |

## Qué ve quien no puede cuando no hay un botón que ocultar

Algunas pantallas no esconden un botón: lo reemplazan por un aviso. Para el caso negativo, el texto de abajo es el resultado esperado.

| Dónde                               | Quién lo ve                                   | Qué dice                                                                                                         | Regla     |
| ----------------------------------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | --------- |
| Pagos, apartado vencido             | Vendedor                                      | «El apartado venció. Pide a un administrador que lo extienda junto con el abono.»                                | PAG-RN-04 |
| Pagos, apartado vencido             | Propietario y Administrador                   | «El apartado venció. Usa «Extender apartado» con «Registrar abono ahora».»                                       | PAG-RN-04 |
| Pagos, Borrador, Cotizado o Vencido | Todos                                         | «Aparta la fecha y registra el abono en el mismo paso.»                                                          | PAG-RN-01 |
| Pagos, Cancelado                    | Vendedor                                      | «Solo un administrador cobra el cargo de un evento cancelado.»                                                   | PAG-RN-02 |
| Precio, con abonos                  | Vendedor                                      | «Puedes agregar paquetes y servicios del catálogo. Quitar una línea la hace un administrador, con motivo.»       | EVT-RN-14 |
| Precio, Confirmado sin abonos       | Vendedor                                      | «Solo un administrador cambia el precio.»                                                                        | EVT-RN-14 |
| Precio, con abonos                  | Vendedor                                      | Ya no ve «Importe libre» ni «Descuento» al agregar una línea; solo el catálogo.                                  | EVT-RN-14 |
| Reserva, evento sin acciones        | Vendedor, con el evento Apartado o Confirmado | Solo ve las acciones que su rol tiene; si no queda ninguna, no aparece «Registrar abono» ni la sección «Reserva» | CAL-RN-05 |

## Lo que el servidor rechaza aunque la pantalla no lo ofrezca

Si alguien llama a una acción sin pasar por la pantalla, el servidor la rechaza con «No tienes permiso para esta acción», o con el mensaje propio de la regla, por ejemplo «Re-apartar con abono lo hace un administrador» o «Solo un administrador registra abonos con fecha anterior». Esos rechazos no se pueden reproducir a mano desde la interfaz: los cubren las pruebas automáticas (`tests/unit/authz.test.ts`, `tests/db/ca1-isolation.test.ts`, `tests/db/register-payment.test.ts`, `tests/db/line-changes.test.ts`, `tests/db/document-access.test.ts`). Un caso manual solo comprueba que el control esté oculto o que el mensaje de la tabla aparezca.

Para el alcance por salón, el caso manual usa a un Administrador o un Vendedor con un solo salón asignado y abre por dirección un evento del otro salón (ACC-RN-04, EVT-RN-05, CA-1). La pantalla responde como si el evento no existiera. Con el salón fuera de alcance, un intento de acción dice «Este salón está fuera de tu alcance».

## Fuera de la interfaz

Las personas con rol no hacen estas cosas desde la aplicación. Las hace el sistema (el worker) o el operador desde una terminal.

### Lo que hace el sistema

El worker actúa en todos los salones, con una lista cerrada de acciones. No puede registrar un abono ni ninguna otra acción de una persona (ACC-RN-15, PAG-RN-28, CAL-RN-23). Para que lo veas, el worker (`pnpm worker`) tiene que estar corriendo (ver [preparación](preparacion.md)).

| Qué hace                                                 | Cuándo                                                                                     | Cómo se ve                                                                                           | Regla                           |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- | ------------------------------- |
| Vencer un apartado sin dinero cobrado                    | Cada minuto, o en cuanto alguien intenta apartar o reprogramar otro evento sobre esa fecha | El evento pasa a Vencido y el Historial dice «Apartado vencido» con el nombre del sistema como autor | CAL-RN-10, CAL-RN-11, CAL-RN-23 |
| Pasar a Realizado un evento Confirmado ya terminado      | Cada hora, en punto                                                                        | El Historial dice «Marcado como realizado» con el nombre del sistema como autor                      | CAL-RN-18, CAL-RN-23            |
| Generar el PDF de un recibo, contrato o estado de cuenta | Justo después de emitir el documento; hasta cuatro intentos                                | El documento dice «Generando…» y luego muestra «Descargar» y «Compartir», o «No se pudo generar»     | DCM-RN-12, DCM-RN-14, DCM-RN-23 |
| Enviar un aviso de cita por WhatsApp                     | A la hora del aviso (cola `reminders.send`); hasta cinco intentos                          | En Mensajes el aviso pasa de Pendiente a Aceptado, Fallido o Incierto                                | MSG-RN-17, MSG-RN-18, CIT-RN-16 |
| Consultar el estado de un aviso aceptado                 | Tras el envío (cola `reminders.status`); conciliación diaria a las 09:30 UTC               | El aviso pasa a Enviado o «El proveedor no lo entregó», o sigue Aceptado                             | MSG-RN-17                       |
| Limpieza diaria de registros temporales                  | Cada día a las 09:15 UTC                                                                   | Nada visible                                                                                         | OPE-RN-14                       |
| Dar señal de vida                                        | Cada minuto                                                                                | `/api/health` dice «ok»; sin worker, «degraded»                                                      | OPE-RN-12, OPE-RN-13            |

### Lo que hace el operador con la CLI

Los comandos se explican en [comandos del CLI](../tecnica/trabajos.md#comandos-del-cli). Dejan constancia en la auditoría con el nombre del operador.

| Comando                              | Qué hace                                                                                                                                                                                                                                                 | Regla                |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| `create-owner`                       | Crea al primer Propietario. No hay registro desde la pantalla.                                                                                                                                                                                           | ACC-RN-08, ACC-RN-09 |
| `reset-access`                       | Imprime el enlace de recuperación de un usuario (vale una vez y caduca a los 30 minutos).                                                                                                                                                                | ACC-RN-11, ACC-RN-12 |
| `verify-restore`                     | Revisa una base restaurada.                                                                                                                                                                                                                              | OPE-RN-11            |
| `render-pending`                     | Genera los PDF pendientes o faltantes, por ejemplo tras un worker caído.                                                                                                                                                                                 | DCM-RN-14            |
| `import check` / `import run`        | Simula o carga datos de un sistema anterior (En construcción, importador). Usa la acción `system.import`, que **solo** tiene el actor `cli:import`: ningún rol de la aplicación la tiene ni la ve en pantalla. Audita como `cli:import (<operador>)`.    | IMP-RN-02, IMP-RN-17 |
| `landing load` / `landing unpublish` | Carga, apaga o simula la página pública (En construcción, página pública). Usa la acción `system.landing`, que **solo** tiene el actor `cli:landing`: ningún rol de la aplicación la tiene ni la ve en pantalla. Audita como `cli:landing (<operador>)`. | PUB-RN-01            |
| `whatsapp status`                    | Imprime el proveedor, la instancia y el estado de la conexión de WhatsApp (En construcción, 1.2.0). Solo lee: no usa una acción de escritura, no imprime ni el QR ni el token. La consola lo llama para la ficha de la instalación.                      | MSG-RN-24            |

## Acciones que el spec da a un rol pero que no tienen pantalla hoy

No tienen celda porque no se pueden probar. Cuando se construyan, esta matriz crece.

- El enlace de recuperación de otra persona se genera en Equipo. La propia contraseña se restablece en Perfil.
- Editar un salón ya creado, las políticas (horas de apartado, anticipo, descuento máximo, liquidación) y el catálogo de paquetes y servicios: [Configuración](../funciones/configuracion.md) (H-06, H-12, H-15).
- Cambiar el importe unitario de una línea ya guardada: [Eventos y cotizaciones](../funciones/eventos-y-cotizaciones.md) (H-25).
- Fusionar clientes duplicados: [Clientes](../funciones/clientes.md).
- Consultar la auditoría completa (`audit.read`, solo Propietario): no tiene pantalla.
- [Comisiones](../funciones/comisiones.md) y [Caja, gastos y cobros](../funciones/caja-gastos-cobros.md) tienen pantalla desde V6b. [Panel y reportes](../funciones/panel-y-reportes.md) tiene pantalla desde V7 (sección Reportes, arriba). El asistente de arranque y la franja «Primeros pasos» tienen pantalla desde V8 (sección Configuración, arriba).

Citas y Mensajes de WhatsApp están **Disponibles (V5)** y tienen celdas arriba.
