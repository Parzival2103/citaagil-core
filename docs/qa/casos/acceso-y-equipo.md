# Casos de QA: acceso y equipo

> Estado: Disponible (V0) · Revisado: 2026-10-23 contra `4fef89d` · Fuente: spec §4.1–§4.4, §10; catálogo de [acceso y equipo](../../funciones/acceso-y-equipo.md); [manual del propietario](../../manual/propietario.md); [permisos](../permisos.md)

Casos para entrar, salir, recuperar la contraseña, dar de alta a las personas del equipo y comprobar que cada una ve solo sus salones. Antes de empezar, prepara el entorno con [Preparación](../preparacion.md): un usuario por rol, «Salón Jardín Demo» y «Salón Terraza Demo», y el Vendedor Prueba asignado solo al Jardín. Las contraseñas las eliges tú, de 10 o más caracteres y que no uses en otro lugar; no se anotan en ningún caso.

Lo que hoy no se puede hacer desde la pantalla no tiene caso de camino feliz: pedir el enlace desde el acceso, sin el Propietario, y cambiar la contraseña cuando ya no es temporal (H-43).

### QA-ACC-01 — Entrar y salir con un usuario válido

| Campo        | Valor                                                        |
| ------------ | ------------------------------------------------------------ |
| Prioridad    | alta                                                         |
| Cubre        | [ACC-RN-10](../../funciones/acceso-y-equipo.md#reglas)       |
| Rol          | Vendedor (Salón Jardín Demo)                                 |
| Dispositivo  | Ambos                                                        |
| Automatizado | parcial: `tests/db/auth.test.ts` (la sesión, no la pantalla) |

**Precondición:** Vendedor Prueba creado, sin sesión abierta en ese navegador.

**Pasos:**

1. Abre `/login`. Ves el título «Cita Ágil».
2. Escribe el «Correo» y la «Contraseña» del Vendedor Prueba.
3. Toca «Entrar».
4. En Inicio, al final del menú (abajo en móvil, a la izquierda en escritorio), toca «Salir».
5. Vuelve a entrar y abre «Calendario». Toca «Salir» en la barra de arriba, a la derecha.

**Resultado esperado:** Mientras se envía, el botón dice «Entrando…». Después ves Inicio con el título «Inicio», la tarjeta de fecha y, debajo, «Salón Jardín Demo». Al tocar «Salir» (en Inicio y en Calendario) llegas otra vez a la pantalla «Cita Ágil».

**Negativos:**

- Sin sesión, abre `/inicio` → te lleva a `/login`. Lo mismo con `/calendario` y `/clientes`.
- Después de «Salir», toca «Atrás» en el navegador y recarga → sigue sin dejarte ver Inicio.
- Con la red en «3G lenta» y sin sesión, abre `/login`: antes del formulario puede verse «Cargando…». Quita la limitación al terminar.

### QA-ACC-02 — Correo o contraseña incorrectos no dicen cuál falló

| Campo        | Valor                                                  |
| ------------ | ------------------------------------------------------ |
| Prioridad    | alta                                                   |
| Cubre        | [ACC-RN-10](../../funciones/acceso-y-equipo.md#reglas) |
| Rol          | Vendedor (sin sesión)                                  |
| Dispositivo  | Ambos                                                  |
| Automatizado | no                                                     |

**Precondición:** Vendedor Prueba creado, sin sesión abierta.

**Pasos:**

1. Abre `/login`.
2. Escribe el «Correo» del Vendedor Prueba y una «Contraseña» equivocada. Toca «Entrar».
3. Escribe un «Correo» que no existe (por ejemplo `nadie@ejemplo.test`) y cualquier «Contraseña». Toca «Entrar».

**Resultado esperado:** En los dos intentos la pantalla dice «Correo o contraseña incorrectos», con el mismo texto, y sigues en el acceso. No hay diferencia visible entre «el correo no existe» y «la contraseña es otra».

**Negativos:**

- Con el «Correo» correcto y la «Contraseña» vacía, el navegador no deja enviar el formulario (el campo es obligatorio).

### QA-ACC-03 — Límite de intentos de acceso

| Campo        | Valor                                                  |
| ------------ | ------------------------------------------------------ |
| Prioridad    | normal                                                 |
| Cubre        | [ACC-RN-10](../../funciones/acceso-y-equipo.md#reglas) |
| Rol          | Vendedor (sin sesión)                                  |
| Dispositivo  | Escritorio                                             |
| Automatizado | no                                                     |

**Precondición:** requiere esperar o datos preparados: el límite solo corre en una instalación en modo producción (por ejemplo, un entorno de pruebas compartido); con `pnpm dev` no se aplica. Pide acceso al responsable del proyecto.

**Pasos:**

1. Abre `/login`.
2. Escribe el «Correo» del Vendedor Prueba y una «Contraseña» equivocada. Toca «Entrar». Repite hasta completar 5 intentos en menos de un minuto.
3. Haz un sexto intento, ahora con la «Contraseña» correcta.
4. Espera un minuto y vuelve a intentar con la «Contraseña» correcta.

**Resultado esperado:** En el sexto intento la pantalla dice «Demasiados intentos. Vuelve a intentar en un minuto.» y no entras, aunque la contraseña sea la correcta. Después de esperar un minuto, entras y ves Inicio.

### QA-ACC-04 — Con sesión abierta, el acceso lleva directo a Inicio

| Campo        | Valor                                                  |
| ------------ | ------------------------------------------------------ |
| Prioridad    | normal                                                 |
| Cubre        | [ACC-RN-10](../../funciones/acceso-y-equipo.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo)                           |
| Dispositivo  | Móvil 390×844                                          |
| Automatizado | no                                                     |

**Precondición:** sesión abierta del Vendedor Prueba.

**Pasos:**

1. Escribe `/login` en la barra de direcciones y abre la página.

**Resultado esperado:** No ves el formulario; pasas directo a Inicio con la tarjeta de fecha y «Salón Jardín Demo» debajo del título.

### QA-ACC-05 — Nadie se crea una cuenta por su cuenta

| Campo        | Valor                                                                   |
| ------------ | ----------------------------------------------------------------------- |
| Prioridad    | alta                                                                    |
| Cubre        | [ACC-RN-09](../../funciones/acceso-y-equipo.md#reglas) · CA-22          |
| Rol          | Sin sesión                                                              |
| Dispositivo  | Ambos                                                                   |
| Automatizado | parcial: `tests/db/auth.test.ts` (rechaza el registro público por HTTP) |

**Precondición:** sin sesión abierta.

**Pasos:**

1. Abre `/login` y busca un enlace o botón para crear una cuenta.
2. Prueba las direcciones `/registro` y `/signup`.

**Resultado esperado:** En el acceso solo hay «Correo», «Contraseña» y «Entrar», más el texto «¿Olvidaste tu contraseña? Pide a tu propietario un enlace de recuperación.». No hay enlace de registro. Las dos direcciones responden con una página no encontrada.

### QA-ACC-06 — Ver al equipo

| Campo        | Valor                                                                                                           |
| ------------ | --------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                          |
| Cubre        | [ACC-RN-02](../../funciones/acceso-y-equipo.md#reglas) · [ACC-RN-06](../../funciones/acceso-y-equipo.md#reglas) |
| Rol          | Propietario                                                                                                     |
| Dispositivo  | Ambos                                                                                                           |
| Automatizado | parcial: `tests/db/auth-access.test.ts`                                                                         |

**Precondición:** Propietario Prueba, Administrador Prueba (los dos salones), Vendedor Prueba (solo Jardín) y un usuario creado sin marcar salones (ver QA-ACC-09).

**Pasos:**

1. Entra como Propietario. En Inicio, toca «Equipo» en el menú.

**Resultado esperado:** Ves el título «Equipo» y una tarjeta por usuario con «nombre · rol»: «Propietario Prueba · Propietario» con «Todos los salones»; «Administrador Prueba · Administrador» con «Salón Jardín Demo, Salón Terraza Demo»; «Vendedor Prueba · Vendedor» con «Salón Jardín Demo»; y quien no tiene salones, con «Sin salones asignados». Debajo está el formulario «Nuevo usuario». La lista no trae a nadie archivado.

**Negativos:**

- La lista nunca queda vacía: el Propietario siempre aparece. No hay un estado vacío que revisar.

### QA-ACC-07 — Dar de alta a un Vendedor y que pueda entrar

| Campo        | Valor                                                                                                                                                                            |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                             |
| Cubre        | [ACC-RN-01](../../funciones/acceso-y-equipo.md#reglas) · [ACC-RN-07](../../funciones/acceso-y-equipo.md#reglas) · [ACC-RN-03](../../funciones/acceso-y-equipo.md#reglas) · CA-22 |
| Rol          | Propietario                                                                                                                                                                      |
| Dispositivo  | Ambos                                                                                                                                                                            |
| Automatizado | parcial: `tests/db/auth-access.test.ts`                                                                                                                                          |

**Precondición:** «Salón Jardín Demo» y «Salón Terraza Demo» creados. Abre una ventana privada para el usuario nuevo.

**Pasos:**

1. Entra como Propietario. En Inicio, toca «Equipo».
2. En «Nuevo usuario», escribe el «Nombre» `Vendedor Dos` y el «Correo» `Vendedor.Dos@Ejemplo.test`.
3. Escribe una «Contraseña temporal (mínimo 10)» de prueba. El campo muestra lo que escribes.
4. Deja «Rol» en «Vendedor» (es la opción inicial). En «Salones asignados (no aplica a propietario)» marca solo «Salón Jardín Demo».
5. Toca «Crear usuario».
6. En la ventana privada, entra en `/login` con `vendedor.dos@ejemplo.test` (en minúsculas) y esa contraseña.

**Resultado esperado:** Al terminar, un aviso al centro dice «Usuario creado». En la lista aparece «Vendedor Dos · Vendedor» con «Salón Jardín Demo». El nuevo usuario entra y, antes de Inicio, ve «Elige tu contraseña» (ver QA-ACC-19); al guardar la suya ve Inicio con la tarjeta de fecha y «Salón Jardín Demo» debajo del título; no ve «Equipo» en el menú.

**Negativos:**

- Repite el paso 2 al 5 con el mismo correo → «Ese correo ya está registrado» y no aparece un segundo «Vendedor Dos». El mismo correo en otras mayúsculas dice lo mismo.
- Escribe una contraseña de 9 caracteres → el navegador no deja enviar el formulario y marca el campo «Contraseña temporal (mínimo 10)». El aviso del servidor «La contraseña debe tener al menos 10 caracteres.» solo sale si el navegador no aplica su propia validación.

### QA-ACC-08 — El alcance de cada rol sobre los salones

| Campo        | Valor                                                                                                                  |
| ------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                   |
| Cubre        | [ACC-RN-02](../../funciones/acceso-y-equipo.md#reglas) · [ACC-RN-03](../../funciones/acceso-y-equipo.md#reglas) · CA-1 |
| Rol          | Propietario, Administrador y Vendedor (Salón Jardín Demo)                                                              |
| Dispositivo  | Ambos                                                                                                                  |
| Automatizado | parcial: `tests/db/ca1-isolation.test.ts`                                                                              |

**Precondición:** los usuarios de Preparación. Abre una ventana privada por rol.

**Pasos:**

1. Entra como Propietario. En «Salones», crea «Salón Extra Demo» (todo en sus valores iniciales) con «Crear salón».
2. Abre Inicio con el Propietario, con el Administrador Prueba y con el Vendedor Prueba, uno por uno.
3. Con cada uno, abre «Calendario».

**Resultado esperado:** El Propietario ve en Inicio los tres salones, incluido el que acabas de crear. El Administrador Prueba ve «Salón Jardín Demo, Salón Terraza Demo» y no el Extra. El Vendedor Prueba ve solo «Salón Jardín Demo». En «Calendario», el selector «Salón» del Propietario trae «Todos» y los tres salones; el del Administrador, «Todos» y sus dos; el Vendedor, con un solo salón, no ve selector.

**Negativos:**

- Ni el Administrador ni el Vendedor ven «Salón Extra Demo» en ningún selector, aunque recarguen la página.

### QA-ACC-09 — Un usuario sin salones asignados no ve actividad

| Campo        | Valor                                                                                                                                                      |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                       |
| Cubre        | [ACC-RN-03](../../funciones/acceso-y-equipo.md#reglas) · [CLI-RN-09](../../funciones/clientes.md#reglas) · [CLI-RN-10](../../funciones/clientes.md#reglas) |
| Rol          | Vendedor (sin salones asignados)                                                                                                                           |
| Dispositivo  | Ambos                                                                                                                                                      |
| Automatizado | parcial: `tests/db/auth-access.test.ts`                                                                                                                    |

**Precondición:** el cliente «Ana Ejemplo» con al menos un borrador en «Salón Jardín Demo». Un usuario «Vendedor Sin Salón» creado en «Equipo» sin marcar ningún salón (hoy no se puede corregir después, H-16).

**Pasos:**

1. Entra como Propietario y crea a «Vendedor Sin Salón» (rol «Vendedor», ningún salón marcado). En la lista debe decir «Sin salones asignados».
2. En una ventana privada, entra como «Vendedor Sin Salón».
3. Mira Inicio y abre «Calendario» en el mes del borrador.
4. Abre «Clientes», busca «Ana Ejemplo» y abre su ficha.
5. Abre «Calendario», toca un día libre, escribe «Nombre» `Carla Ejemplo` y «Teléfono» `5500000004` en «Nueva reserva» y toca «Guardar borrador».

**Resultado esperado:** Inicio dice «Sin salones asignados». El calendario no pinta puntos en ningún día. La ficha de Ana Ejemplo se abre (los clientes son de toda la empresa), pero dice «Sin eventos registrados», «Sin pagos registrados» y, en vez del formulario «Nueva reserva», «No tienes salones asignados para crear una reserva.». Paso 5: dice «Elige un salón» y no se crea ningún borrador ni cliente.

### QA-ACC-10 — Vendedor abre por URL directa un evento de un salón no asignado (CA-1)

| Campo        | Valor                                                                                                                                                                    |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Prioridad    | alta                                                                                                                                                                     |
| Cubre        | [ACC-RN-04](../../funciones/acceso-y-equipo.md#reglas) · [EVT-RN-05](../../funciones/eventos-y-cotizaciones.md#reglas) · CA-1                                            |
| Rol          | Vendedor (solo Salón Jardín Demo); repetir con un Administrador asignado solo al Jardín                                                                                  |
| Dispositivo  | Ambos                                                                                                                                                                    |
| Automatizado | parcial: `tests/db/ca1-isolation.test.ts` (la consulta, no la pantalla); ver [Cubierto solo por pruebas automáticas](../README.md#cubierto-solo-por-pruebas-automáticas) |

**Precondición:** un borrador de «Ana Ejemplo» en «Salón Terraza Demo», creado por el Propietario. Copia su dirección `/eventos/…` de la barra del navegador. Para el paso 6 hace falta un segundo administrador asignado solo al Jardín (Preparación, apartado 2).

**Pasos:**

1. Entra como Vendedor Prueba (solo Jardín).
2. Pega la dirección del evento de «Salón Terraza Demo» en la barra y ábrela.
3. Abre `/eventos/no-existe`.
4. Abre «Calendario» en el mes de ese borrador (con un solo salón no hay selector de salón).
5. Abre «Clientes», la ficha de «Ana Ejemplo» y mira «Eventos».
6. Repite del paso 1 al 5 con el Administrador asignado solo al Jardín.
7. Entra como Propietario y abre la misma dirección.

**Resultado esperado:** En los pasos 2 y 3 la pantalla es la misma: una página no encontrada (404), sin el nombre del cliente, el salón, la fecha ni ningún importe, y sin decir que el evento existe. En «Calendario» el borrador de Terraza no aparece en ningún día ni en «Agenda». En la ficha, «Eventos» no lo lista (o dice «Sin eventos registrados» si era el único). El Propietario sí abre el evento.

**Negativos:**

- El mensaje «Este salón está fuera de tu alcance» no se alcanza desde la pantalla, porque el Vendedor no puede abrir el evento ni elegir el salón. Lo cubren las pruebas automáticas.

### QA-ACC-11 — El Propietario ve todos los salones y abre cualquier evento

| Campo        | Valor                                                                                                                  |
| ------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                                 |
| Cubre        | [ACC-RN-02](../../funciones/acceso-y-equipo.md#reglas) · [EVT-RN-05](../../funciones/eventos-y-cotizaciones.md#reglas) |
| Rol          | Propietario                                                                                                            |
| Dispositivo  | Escritorio                                                                                                             |
| Automatizado | parcial: `tests/db/ca1-isolation.test.ts`                                                                              |

**Precondición:** un borrador en «Salón Jardín Demo» y otro en «Salón Terraza Demo», sin asignar ningún salón al Propietario.

**Pasos:**

1. Entra como Propietario y mira Inicio.
2. Abre «Calendario» y elige cada salón en «Salón», luego «Todos».
3. Abre el evento de cada salón desde la hoja del día.

**Resultado esperado:** Inicio lista todos los salones. El calendario muestra los dos eventos con «Todos» y solo el de cada salón al elegirlo. Los dos eventos abren con su cabecera completa; nunca ves una página no encontrada por falta de alcance.

### QA-ACC-12 — Administrador y Vendedor no ven ni abren Equipo

| Campo        | Valor                                                                                                           |
| ------------ | --------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                            |
| Cubre        | [ACC-RN-06](../../funciones/acceso-y-equipo.md#reglas) · [ACC-RN-07](../../funciones/acceso-y-equipo.md#reglas) |
| Rol          | Vendedor; repetir con Administrador                                                                             |
| Dispositivo  | Ambos                                                                                                           |
| Automatizado | parcial: `tests/db/auth-access.test.ts` (un administrador no puede crear usuarios)                              |

**Precondición:** sesión del Vendedor Prueba (y luego del Administrador Prueba).

**Pasos:**

1. En Inicio, mira las opciones del menú.
2. Abre `/configuracion/equipo` escribiendo la dirección.

**Resultado esperado:** El menú trae solo «Inicio», «Calendario» y «Clientes», más «Salir». Al abrir la dirección ves «No tienes permiso para ver esto» y ninguna lista de usuarios ni el formulario «Nuevo usuario».

### QA-ACC-13 — Restablecer la contraseña con el enlace del operador

| Campo        | Valor                                                                                                                   |
| ------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                    |
| Cubre        | [ACC-RN-11](../../funciones/acceso-y-equipo.md#reglas) · [ACC-RN-12](../../funciones/acceso-y-equipo.md#reglas) · CA-22 |
| Rol          | Vendedor (Salón Jardín Demo)                                                                                            |
| Dispositivo  | Ambos                                                                                                                   |
| Automatizado | parcial: `tests/db/auth.test.ts`, `tests/db/cli.test.ts`                                                                |

**Precondición:** el enlace lo genera el Propietario en Equipo → «Editar» → «Generar enlace de recuperación», o una persona con acceso a la terminal: `OPERATOR=tu-nombre pnpm cli reset-access --email <correo del Vendedor Prueba>`. Copia el enlace. Genera uno nuevo para cada vez que lo uses. El Vendedor Prueba tiene una sesión abierta en otro navegador.

**Pasos:**

1. Abre el enlace en una ventana privada. Ves el título «Nueva contraseña».
2. Escribe una contraseña nueva de prueba en «Nueva contraseña (mínimo 10)». Toca «Guardar».
3. En la pantalla de acceso, entra con la contraseña nueva.
4. En el otro navegador, donde había una sesión abierta, recarga Inicio.
5. Vuelve a abrir el mismo enlace y toca «Guardar» con otra contraseña.
6. Abre `/restablecer` sin ningún enlace.

**Resultado esperado:** Al guardar, la pantalla te lleva al acceso. Con la contraseña nueva entras y ves Inicio. El otro navegador ya no tiene sesión: te manda al acceso. En el paso 5 dice «El enlace no es válido o ya caducó». En el paso 6 dice «El enlace no es válido o ya caducó. Solicita uno nuevo.».

**Negativos:**

- Con la contraseña vieja, el acceso dice «Correo o contraseña incorrectos».
- Un enlace con más de 30 minutos (requiere esperar) dice «El enlace no es válido o ya caducó» al guardar.
- Una contraseña de 9 caracteres: el navegador no deja enviar el formulario. El aviso «Mínimo 10 caracteres» solo sale si no se aplica la validación del navegador.
- En la terminal, `reset-access` con un correo que no existe responde «Usuario no encontrado» y no imprime ningún enlace.

### QA-ACC-14 — La pantalla de acceso manda a pedir el enlace al propietario

| Campo        | Valor                                                  |
| ------------ | ------------------------------------------------------ |
| Prioridad    | normal                                                 |
| Cubre        | [ACC-RN-12](../../funciones/acceso-y-equipo.md#reglas) |
| Rol          | Propietario                                            |
| Dispositivo  | Escritorio                                             |
| Automatizado | no                                                     |

**Precondición:** Propietario Prueba.

**Pasos:**

1. Sin sesión, abre `/login` y lee el texto debajo del botón.
2. Entra como Propietario, abre «Equipo» y «Editar» en una persona.

**Resultado esperado:** El acceso dice «¿Olvidaste tu contraseña? Pide a tu propietario un enlace de recuperación.». En la hoja de «Editar» está «Generar enlace de recuperación». Al tocarlo aparece el enlace para copiarlo. No se envía por correo. El operador también puede generarlo por consola.

### QA-ACC-15 — Crear un propietario por consola y sus rechazos

| Campo        | Valor                                                          |
| ------------ | -------------------------------------------------------------- |
| Prioridad    | alta                                                           |
| Cubre        | [ACC-RN-08](../../funciones/acceso-y-equipo.md#reglas) · CA-23 |
| Rol          | Operador (terminal)                                            |
| Dispositivo  | Escritorio                                                     |
| Automatizado | sí: `tests/db/cli.test.ts`                                     |

**Precondición:** la base local migrada y ya con un propietario activo, el Propietario Prueba (Preparación, apartado 2, es el camino feliz de este comando). Esto prueba solo los rechazos y no crea usuarios.

**Pasos:**

1. En la terminal del repositorio ejecuta `OPERATOR=tu-nombre pnpm cli create-owner --email otro.propietario@ejemplo.test --name "Otro Propietario" --password '<contraseña de prueba>'`.
2. Ejecuta el mismo comando con `--allow-additional` y con el correo del Vendedor Prueba en `--email`.

**Resultado esperado:** El paso 1 responde «Ya existe un propietario; usa --allow-additional para crear otro» y no crea a nadie. El paso 2 responde «Ese correo ya está registrado». En «Equipo», el Vendedor Prueba sigue siendo «Vendedor» y no hay un segundo propietario.

### QA-ACC-16 — Inicio y Equipo con nombres largos y con la red lenta

| Campo        | Valor                                                                                |
| ------------ | ------------------------------------------------------------------------------------ |
| Prioridad    | normal                                                                               |
| Cubre        | D-25 · CA-25                                                                         |
| Rol          | Propietario                                                                          |
| Dispositivo  | Ambos                                                                                |
| Automatizado | parcial: `tests/e2e/layout-mobile.spec.ts` (sin desbordes a 390 px con datos cortos) |

**Precondición:** Preparación completa.

**Pasos:**

1. Como Propietario, en «Equipo» crea un usuario con el «Nombre» `Vendedor Con Un Nombre Largo Para Revisar Que Todo Se Acomode En La Pantalla Hoy` (80 caracteres), rol «Vendedor» y asignado a «Salón Jardín Demo». En «Salones» crea un salón con el «Nombre» `Salon Jardin Con Un Nombre Largo Para Revisar Que Todo Se Acomode En La Pantalla` (80 caracteres).
2. En el navegador, activa la limitación de red («3G lenta» en las herramientas del navegador) y abre «Equipo». Quita la limitación.
3. En móvil (390×844) y en escritorio (1280 o más), revisa Inicio y «Equipo». Haz lo mismo entrando como el usuario de nombre largo.

**Resultado esperado:** Con la red lenta, antes de la lista se ve el esqueleto de carga. Con los nombres largos no hay desplazamiento horizontal de la página en ninguno de los dos tamaños; los textos se parten en líneas. El título «Inicio» y el nombre largo del salón se leen completos. Todo se puede tocar (alto mínimo de 44 px) y las etiquetas siguen visibles.

**Negativos:**

- En «Equipo» el usuario de nombre largo muestra «nombre · rol» en una tarjeta que no se sale de la pantalla.

### QA-ACC-17 — Sin conexión al crear un usuario

| Campo        | Valor                                                         |
| ------------ | ------------------------------------------------------------- |
| Prioridad    | normal                                                        |
| Cubre        | [ACC-RN-07](../../funciones/acceso-y-equipo.md#reglas) · D-25 |
| Rol          | Propietario                                                   |
| Dispositivo  | Ambos                                                         |
| Automatizado | no                                                            |

**Precondición:** sesión del Propietario, en «Equipo».

**Pasos:**

1. Llena «Nuevo usuario» con un nombre y un correo que no existan, una contraseña de prueba, «Vendedor» y un salón.
2. En las herramientas del navegador pon la red en «Sin conexión».
3. Toca «Crear usuario».
4. Restablece la conexión y recarga «Equipo».

**Resultado esperado:** La pantalla nunca dice «Usuario creado» mientras no hay conexión. Verás un aviso de error (anota su texto exacto en el reporte; el comportamiento sin conexión de este formulario no está documentado). Al recargar, el usuario no está en la lista porque no se creó.

### QA-ACC-18 — Tope de intentos por correo

| Campo        | Valor                                                  |
| ------------ | ------------------------------------------------------ |
| Prioridad    | normal                                                 |
| Cubre        | [ACC-RN-10](../../funciones/acceso-y-equipo.md#reglas) |
| Rol          | Vendedor (sin sesión)                                  |
| Dispositivo  | Móvil 390×844                                          |
| Automatizado | sí: `tests/db/login-throttle.test.ts`                  |

**Precondición:** requiere esperar o datos preparados: una instalación que no sea de desarrollo (por ejemplo, el entorno de pruebas compartido). El tope por dirección de red corta a los 5 intentos por minuto, así que entre cada tanda de 5 hay que esperar un minuto. Pide acceso al responsable del proyecto. Usa un correo que no sea el del Propietario.

**Pasos:**

1. Abre `/login`.
2. Escribe el «Correo» del Vendedor Prueba y una «Contraseña» equivocada. Toca «Entrar». Haz 5 intentos, espera un minuto y haz otros 5.
3. Espera un minuto y haz un intento más, ahora con la «Contraseña» correcta.
4. Escribe el «Correo» y la «Contraseña» de otro usuario de prueba y toca «Entrar».

**Resultado esperado:** En el paso 3 la pantalla dice «Demasiados intentos con este correo. Vuelve a intentar en N minutos.», con N entre 1 y 15, y no entras aunque la contraseña sea la correcta. En el paso 4 el otro usuario entra y ve Inicio. Pasados 15 minutos desde el primer fallo, el Vendedor Prueba entra con su contraseña.

### QA-ACC-19 — Primer acceso con contraseña temporal: elegir la propia y llegar a Inicio

| Campo        | Valor                                                  |
| ------------ | ------------------------------------------------------ |
| Prioridad    | alta                                                   |
| Cubre        | [ACC-RN-07](../../funciones/acceso-y-equipo.md#reglas) |
| Rol          | Vendedor (recién dado de alta)                         |
| Dispositivo  | Ambos                                                  |
| Automatizado | sí: `tests/e2e/acceso/primer-acceso.spec.ts`           |

**Precondición:** el Propietario acaba de dar de alta a «Vendedor Tres» con una «Contraseña temporal (mínimo 10)» y «Salón Jardín Demo» (QA-ACC-07). Ventana privada nueva, sin sesión. Para que el caso valga como prueba del hallazgo H-0019, hazlo en una instalación recién creada y la primera vez que ese usuario entra.

**Pasos:**

1. Abre `/inicio`. Te lleva a `/login`.
2. Escribe el «Correo» de Vendedor Tres y la contraseña temporal. Toca «Entrar».
3. En «Elige tu contraseña», escribe una «Nueva contraseña (mínimo 10)» distinta de la temporal y repítela en «Confirmar contraseña». Toca «Guardar».
4. Abre `/cambiar-contrasena` escribiendo la dirección.

**Resultado esperado:** Paso 2: ves «Elige tu contraseña» con el texto «La contraseña con la que entraste es temporal. Elige una nueva para continuar.». Paso 3: ves Inicio, con la tarjeta «Hoy es …» y las acciones «Nueva reserva» y «Agendar cita». En ningún paso aparece una pantalla que diga «This page couldn’t load» con «Reload» y «Back»; si aparece, anota en qué paso, la hora, si el texto de abajo dice «A server error occurred» y el «Digest» que muestre, y avisa al responsable (H-0019). Paso 4: te lleva de vuelta a Inicio, no vuelve a pedir contraseña. Al salir y volver a entrar, la contraseña nueva entra y la temporal ya no.

**Negativos:**

- Escribe la misma contraseña temporal como nueva → «Elige una contraseña distinta a la temporal».
- «Nueva contraseña» y «Confirmar contraseña» distintas → «Las contraseñas no coinciden».
- Una contraseña de 9 caracteres → el navegador no deja enviar el formulario y marca el campo.
