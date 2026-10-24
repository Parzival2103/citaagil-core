# Casos de QA: panel y reportes

> Estado: Disponible (V0–V6a) · Revisado: 2026-10-23 contra `4fef89d` · Fuente: spec §4.2, §7.2 (Inicio); catálogo de [panel y reportes](../../funciones/panel-y-reportes.md); manuales del [vendedor](../../manual/vendedor.md), del [administrador](../../manual/administrador.md) y del [propietario](../../manual/propietario.md); [permisos](../permisos.md)

Casos para lo único que hoy existe de esta área: la pantalla Inicio (tarjeta de fecha, «Eventos del mes», próximas citas y eventos y, para el Propietario y el Administrador, «Pendientes») y el menú que ve cada rol. Las demás cifras, el resto de los pendientes y los reportes están Planeados (V7) y no tienen caso; QA-REP-05 comprueba lo que hoy sí aparece y lo que no. Prepara el entorno con [Preparación](../preparacion.md): un usuario por rol, «Salón Jardín Demo» y «Salón Terraza Demo», con el Vendedor Prueba asignado solo al Jardín y el Administrador Prueba a los dos.

### QA-REP-01 — Inicio del Vendedor: tarjeta de fecha y su único salón

| Campo        | Valor                                                                                                            |
| ------------ | ---------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                             |
| Cubre        | [REP-RN-01](../../funciones/panel-y-reportes.md#reglas) · [ACC-RN-03](../../funciones/acceso-y-equipo.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo)                                                                                     |
| Dispositivo  | Ambos                                                                                                            |
| Automatizado | parcial: `tests/e2e/v5.5-front.spec.ts` (Inicio, con un salón) y `tests/e2e/layout-mobile.spec.ts` (recorre `/inicio` en móvil) |

**Precondición:** sesión abierta del Vendedor Prueba.

**Pasos:**

1. Entra por `/login`. Llegas a Inicio.
2. Escribe la raíz del sitio (la dirección sin ninguna ruta) en la barra de direcciones.
3. Lee el título, la línea de debajo y la tarjeta de fecha.
4. Lee el menú.

**Resultado esperado:** Paso 1 y 2: la raíz lleva a Inicio. Paso 3: el título «Inicio»; debajo, «Salón Jardín Demo» (único salón); una tarjeta con el mes y el día de la semana abreviados, el día grande, «Hoy es», el día largo, el año corto y un icono; no aparece la frase «Hoy es … · Todos tus salones» ni «Salones a tu alcance». La cifra «Eventos del mes», su número y el botón «Ver»; no aparece la explicación «Borradores, cotizados, apartados, confirmados y realizados». Paso 4: el menú trae «Inicio», «Calendario» y «Clientes» y «Salir»; no trae «Empresa», «Apariencia», «Salones» ni «Equipo».

**Negativos:**

- Sin sesión, abrir `/inicio` lleva a `/login`.

### QA-REP-02 — Inicio del Administrador con dos salones

| Campo        | Valor                                                                                                            |
| ------------ | ---------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                           |
| Cubre        | [REP-RN-01](../../funciones/panel-y-reportes.md#reglas) · [ACC-RN-03](../../funciones/acceso-y-equipo.md#reglas) |
| Rol          | Administrador (los dos salones)                                                                                  |
| Dispositivo  | Ambos                                                                                                            |
| Automatizado | no                                                                                                               |

**Precondición:** sesión abierta del Administrador Prueba con los dos salones.

**Pasos:**

1. Abre Inicio.
2. Lee el título y el selector de salón de arriba.
3. Lee el menú.

**Resultado esperado:** El título «Inicio». Inicio no repite la lista de salones: el selector de arriba muestra «Todos tus salones» o el salón elegido; con «Todos», la cifra y las listas suman los dos salones. La tarjeta de fecha muestra la fecha de hoy. El menú trae «Inicio», «Calendario», «Clientes» y «Salir», sin las opciones de Configuración.

### QA-REP-03 — Inicio del Propietario: todos los salones, también los nuevos

| Campo        | Valor                                                                                                            |
| ------------ | ---------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                           |
| Cubre        | [REP-RN-01](../../funciones/panel-y-reportes.md#reglas) · [ACC-RN-02](../../funciones/acceso-y-equipo.md#reglas) |
| Rol          | Propietario                                                                                                      |
| Dispositivo  | Ambos                                                                                                            |
| Automatizado | no                                                                                                               |

**Precondición:** sesión del Propietario Prueba con los dos salones creados.

**Pasos:**

1. Abre Inicio y lee el título, la tarjeta de fecha y el selector de salón.
2. En «Salones» crea «Salón Extra Demo» (Capacidad `50`, «Día completo», montaje y limpieza `0`) con «Crear salón».
3. Vuelve a Inicio desde el menú.

**Resultado esperado:** Paso 1: el título «Inicio» y la tarjeta de fecha; el selector de arriba incluye «Todos tus salones», «Salón Jardín Demo» y «Salón Terraza Demo»; no aparece una lista de salones en la cabecera. El menú trae «Inicio», «Calendario», «Clientes», «Empresa», «Apariencia», «Salones», «Equipo» y «Salir». Paso 3: el selector incluye «Salón Extra Demo» sin haber asignado nada a nadie.

### QA-REP-04 — Inicio sin salones

| Campo        | Valor                                                                                                            |
| ------------ | ---------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                           |
| Cubre        | [REP-RN-01](../../funciones/panel-y-reportes.md#reglas) · [ACC-RN-03](../../funciones/acceso-y-equipo.md#reglas) |
| Rol          | Administrador (sin salones asignados)                                                                            |
| Dispositivo  | Ambos                                                                                                            |
| Automatizado | no                                                                                                               |

**Precondición:** un «Administrador Sin Salones» creado en «Equipo» sin marcar ningún salón.

**Pasos:**

1. Entra como ese Administrador.
2. Lee el título y la línea de debajo.

**Resultado esperado:** El título «Inicio» y, debajo, «Sin salones asignados». Ve el menú de siempre, pero sin actividad de ningún salón (ver QA-ACC-09).

### QA-REP-05 — Inicio trae pocas cifras y solo los pendientes de abonos; no hay reportes

| Campo        | Valor                                                   |
| ------------ | ------------------------------------------------------- |
| Prioridad    | normal                                                  |
| Cubre        | [REP-RN-01](../../funciones/panel-y-reportes.md#reglas) |
| Rol          | Propietario; repetir con Administrador y Vendedor       |
| Dispositivo  | Ambos                                                   |
| Automatizado | no                                                      |

**Precondición:** una instalación con eventos, abonos y apartados vencidos (por ejemplo, los de los casos de [Pagos y saldo](pagos-y-saldo.md)).

**Pasos:**

1. En Inicio, busca tarjetas con números, gráficas, la sección «Pendientes» y el selector de salón.
2. Abre «Calendario» o «Clientes» y mira las dos últimas opciones del menú.
3. Escribe en la barra de direcciones `/reportes`, `/cobros` y `/mas`.
4. Como Propietario, escribe `/prototipo/inicio` y lee el encabezado.

**Resultado esperado:** Paso 1: la cifra «Eventos del mes» con su número y el botón «Ver», «Próximas citas» y «Próximos eventos»; la tarjeta no repite la explicación de qué estados suman; ninguna otra cifra ni gráfica. El Propietario y el Administrador ven «Pendientes» solo si hay abonos por revisar («Abonos por revisar (n)») o un apartado vencido con abono en revisión; el Vendedor nunca la ve. Con más de un salón hay selector de salón. Paso 2: las dos últimas opciones son «Cobros» y «Más»; «Más» abre su menú. «Cobros» está deshabilitada para el Vendedor, con «(próximamente)» al lado en escritorio y «(pronto)» en móvil, y es un enlace para el Propietario y el Administrador. Paso 3: `/reportes` y `/mas` dan página no encontrada (404); `/cobros` también la da al Vendedor, mientras que el Propietario y el Administrador ven «Cobros» (ver QA-PAG-28). Paso 4: si tu instalación está en modo `dev` o `rehearsal`, se ve una propuesta visual con datos de ejemplo que no es la pantalla del producto; en una instalación de producción, esa propuesta no se muestra.

### QA-REP-06 — Inicio con nombres largos, red lenta y base detenida

| Campo        | Valor                                                                  |
| ------------ | ---------------------------------------------------------------------- |
| Prioridad    | normal                                                                 |
| Cubre        | [REP-RN-01](../../funciones/panel-y-reportes.md#reglas) · D-25 · CA-25 |
| Rol          | Propietario                                                            |
| Dispositivo  | Ambos                                                                  |
| Automatizado | parcial: `tests/e2e/v5.5-front.spec.ts` (Inicio a 390 px) y `tests/e2e/layout-mobile.spec.ts` (recorre `/inicio` en móvil) |

**Precondición:** un usuario con el nombre `Usuario Con Un Nombre Largo Para Revisar Que Todo Se Acomode Bien Ahora` (80 caracteres) y el Propietario con 12 salones de nombres largos de 60 caracteres (créalos en «Salones»; es lento: reduce a 6 y anótalo).

**Pasos:**

1. Con la red en «3G lenta», entra como ese usuario y abre Inicio. Quita la limitación.
2. Lee el título y la línea del salón.
3. Como Propietario, abre Inicio y comprueba el selector de salón.
4. Repite en móvil (390×844) y en escritorio (1280 o más).
5. Solo en tu base local de desarrollo (nunca en staging ni con datos reales), detén PostgreSQL con `docker compose --profile dev stop postgres`, recarga Inicio y vuélvelo a levantar al terminar con `docker compose --profile dev start postgres`.

**Resultado esperado:** Paso 1: antes de la cabecera puede verse el esqueleto de carga (título y tarjeta); después la página aparece completa. Paso 2: el nombre largo se parte en líneas y no se corta; la tarjeta de fecha no desborda. Paso 3: el selector incluye los nombres completos y el alcance no se repite en la cabecera. En ninguno de los dos tamaños hay desplazamiento horizontal de la página. Paso 5: con la base detenida se ve una pantalla de error; hoy no es «Ocurrió un error» sino la pantalla de error por defecto de Next (H-48); anota lo que ves. Al levantar la base y recargar vuelve Inicio.
