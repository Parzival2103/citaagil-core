# Casos de QA: interfaz

> Estado: Disponible · Revisado: 2026-11-12 contra `fe007e8` · Fuente: spec §7 (reglas transversales) y §7.1; plan del [diálogo central](../../superpowers/plans/2026-11-12-dialogo-central-implementation.md); [patrones de interfaz](../../tecnica/ui-patterns.md)

Casos que cruzan todas las pantallas: lo que ve la persona cuando el sistema avisa que algo salió bien (un aviso que se va solo) o le pregunta «¿seguro?» (una ventana al centro que espera su respuesta). Las reglas de negocio de cada acción están en el [catálogo de funciones](../../funciones/README.md); aquí solo se comprueba cómo se presentan.

### QA-INT-01 — Avisos y confirmaciones

| Campo        | Valor                                                                                                                                                                                                                                                                                                                                                       |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                                                                                                                                                                                        |
| Cubre        | [CFG-RN-08](../../funciones/configuracion.md#reglas) · [CAL-RN-21](../../funciones/calendario-y-disponibilidad.md#reglas) · [CLI-RN-08](../../funciones/clientes.md#reglas) · [EVT-RN-07](../../funciones/eventos-y-cotizaciones.md#reglas) · [CIT-RN-14](../../funciones/citas.md#reglas) · [ACC-RN-13](../../funciones/acceso-y-equipo.md#reglas) · CA-25 |
| Rol          | Propietario                                                                                                                                                                                                                                                                                                                                                 |
| Dispositivo  | Ambos                                                                                                                                                                                                                                                                                                                                                       |
| Automatizado | parcial: `tests/e2e/dialogo-central.spec.ts` (salón, línea de precio, bloqueo, cita y el aviso; no cliente, paquete o servicio, usuario ni «Cerrar cita»)                                                                                                                                                                                                   |

**Precondición:** un salón de prueba («Salón Archivable Demo»), un cliente («Ana Ejemplo»), un paquete, un usuario de equipo que no seas tú, un evento Cotizado con una línea de precio, un día con un bloqueo y una cita Programada cuya hora ya empezó. Pantalla de 390×844 (móvil) y de 1280×800 (escritorio), en esquema claro y en oscuro.

**Pasos:**

1. Para cada fila de la tabla, toca el botón de la columna «Abre desde». Debe aparecer una ventana al centro de la pantalla, con el fondo atenuado; el botón que tocaste sigue en su sitio y nada se corre.
2. Mira dónde queda el foco y pulsa Esc. Vuelve a abrir la ventana y toca el fondo atenuado, fuera de la ventana.
3. Vuelve a abrir la ventana. Pon la red en «Sin conexión» y toca el botón de confirmar. Restablece la red y toca otra vez el botón de confirmar.
4. Con la ventana de «Archivar» salón abierta desde la hoja de edición, mira qué hoja queda detrás.
5. Guarda una reserva como borrador (en «Calendario», «Nueva reserva», «Guardar borrador») y mira el aviso hasta que se va.

| Sitio                       | Abre desde                          | Pregunta                                     | Confirma con                              | Vuelve con      |
| --------------------------- | ----------------------------------- | -------------------------------------------- | ----------------------------------------- | --------------- |
| Archivar salón              | «Archivar» en la hoja del salón     | «¿Archivar …?»                               | «Sí, archivar»                            | «No, conservar» |
| Archivar cliente            | «Archivar» en la ficha              | «¿Archivar a …?»                             | «Sí, archivar»                            | «No, conservar» |
| Archivar paquete o servicio | «Archivar» en la tarjeta del ítem   | «¿Archivar …?»                               | «Sí, archivar»                            | «No, conservar» |
| Archivar usuario            | «Archivar» en la hoja del usuario   | «¿Archivar a …?»                             | «Sí, archivar»                            | «No, conservar» |
| Quitar línea de precio      | «Quitar» junto a la línea           | «¿Quitar esta línea?»                        | «Sí, quitar»                              | «No, conservar» |
| Quitar bloqueo              | «Quitar bloqueo» en la hoja del día | «¿Quitar este bloqueo?»                      | «Sí, quitar bloqueo»                      | «No, conservar» |
| Cancelar cita               | «Cancelar cita»                     | «¿Cancelar la cita?» (pide el motivo)        | «Sí, cancelar la cita»                    | «No cancelar»   |
| Cerrar cita                 | «Marcar realizada» o «No asistió»   | «¿Marcar … como realizada?» / «…no asistió?» | «Sí, marcar realizada» / «Sí, no asistió» | «No, volver»    |

**Resultado esperado:** Paso 1: la ventana queda centrada (en móvil y en escritorio), con el título de la tabla y los dos botones, y se lee con texto además del color. Paso 2: el foco inicial está en el botón de volver («No, conservar», «No cancelar» o «No, volver»), no en el de confirmar; Esc cierra la ventana sin hacer nada, el foco regresa al botón que la abrió y el tocar el fondo hace lo mismo. Si había una hoja abierta (salón, usuario, paquete) o el panel del día del calendario, sigue abierta con lo que habías escrito. Paso 3: sin red, la ventana sigue abierta y dice dentro «No se pudo completar. Revisa tu conexión e inténtalo de nuevo.»; mientras envía, el botón de confirmar dice «Archivando…», «Quitando…», «Cancelando…» o «Guardando…» y ni Esc ni el fondo cierran; al restablecer la red y confirmar, la acción se hace y la ventana se cierra. Cancelar cita sin motivo no envía. Paso 4: la ventana queda por encima de la hoja. Paso 5: un aviso («Guardado como borrador») aparece al centro, con un fondo atenuado más tenue que el de las preguntas, sin botones, no tapa ni bloquea lo que hay debajo, se desvanece solo y desaparece a los 4 segundos. Con «Reducir movimiento» activado en el sistema, desaparece sin desvanecerse. En esquema oscuro y en claro el borde y el texto se leen contra el fondo atenuado.

**Negativos:**

- Archivar un salón con reservas apartadas o confirmadas → la ventana sigue abierta y dice dentro «No puedes archivar este salón: tiene 1 reserva apartada o confirmada. Reprográmalas a otro salón o cancélalas primero.».
- Un nombre de salón muy largo no desborda la ventana: el título baja de línea.
- El aviso no se puede cerrar con un botón ni pide respuesta: si lo necesitas más tiempo, repite la acción.
