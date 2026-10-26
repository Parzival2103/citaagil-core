# Manual de uso

Esta carpeta es para quien usa Cita Ágil en el salón. Hay una página por rol (propietario, administrador y vendedor) y cada una está organizada por tareas, por ejemplo «Apartar una fecha» o «Registrar un abono». Cada tarea trae los pasos con el texto exacto de los botones.

Busca tu rol, abre su página y ve a la tarea que necesitas. Solo se explican tareas que ya están disponibles; lo que está en construcción o planeado va al final de cada página, en «Próximamente», con su etiqueta. Las reglas completas están en el [catálogo de funciones](../funciones/README.md) y lo que cada rol puede o no hacer, acción por acción, en la [matriz de permisos](../qa/permisos.md).

## Páginas

- [Manual del vendedor](vendedor.md): atender a un interesado, apartar y cobrar, y documentos.
- [Manual del administrador](administrador.md): lo del vendedor, más corregir y cancelar, y la disponibilidad del calendario.
- [Manual del propietario](propietario.md): lo del administrador, más configurar la empresa, los salones y la apariencia, y armar el equipo.

Cada página de rol enlaza las tareas que comparte con el rol anterior en lugar de repetirlas. Si eres administrador, lee también el manual del vendedor; si eres propietario, lee también los dos.

## Cómo entrar

1. Abre en tu navegador la dirección de tu instalación. Esa dirección te la da la persona responsable del sistema; este manual no la trae. Funciona igual en el celular y en la computadora.
2. En la pantalla «Cita Ágil», escribe tu «Correo» y tu «Contraseña» y toca «Entrar».
3. Si todo está bien, llegas a Inicio. Si ya tenías una sesión abierta, pasas directo a Inicio sin volver a escribir nada. La sesión dura 7 días.
4. Para terminar, toca «Salir». En Inicio y Configuración está al final del menú; en Calendario, Clientes y los eventos está en la barra de arriba, a la derecha.

**Si algo sale mal.** «Correo o contraseña incorrectos» significa que el correo, la contraseña o ambos no coinciden; la pantalla no dice cuál. Revísalos y vuelve a intentar. Si fallas varias veces seguidas en un minuto, espera un poco antes de intentar de nuevo ([regla ACC-RN-10](../funciones/acceso-y-equipo.md#reglas)).

**Nadie se registra solo.** No existe una pantalla para crear tu propia cuenta. Tu usuario lo da de alta el propietario desde «Equipo» (ver [Dar de alta a un usuario](propietario.md#dar-de-alta-a-un-usuario)). El primer propietario de cada instalación lo crea la persona que instala el sistema ([regla ACC-RN-08](../funciones/acceso-y-equipo.md#reglas)).

### Si olvidaste tu contraseña

⚠ Lo que ves en pantalla y lo que existe hoy no coinciden por completo (hallazgo H-17).

1. En la pantalla de acceso, debajo del botón, dice: «¿Olvidaste tu contraseña? Pide a tu propietario un enlace de recuperación.».
2. El propietario **no tiene una pantalla para generar ese enlace**. Hoy lo genera la persona responsable del sistema, desde una consola, y se lo entrega a quien lo pidió. Pídelo a esa persona (el propietario puede hacer el pedido por ti).
3. El enlace vale **una sola vez** y caduca a los **30 minutos**. Ábrelo desde tu navegador.
4. En la pantalla «Nueva contraseña», escribe tu contraseña nueva en «Nueva contraseña (mínimo 10)» y toca «Guardar». Elige una contraseña que no uses en ningún otro lugar.
5. Al guardar se cierran todas tus sesiones abiertas y la pantalla te lleva al acceso para que entres con la nueva.

**Si algo sale mal.** «Mínimo 10 caracteres» significa que la contraseña es muy corta. «El enlace no es válido o ya caducó» significa que el enlace ya se usó o pasaron más de 30 minutos: pide otro. Si abres la dirección sin un enlace válido, la página dice «El enlace no es válido o ya caducó. Solicita uno nuevo.» ([regla ACC-RN-11](../funciones/acceso-y-equipo.md#reglas) y [regla ACC-RN-12](../funciones/acceso-y-equipo.md#reglas)).

## Qué ves según tu rol

Hay tres roles: Propietario, Administrador y Vendedor. El rol decide **qué** puedes hacer; los salones que te asignaron deciden **dónde**. El propietario ve todos los salones, incluidos los que se creen después. El administrador y el vendedor ven solo los suyos; si no te asignaron ninguno, Inicio dice «Sin salones asignados» y no verás actividad de ningún salón ([reglas ACC-RN-02 y ACC-RN-03](../funciones/acceso-y-equipo.md#reglas)).

### El menú

En la computadora el menú está a la izquierda; en el celular, abajo. Cambia un poco según la pantalla donde estés:

| Pantalla                                                                                       | Qué opciones trae el menú                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Inicio y Configuración                                                                         | Inicio, Calendario y Clientes para todos los roles. Solo el propietario ve además Empresa, Apariencia, Salones, Equipo y, con Notificaciones encendido, Plantillas WhatsApp. «Salir» está al final del menú. En el celular, arriba se ve el nombre de la empresa.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Calendario, Clientes, Citas, Mensajes, la ficha de un cliente y el detalle de un evento o cita | Inicio, Calendario, Clientes y **Más** (abre un menú flotante sin salir de la pantalla en que estás, con Citas; Reportes para el propietario y el administrador; Mensajes si Notificaciones está encendido y tu rol lo permite; Configuración solo para el propietario). **Cobros** es un enlace para el propietario y el administrador (ahí revisan los abonos con comprobante); para el vendedor sigue deshabilitado, y en el celular se anuncia como «(pronto)». En el celular, arriba se ve el nombre de la empresa; en la computadora, el nombre de la empresa y tu nombre aparecen en la parte alta del menú lateral. En la barra de arriba, si tienes más de un salón, hay un selector «Salón» con la opción «Todos», y a la derecha está «Salir». |

⚠ Desde Calendario, Clientes o un evento el menú lateral de Configuración (Empresa, Apariencia, …) no aparece: el propietario llega por **Inicio** o por **Más → Configuración** (hallazgo H-42; la parte de «Más apagado» ya no aplica).

Si eres vendedor, «Cobros» se ve apagado porque ahí solo revisan abonos el propietario y el administrador; el estado de tus abonos lo ves en el evento.

### Qué puede hacer cada rol

| Quiero…                                                                       | Vendedor           | Administrador      | Propietario |
| ----------------------------------------------------------------------------- | ------------------ | ------------------ | ----------- |
| Buscar y dar de alta clientes, guardar reservas en borrador, cotizar, apartar | Sí                 | Sí, en sus salones | Sí          |
| Registrar un abono con la fecha de hoy                                        | Sí                 | Sí, en sus salones | Sí          |
| Registrar un abono con fecha anterior, anular abonos, devolver dinero         | No                 | Sí, en sus salones | Sí          |
| Extender, confirmar sin anticipo, reprogramar, cancelar, marcar realizado     | No                 | Sí, en sus salones | Sí          |
| Bloquear fechas en el calendario                                              | No                 | Sí, en sus salones | Sí          |
| Archivar un cliente                                                           | No                 | Sí                 | Sí          |
| Cambiar el vendedor de una reserva                                            | No                 | Sí, en sus salones | Sí          |
| Agendar y cerrar citas (visita o llamada)                                     | Sí, solo las suyas | Sí, en sus salones | Sí          |
| Ver Mensajes y reintentar o conciliar avisos de WhatsApp                      | No                 | Sí, en sus salones | Sí          |
| Editar plantillas de WhatsApp y el teléfono de cada usuario                   | No                 | No                 | Sí          |
| Configurar la empresa, los salones, la apariencia y el equipo                 | No                 | No                 | Sí          |
| Ver Reportes, cambiar de mes y exportar CSV                                   | No                 | Sí, en sus salones | Sí          |

Cuando algo no te toca, el botón simplemente no aparece o la pantalla te dice a quién pedírselo; cada página de rol explica esos avisos. La tabla completa, acción por acción, está en la [matriz de permisos](../qa/permisos.md).
