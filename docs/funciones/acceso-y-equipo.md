# Acceso y equipo

> Estado: Disponible (V0; V6b: % de comisión en Equipo; V6.5: editar acceso, archivar y Perfil) · Revisado: 2026-10-27 contra `fed5581` · Fuente: spec §1.2, §4.1–§4.4, §10; diseño V6.5

## Qué resuelve

Cada persona del salón entra con su propio correo y contraseña, y solo ve y hace lo que su rol permite. El propietario da de alta a su equipo y decide en qué salones trabaja cada administrador y cada vendedor. Si alguien olvida su contraseña, recupera el acceso con un enlace de un solo uso.

Hay tres roles: Propietario, Administrador y Vendedor. El rol define qué acciones se pueden hacer; los salones asignados definen dónde.

## Quién puede hacerlo

| Acción                                                   | Propietario                                        | Administrador      | Vendedor           |
| -------------------------------------------------------- | -------------------------------------------------- | ------------------ | ------------------ |
| Iniciar sesión y salir                                   | Sí                                                 | Sí                 | Sí                 |
| Ver los salones y su actividad                           | Sí, todos (también los que se creen después)       | Sí, en sus salones | Sí, en sus salones |
| Ver el menú Equipo y dar de alta usuarios                | Sí                                                 | No                 | No                 |
| Elegir los salones de un usuario nuevo                   | Sí                                                 | No                 | No                 |
| Cambiar el rol o los salones de un usuario, o archivarlo | Sí                                                 | No                 | No                 |
| Editar el propio nombre, correo y contraseña (Perfil)    | Sí                                                 | Sí                 | Sí                 |
| Generar el enlace de recuperación de otro usuario        | Sí, en «Editar» de Equipo. No se envía por correo. | No                 | No                 |
| Crear al primer propietario de la instalación            | No: lo crea el operador por consola                | No                 | No                 |

Detalle por estado: [matriz de permisos de QA](../qa/permisos.md) · spec §4.3.

## Reglas

- **ACC-RN-01** Cada usuario tiene un solo rol: Propietario, Administrador o Vendedor. Las acciones que cada rol puede hacer salen de una lista fija; ninguna se configura por usuario. Fuente: spec §1.2, §4.3, D-05.
- **ACC-RN-02** El Propietario ve todos los salones sin que se le asigne ninguno, y también los salones que se creen después. Fuente: spec §4.2, D-05.
- **ACC-RN-03** El Administrador y el Vendedor solo ven los salones que se les asignaron. Sin ningún salón asignado no ven actividad de ningún salón: Inicio dice «Sin salones asignados» y la ficha de un cliente dice «No tienes salones asignados para crear una reserva.». Fuente: spec §4.2, D-05.
- **ACC-RN-04** Si un Administrador o un Vendedor abre por URL directa un evento de un salón que no tiene asignado, no ve ningún dato: la pantalla responde como si el evento no existiera, así que tampoco revela que existe. Las acciones sobre ese salón se rechazan con «Este salón está fuera de tu alcance». El alcance se calcula en el servidor con la sesión; lo que mande el navegador se ignora. Fuente: spec §4.1, D-20, CA-1.
- **ACC-RN-05** El rol y los salones asignados se leen de nuevo en cada solicitud. Un cambio de salones o de rol vale desde la siguiente pantalla que abre esa persona, sin cerrar sesión. Fuente: spec §4.1.
- **ACC-RN-06** Solo el Propietario gestiona el equipo. El menú Equipo (junto con Empresa, Apariencia, Políticas, Salones y Catálogo) aparece solo para él. Si un Administrador o un Vendedor abre `/configuracion/equipo` por URL, ve «No tienes permiso para ver esto». Fuente: spec §4.3, D-05.
- **ACC-RN-07** El Propietario da de alta a un usuario desde Equipo con nombre, correo, contraseña temporal de al menos 10 caracteres, rol (Vendedor de inicio; también Administrador o Propietario), salones asignados y porcentaje de comisión por defecto (10 % si no se cambia). Al terminar, un aviso al centro de la pantalla dice «Usuario creado» y se va solo. El correo se guarda en minúsculas. La primera vez que esa persona entra, con cualquier rol, la aplicación le pide elegir otra contraseña antes de Inicio; tiene que ser distinta a la temporal. Si el correo ya existe, no se crea nada y dice «Ese correo ya está registrado». Si falta algo válido, dice, por ejemplo, «La contraseña debe tener al menos 10 caracteres.» o «El correo no es válido.». Si algún salón elegido ya no existe, dice «Algún salón no existe». El alta queda en el registro de auditoría. En Plus y Max también se da de alta desde el paso «Tu equipo» del asistente de arranque, con las mismas reglas, un solo salón y solo los roles Vendedor y Administrador ([CFG-RN-33](configuracion.md#reglas)). Fuente: spec §4.3, §10, CA-22. Ver COM-RN-15.
- **ACC-RN-08** El primer Propietario de una instalación lo crea el operador por consola con el comando `create-owner`; no hay registro desde la pantalla. Mientras haya un propietario activo, el comando responde «Ya existe un propietario; usa --allow-additional para crear otro» salvo que el operador pida otro propietario de forma expresa. Un correo ya registrado nunca se convierte en propietario: responde «Ese correo ya está registrado». Fuente: spec §4.4, §10, CA-23.
- **ACC-RN-09** Nadie puede crearse una cuenta por su cuenta: el registro público está deshabilitado y no existe contraseña por defecto ni cuenta de servicio con acceso web. Fuente: spec §10, CA-22.
- **ACC-RN-10** Para entrar se piden correo y contraseña. Si cualquiera de los dos falla, la pantalla dice «Correo o contraseña incorrectos» sin indicar cuál. Hay dos topes de intentos. En producción, cada dirección de red tiene 5 intentos por minuto; al pasarlos, la pantalla dice «Demasiados intentos. Vuelve a intentar en un minuto.». Además, 10 intentos fallidos con un mismo correo en 15 minutos bloquean ese correo hasta que venzan, aunque la contraseña sea la correcta y aunque se intente desde otra red; la pantalla dice «Demasiados intentos con este correo. Vuelve a intentar en N minutos.». El tope por correo vale en toda instalación salvo en desarrollo, y un inicio de sesión bueno borra los fallos. Si alguien bloquea a propósito el correo del Propietario, este recupera el acceso con un enlace de recuperación (ACC-RN-11): guardar la contraseña nueva borra el bloqueo. También puede esperar los 15 minutos. Quien ya tiene sesión y abre el acceso pasa directo a Inicio. La sesión dura 7 días. Fuente: spec §10 (seguridad, r14).
- **ACC-RN-11** El enlace de recuperación vale una sola vez y caduca a los 30 minutos. Al abrirlo, la persona escribe una contraseña nueva de al menos 10 caracteres; al guardarla, se cierran todas sus sesiones abiertas, el enlace ya no sirve y la pantalla la lleva al acceso. Un enlace vencido o ya usado se rechaza al guardar con «El enlace no es válido o ya caducó». Si la dirección llega sin un enlace válido, la página dice «El enlace no es válido o ya caducó. Solicita uno nuevo.». Una contraseña corta dice «Mínimo 10 caracteres». Fuente: spec §10, CA-22.
- **ACC-RN-12** El Propietario genera el enlace de recuperación desde Equipo, en «Editar», con «Generar enlace de recuperación». La pantalla lo muestra para copiarlo; no se envía por correo. Vale lo de ACC-RN-11 y queda en la auditoría. El operador también puede generarlo por consola con `reset-access`. Si el usuario no existe o está archivado, no hay enlace. Cada persona todavía no puede pedirlo sola desde el acceso: ahí sigue «¿Olvidaste tu contraseña? Pide a tu propietario un enlace de recuperación.». Fuente: spec §4.3, §10, CA-22.
- **ACC-RN-13** Disponible (V6.5). En Equipo, «Archivar» (solo en tarjetas que no son la tuya) pide confirmación con el nombre, en una ventana al centro con el fondo atenuado. Archivar cierra todas las sesiones de esa persona, la quita de la lista y la saca de cualquier pantalla: si intenta entrar, vuelve al acceso. Nadie puede archivarse a sí mismo: «No puedes archivar tu propio usuario». Su historial se conserva. Fuente: spec §5.2, §7.2; diseño V6.5.
- **ACC-RN-14** Disponible (V6.5). «Editar acceso» abre una hoja con el rol y, si el rol es Administrador o Vendedor, las casillas de los salones vigentes (cero salones es válido: esa persona no ve reservas ni cobros hasta que se le asigne uno). Si el rol es Propietario, las casillas no se muestran y la hoja dice que ve todos los salones, también los que se creen después; al guardar como propietario se borran sus asignaciones. Cambiar el rol o los salones queda en auditoría con el valor anterior y el nuevo. Fuente: spec §4.2, §4.3, §7.2, D-05; diseño V6.5.
- **ACC-RN-15** El sistema (el worker y la consola) actúa en todos los salones, pero solo con una lista cerrada de acciones: vencer apartados, completar eventos, enviar mensajes, consultar su estado, generar PDF, limpieza, crear propietario, restablecer acceso y las dos de restauración. Cualquier otra, como registrar un abono, se rechaza con «No tienes permiso para esta acción». La auditoría anota el nombre del trabajo o del comando, y el del operador. Fuente: spec §1.2, §4.4, CA-23.
- **ACC-RN-16** Disponible (V6.5). No se puede dejar la instalación sin un propietario activo: si al bajar un rol no quedaría ningún propietario activo, el guardado se rechaza con «Tiene que quedar al menos un propietario» y no cambia los salones. Archivar no entra en esa cuenta porque nadie puede archivarse a sí mismo. Fuente: diseño V6.5 (parche r9 al spec §4.3).
- **ACC-RN-17** Cualquier persona con sesión edita en Perfil (`/perfil`) su nombre, su correo y su teléfono, y puede restablecer su contraseña. Se abre desde el icono de persona de la cabecera, en el teléfono y en la computadora, no desde Más. El correo se guarda en minúsculas; si ya existe, dice «Ese correo ya está registrado». El teléfono es de México: se puede escribir con máscara, con lada (`52` o `+52`), con `01` o con `521`, queda guardado en 10 dígitos y se muestra con máscara al salir del campo; un `+1` u otro largo se rechaza con «Teléfono a 10 dígitos». Vacío lo quita. Es la misma regla que en Equipo. Al guardar los datos, un aviso al centro dice «Perfil guardado». Restablecer la contraseña pide una nueva de al menos 10 caracteres, distinta a la actual, cierra todas las sesiones y vuelve al acceso, igual que el enlace de recuperación. Fuente: diseño V6.5 (parche r9 al spec §7.2 Perfil); la entrada se movió al menú de la cuenta al fusionar con la cabecera.

## Límites actuales

- Editar el teléfono de cada usuario en Equipo: Disponible (V5). El porcentaje de comisión por defecto se edita al crear y en la ficha de cada usuario (V6b); ver [Comisiones](comisiones.md) (COM-RN-15).
- No hay recuperación por correo ni un formulario en el acceso para pedir el enlace: lo genera el Propietario en Equipo, o el operador por consola.
- El alta sigue mostrando la contraseña temporal mientras se escribe. Quien ya entró la cambia en Perfil.
- La consulta de la auditoría por pantalla no existe en Equipo; hoy se ve el historial de cada evento en su pestaña Historial.

## Dónde se ve

- Acceso: `/login`. Después de entrar, Inicio (`/inicio`). Botón «Salir» en el menú.
- Contraseña nueva: `/restablecer?token=…`, con el enlace que entrega el operador.
- Equipo: `/configuracion/equipo` (solo Propietario). Lista con «Editar acceso» y «Archivar», y el formulario «Nuevo usuario».
- Perfil: `/perfil` (cualquier rol con sesión). Nombre, correo, teléfono y restablecer contraseña. Entrada en el menú de la cuenta.
- Operador, en el servidor: `create-owner` y `reset-access`. Ver [comandos del CLI](../tecnica/trabajos.md#comandos-del-cli).

## Referencias

- Spec del producto §1.2, §4.1–§4.4, §5.1, §10; decisiones D-05 y D-20.
- Alcance y plan de la entrega: [V0 base](../superpowers/plans/2026-10-12-v0-foundation.md).
- Pruebas: `tests/unit/authz.test.ts`, `tests/unit/login-throttle.test.ts`, `tests/db/login-throttle.test.ts`, `tests/db/auth.test.ts`, `tests/db/auth-access.test.ts`, `tests/db/ca1-isolation.test.ts`, `tests/db/cli.test.ts`, `tests/db/register-payment.test.ts`.
