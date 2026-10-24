# Acceso y equipo

> Estado: Disponible (V0; V6b: % de comisión en Equipo) · Revisado: 2026-10-24 contra `4bf9087` · Fuente: spec §1.2, §4.1–§4.4, §10

## Qué resuelve

Cada persona del salón entra con su propio correo y contraseña, y solo ve y hace lo que su rol permite. El propietario da de alta a su equipo y decide en qué salones trabaja cada administrador y cada vendedor. Si alguien olvida su contraseña, recupera el acceso con un enlace de un solo uso.

Hay tres roles: Propietario, Administrador y Vendedor. El rol define qué acciones se pueden hacer; los salones asignados definen dónde.

## Quién puede hacerlo

| Acción                                                   | Propietario                                                       | Administrador      | Vendedor           |
| -------------------------------------------------------- | ----------------------------------------------------------------- | ------------------ | ------------------ |
| Iniciar sesión y salir                                   | Sí                                                                | Sí                 | Sí                 |
| Ver los salones y su actividad                           | Sí, todos (también los que se creen después)                      | Sí, en sus salones | Sí, en sus salones |
| Ver el menú Equipo y dar de alta usuarios                | Sí                                                                | No                 | No                 |
| Elegir los salones de un usuario nuevo                   | Sí                                                                | No                 | No                 |
| Cambiar el rol o los salones de un usuario, o archivarlo | Sí, pero hoy sin pantalla (⚠ H-16)                                | No                 | No                 |
| Generar el enlace de recuperación de otro usuario        | Hoy no tiene pantalla: lo genera el operador por consola (⚠ H-17) | No                 | No                 |
| Crear al primer propietario de la instalación            | No: lo crea el operador por consola                               | No                 | No                 |

Detalle por estado: [matriz de permisos de QA](../qa/permisos.md) · spec §4.3.

## Reglas

- **ACC-RN-01** Cada usuario tiene un solo rol: Propietario, Administrador o Vendedor. Las acciones que cada rol puede hacer salen de una lista fija; ninguna se configura por usuario. Fuente: spec §1.2, §4.3, D-05.
- **ACC-RN-02** El Propietario ve todos los salones sin que se le asigne ninguno, y también los salones que se creen después. Fuente: spec §4.2, D-05.
- **ACC-RN-03** El Administrador y el Vendedor solo ven los salones que se les asignaron. Sin ningún salón asignado no ven actividad de ningún salón: Inicio dice «Sin salones asignados» y la ficha de un cliente dice «No tienes salones asignados para crear una reserva.». Fuente: spec §4.2, D-05.
- **ACC-RN-04** Si un Administrador o un Vendedor abre por URL directa un evento de un salón que no tiene asignado, no ve ningún dato: la pantalla responde como si el evento no existiera, así que tampoco revela que existe. Las acciones sobre ese salón se rechazan con «Este salón está fuera de tu alcance». El alcance se calcula en el servidor con la sesión; lo que mande el navegador se ignora. Fuente: spec §4.1, D-20, CA-1.
- **ACC-RN-05** El rol y los salones asignados se leen de nuevo en cada solicitud. Un cambio de salones o de rol vale desde la siguiente pantalla que abre esa persona, sin cerrar sesión. Fuente: spec §4.1.
- **ACC-RN-06** Solo el Propietario gestiona el equipo. El menú Equipo (junto con Empresa, Apariencia y Salones) aparece solo para él. Si un Administrador o un Vendedor abre `/configuracion/equipo` por URL, ve «No tienes permiso para ver esto». Fuente: spec §4.3, D-05.
- **ACC-RN-07** El Propietario da de alta a un usuario desde Equipo con nombre, correo, contraseña temporal de al menos 10 caracteres, rol (Vendedor de inicio; también Administrador o Propietario), salones asignados y porcentaje de comisión por defecto (10 % si no se cambia). Al terminar, la pantalla dice «Usuario creado». El correo se guarda en minúsculas. Si el correo ya existe, no se crea nada y dice «Ese correo ya está registrado». Si falta algo válido, dice, por ejemplo, «La contraseña debe tener al menos 10 caracteres.» o «El correo no es válido.». Si algún salón elegido ya no existe, dice «Algún salón no existe». El alta queda en el registro de auditoría. Fuente: spec §4.3, §10, CA-22. Ver COM-RN-15.
- **ACC-RN-08** El primer Propietario de una instalación lo crea el operador por consola con el comando `create-owner`; no hay registro desde la pantalla. Mientras haya un propietario activo, el comando responde «Ya existe un propietario; usa --allow-additional para crear otro» salvo que el operador pida otro propietario de forma expresa. Un correo ya registrado nunca se convierte en propietario: responde «Ese correo ya está registrado». Fuente: spec §4.4, §10, CA-23.
- **ACC-RN-09** Nadie puede crearse una cuenta por su cuenta: el registro público está deshabilitado y no existe contraseña por defecto ni cuenta de servicio con acceso web. Fuente: spec §10, CA-22.
- **ACC-RN-10** Para entrar se piden correo y contraseña. Si cualquiera de los dos falla, la pantalla dice «Correo o contraseña incorrectos» sin indicar cuál. En producción el sistema limita los intentos a 5 por minuto, y la pantalla sigue mostrando el mismo aviso. Quien ya tiene sesión y abre el acceso pasa directo a Inicio. La sesión dura 7 días. Fuente: spec §10 (seguridad).
- **ACC-RN-11** El enlace de recuperación vale una sola vez y caduca a los 30 minutos. Al abrirlo, la persona escribe una contraseña nueva de al menos 10 caracteres; al guardarla, se cierran todas sus sesiones abiertas, el enlace ya no sirve y la pantalla la lleva al acceso. Un enlace vencido o ya usado se rechaza al guardar con «El enlace no es válido o ya caducó». Si la dirección llega sin un enlace válido, la página dice «El enlace no es válido o ya caducó. Solicita uno nuevo.». Una contraseña corta dice «Mínimo 10 caracteres». Fuente: spec §10, CA-22.
- **ACC-RN-12** ⚠ difiere del spec. Hoy el enlace de recuperación lo genera solo el operador por consola con `reset-access`, que imprime el enlace y deja constancia en la auditoría con el nombre del operador. Si el usuario no existe o está archivado, responde «Usuario no encontrado». El spec añade que el Propietario genere el enlace de otro usuario desde Configuración y que, con correo configurado, cada persona lo pida sola; ninguna de las dos existe en la pantalla. El acceso sigue diciendo «¿Olvidaste tu contraseña? Pide a tu propietario un enlace de recuperación.». Ver H-17. Fuente: spec §4.3, §10, CA-22.
- **ACC-RN-13** ⚠ difiere del spec. Archivar a un usuario cierra todas sus sesiones, lo quita de la lista de Equipo y lo saca de cualquier pantalla: si intenta entrar, vuelve al acceso. Nadie puede archivarse a sí mismo: «No puedes archivar tu propio usuario». Su historial se conserva. Esto existe en el servicio, pero Equipo no tiene botón para archivar. Ver H-16. Fuente: spec §5.2, §7.2.
- **ACC-RN-14** ⚠ difiere del spec. Cambiar el rol de un usuario o reasignar sus salones queda en el registro de auditoría con el valor anterior y el nuevo. Esto existe en el servicio, pero Equipo no tiene pantalla para hacerlo; hoy los salones solo se eligen al dar de alta. Ver H-16. Fuente: spec §4.3, §7.2, D-05.
- **ACC-RN-15** El sistema (el worker y la consola) actúa en todos los salones, pero solo con una lista cerrada de acciones: vencer apartados, completar eventos, enviar mensajes, consultar su estado, generar PDF, limpieza, crear propietario, restablecer acceso y las dos de restauración. Cualquier otra, como registrar un abono, se rechaza con «No tienes permiso para esta acción». La auditoría anota el nombre del trabajo o del comando, y el del operador. Fuente: spec §1.2, §4.4, CA-23.

## Límites actuales

- Equipo solo lista a los usuarios activos y da de alta a uno nuevo. No se puede cambiar el rol, reasignar salones ni archivar desde la pantalla (H-16).
- Editar el teléfono de cada usuario en Equipo: Disponible (V5). El porcentaje de comisión por defecto se edita al crear y en la ficha de cada usuario (V6b); ver [Comisiones](comisiones.md) (COM-RN-15).
- El Propietario no genera enlaces de recuperación y no hay recuperación por correo; todo pasa por el operador (H-17).
- No hay pantalla para que cada persona cambie su propia contraseña ni vea su perfil; el menú «Más» con Perfil es de una entrega posterior (H-43).
- La consulta de la auditoría por pantalla no existe en Equipo; hoy se ve el historial de cada evento en su pestaña Historial.

## Dónde se ve

- Acceso: `/login`. Después de entrar, Inicio (`/inicio`). Botón «Salir» en el menú.
- Contraseña nueva: `/restablecer?token=…`, con el enlace que entrega el operador.
- Equipo: `/configuracion/equipo` (solo Propietario). Lista nombre, rol y salones, y el formulario «Nuevo usuario».
- Operador, en el servidor: `create-owner` y `reset-access`. Ver [comandos del CLI](../tecnica/trabajos.md#comandos-del-cli).

## Referencias

- Spec del producto §1.2, §4.1–§4.4, §5.1, §10; decisiones D-05 y D-20.
- Alcance y plan de la entrega: [V0 base](../superpowers/plans/2026-10-12-v0-foundation.md).
- Pruebas: `tests/unit/authz.test.ts`, `tests/db/auth.test.ts`, `tests/db/auth-access.test.ts`, `tests/db/ca1-isolation.test.ts`, `tests/db/cli.test.ts`, `tests/db/register-payment.test.ts`.
