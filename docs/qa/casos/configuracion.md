# Casos de QA: configuración

> Estado: Disponible (V0, V0.5, V6.5, V8); En construcción (marca pública del catálogo, 1.3.0) · Revisado: 2026-11-26 contra `55ef2c8` · Fuente: spec §2.1, §4.3, §7.1, §7.2, CFG-RN-22; catálogo de [configuración](../../funciones/configuracion.md); [manual del propietario](../../manual/propietario.md); [permisos](../permisos.md)

Casos para los datos de la empresa, los salones, la apariencia y el plan. Solo el Propietario configura la instalación. El plan lo fijan las tres variables de [Preparación](../preparacion.md#1-requisitos-y-arranque-local), no Apariencia. Prepara el entorno con [Preparación](../preparacion.md). El asistente de arranque (V8) tiene sus casos en [Onboarding](onboarding.md).

Lo que hoy no tiene pantalla no tiene caso de camino feliz: las políticas (horas de apartado, anticipo, descuento máximo del Vendedor y liquidación, H-06), editar un salón ya creado (H-15) y el catálogo de paquetes y servicios (H-12). De esas cosas se prueba solo lo que sí se ve, como que no existan los campos y que los valores iniciales se comporten como dice el catálogo.

### QA-CFG-01 — El Propietario llega a Configuración desde Inicio

| Campo        | Valor                                                |
| ------------ | ---------------------------------------------------- |
| Prioridad    | normal                                               |
| Cubre        | [CFG-RN-01](../../funciones/configuracion.md#reglas) |
| Rol          | Propietario                                          |
| Dispositivo  | Ambos                                                |
| Automatizado | no                                                   |

**Precondición:** sesión del Propietario Prueba.

**Pasos:**

1. Abre Inicio y mira el menú.
2. Toca «Calendario» y mira el menú.
3. Toca «Clientes» y mira el menú.
4. Toca «Inicio» para volver.

**Resultado esperado:** En Inicio el menú trae «Inicio», «Calendario», «Clientes», «Empresa», «Apariencia», «Salones» y «Equipo», más «Salir». En «Calendario» y «Clientes» el menú trae «Inicio», «Calendario» y «Clientes», y «Cobros» y «Más» (para el Propietario «Cobros» es un enlace; solo el Vendedor lo ve apagado, con «(próximamente)» o, en móvil, «(pronto)»); no trae enlaces de Configuración. Por eso el Propietario vuelve a Inicio para encontrarlos (H-42).

**Negativos:**

- Como Vendedor, tocar «Cobros» no hace nada.

### QA-CFG-02 — Guardar los datos de la empresa

| Campo        | Valor                                                              |
| ------------ | ------------------------------------------------------------------ |
| Prioridad    | alta                                                               |
| Cubre        | [CFG-RN-02](../../funciones/configuracion.md#reglas)               |
| Rol          | Propietario                                                        |
| Dispositivo  | Ambos                                                              |
| Automatizado | parcial: `tests/db/settings.test.ts` (el servicio, no la pantalla) |

**Precondición:** sesión del Propietario Prueba, en Inicio.

**Pasos:**

1. Toca «Empresa» en el menú.
2. Escribe «Nombre comercial» `Eventos Demo`, «Razón social» `Eventos Demo SA de CV`, «Teléfono» `5500000000`, «Correo» `contacto@ejemplo.test` y «Dirección» `Calle Ejemplo 123`.
3. Toca el primer «Guardar» (el de arriba, debajo de «Zona horaria»).
4. Recarga la página.
5. Abre «Calendario» y mira el nombre de la empresa (arriba en móvil, en el menú lateral en escritorio).
6. Entra como Vendedor Prueba en otra ventana y mira ese mismo lugar.

**Resultado esperado:** Al guardar, un aviso al centro dice «Guardado» y se va solo a los 4 segundos. Tras recargar, los campos conservan lo escrito. El nombre «Eventos Demo» se ve en «Calendario» para el Propietario y también para el Vendedor. No hay campo para el RFC.

**Negativos:**

- Cambia «Nombre comercial» a `A` (un carácter) y toca «Guardar» → «El nombre debe tener al menos 2 caracteres.» y el nombre no cambia.
- Escribe en «Correo» `ana@localhost` y toca «Guardar» → «El correo no es válido.». Si el navegador lo rechaza antes de enviar, ese aviso nativo también cuenta como correcto.
- Escribe en «Teléfono» un número de 21 caracteres → «El teléfono no puede pasar de 20 caracteres.».

### QA-CFG-03 — La zona horaria se fija con la primera reserva

| Campo        | Valor                                                                                                                     |
| ------------ | ------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                      |
| Cubre        | [CFG-RN-04](../../funciones/configuracion.md#reglas) · [CAL-RN-25](../../funciones/calendario-y-disponibilidad.md#reglas) |
| Rol          | Propietario                                                                                                               |
| Dispositivo  | Escritorio                                                                                                                |
| Automatizado | parcial: `tests/db/settings.test.ts`, `tests/db/hold-event.test.ts`                                                       |

**Precondición:** requiere datos preparados: una instalación en la que todavía no se aparta ni se bloquea ninguna fecha (un borrador no cuenta). En una base local usada antes, restablécela con `pnpm db:reset` y repite Preparación.

**Pasos:**

1. En «Empresa», mira el campo «Zona horaria» y el texto debajo. Debe traer `America/Tijuana`.
2. Cambia la «Zona horaria» a `America/Nada` y toca «Guardar».
3. Cámbiala a `America/Mexico_City` y toca «Guardar». Recarga.
4. Crea un borrador para «Ana Ejemplo» y vuelve a «Empresa».
5. Abre el borrador y apártalo (pestaña «Pagos», «Registrar abono», desmarca «Registrar abono ahora» y «Apartar»). Vuelve a «Empresa».

**Resultado esperado:** En el paso 1, debajo del campo dice «Se fija al crear la primera reserva.». En el paso 2, «Zona horaria inválida». En el paso 3, un aviso al centro dice «Guardado» y, al recargar, el campo conserva `America/Mexico_City`. En el paso 4 el campo sigue editable. En el paso 5 el campo aparece apagado, no se puede editar, y debajo dice «Fija desde la primera reserva.». Los demás campos de la empresa siguen editables.

**Negativos:**

- Con la zona fija, el campo está deshabilitado: el aviso «La zona horaria quedó fija al crear la primera reserva» no se alcanza desde la pantalla; lo cubren las pruebas automáticas.

### QA-CFG-04 — Elegir si el contrato se emite solo

| Campo        | Valor                                                                         |
| ------------ | ----------------------------------------------------------------------------- |
| Prioridad    | normal                                                                        |
| Cubre        | [CFG-RN-03](../../funciones/configuracion.md#reglas)                          |
| Rol          | Propietario                                                                   |
| Dispositivo  | Ambos                                                                         |
| Automatizado | parcial: `tests/e2e/v4b-documentos.spec.ts`, `tests/db/auto-contract.test.ts` |

**Precondición:** sesión del Propietario Prueba. El interruptor viene encendido.

**Pasos:**

1. Entra a «Empresa» y baja hasta la sección «Documentos».
2. Mira la casilla «Emitir el contrato automáticamente al confirmar».
3. Desmárcala y toca el «Guardar» de esa sección (el de abajo, distinto al de los datos de la empresa). Recarga.
4. Vuelve a marcarla, toca ese «Guardar» y recarga.

**Resultado esperado:** La casilla viene marcada y debajo dice «Si lo apagas, el contrato se emite desde la pestaña Documentos de cada evento confirmado.». Al guardar, un aviso al centro dice «Guardado». Tras recargar, la casilla conserva el último valor guardado. El efecto sobre el contrato de un evento confirmado se comprueba en los casos del área Documentos.

### QA-CFG-05 — Crear los dos salones de prueba

| Campo        | Valor                                                                                                       |
| ------------ | ----------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                        |
| Cubre        | [CFG-RN-05](../../funciones/configuracion.md#reglas) · [CFG-RN-06](../../funciones/configuracion.md#reglas) |
| Rol          | Propietario                                                                                                 |
| Dispositivo  | Ambos                                                                                                       |
| Automatizado | parcial: `tests/db/venues.test.ts`                                                                          |

**Precondición:** sesión del Propietario Prueba. Si «Salón Jardín Demo» y «Salón Terraza Demo» ya existen, usa otros nombres, por ejemplo «Salón Jardín Demo 2».

**Pasos:**

1. Toca «Salones» en el menú.
2. En «Nuevo salón» escribe «Nombre» `Salón Jardín Demo`, «Capacidad (personas)» `150`, «Cómo se renta» «Día completo», «Montaje (min antes)» `0` y «Limpieza (min después)» `0`. Toca «Crear salón».
3. Repite con «Nombre» `Salón Terraza Demo`, «Capacidad (personas)» `80`, «Cómo se renta» «Por horario», «Montaje (min antes)» `60` y «Limpieza (min después)» `30`.

**Resultado esperado:** Cada vez un aviso al centro dice «Salón creado». En la lista aparecen «Salón Jardín Demo · Día completo · cap. 150» y «Salón Terraza Demo · Horario · cap. 80», cada uno con su botón «Archivar». Las opciones de «Cómo se renta» son solo «Día completo» y «Por horario»; no existe «Turnos». Al apartar, el Jardín no pide horario y la Terraza sí (ver QA-CAL-06 y QA-CAL-07).

### QA-CFG-06 — Nuevo salón rechaza datos inválidos

| Campo        | Valor                                                                                                       |
| ------------ | ----------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                      |
| Cubre        | [CFG-RN-05](../../funciones/configuracion.md#reglas) · [CFG-RN-07](../../funciones/configuracion.md#reglas) |
| Rol          | Propietario                                                                                                 |
| Dispositivo  | Ambos                                                                                                       |
| Automatizado | parcial: `tests/db/venues.test.ts`                                                                          |

**Precondición:** sesión del Propietario Prueba, en «Salones».

**Pasos:**

1. En «Nuevo salón» escribe «Nombre» `A` y toca «Crear salón».
2. Escribe «Nombre» `Salón de prueba`, «Montaje (min antes)» `1441` y toca «Crear salón».
3. El formulario se vació al enviar: vuelve a escribir todos los campos. «Nombre» `Salón de prueba`, «Montaje (min antes)» `0`, «Limpieza (min después)» `1441`. Toca «Crear salón».
4. Vuelve a escribir todos los campos: «Nombre» `Salón de prueba`, «Limpieza (min después)» `0`, «Capacidad (personas)» `100001`. Toca «Crear salón».
5. Vuelve a escribir todos los campos: «Nombre» `Salón de prueba` (así el nombre vacío no frena el envío antes) y `-5` en «Montaje (min antes)». Toca «Crear salón».
6. Lee la ayuda debajo de «Cómo se renta».

**Resultado esperado:** Paso 1: «El nombre debe tener al menos 2 caracteres.». Paso 2: «El montaje no puede pasar de un día.». Paso 3: «La limpieza no puede pasar de un día.». Paso 4: «La capacidad no puede pasar de 100 000.». En ningún caso se crea el salón. Paso 5: frena el campo numérico, no el nombre: el navegador no deja enviar un número negativo; el aviso del servidor «El montaje no puede ser negativo.» solo sale si no se aplica la validación del navegador. Paso 6: dice «Los turnos se configuran al editar el salón (V1).», pero ninguna pantalla edita un salón ya creado (H-15); es lo esperado hoy.

### QA-CFG-07 — Archivar un salón sin reservas apartadas ni confirmadas

| Campo        | Valor                                                |
| ------------ | ---------------------------------------------------- |
| Prioridad    | alta                                                 |
| Cubre        | [CFG-RN-08](../../funciones/configuracion.md#reglas) |
| Rol          | Propietario                                          |
| Dispositivo  | Ambos                                                |
| Automatizado | parcial: `tests/db/venue-reservations.test.ts`       |

**Precondición:** crea «Salón Archivable Demo» (Día completo) en «Salones» y un borrador de «Ana Ejemplo» en ese salón.

**Pasos:**

1. En «Salones», toca «Editar» en «Salón Archivable Demo» y luego «Archivar». Aparece una ventana al centro, con el fondo atenuado; confirma con «Sí, archivar».
2. Abre «Calendario» y mira el selector «Salón». Abre la ficha de «Ana Ejemplo» y mira el formulario «Nueva reserva».
3. Abre el borrador de ese salón desde la ficha de Ana Ejemplo.

**Resultado esperado:** Al tocar «Archivar» aparece una ventana al centro que pregunta «¿Archivar Salón Archivable Demo?» con «Sí, archivar» y «No, conservar»; el botón «Archivar» sigue en su lugar y no se mueve nada debajo. Antes de confirmar, el salón sigue en la lista. Tras «Sí, archivar», sale de la lista. Ya no aparece en el selector «Salón» ni en el de «Nueva reserva». El borrador no se borra: sigue en la ficha y abre normalmente.

### QA-CFG-08 — No se archiva un salón con reservas apartadas o confirmadas

| Campo        | Valor                                                |
| ------------ | ---------------------------------------------------- |
| Prioridad    | alta                                                 |
| Cubre        | [CFG-RN-08](../../funciones/configuracion.md#reglas) |
| Rol          | Propietario                                          |
| Dispositivo  | Ambos                                                |
| Automatizado | parcial: `tests/db/venue-reservations.test.ts`       |

**Precondición:** crea «Salón Ocupado Demo» (Día completo). Aparta en él un evento de «Ana Ejemplo» (cotiza con «Importe libre» y toca «Apartar») y, en otra fecha, un segundo evento de otro cliente.

**Pasos:**

1. Con un solo evento apartado, toca «Editar» en «Salón Ocupado Demo», luego «Archivar» y, en la ventana que aparece al centro, «Sí, archivar».
2. Aparta también el segundo evento y repite «Editar» → «Archivar» → «Sí, archivar».
3. Cancela los dos eventos (pestaña «Acciones» → «Cancelar evento») y archiva otra vez desde «Editar».

**Resultado esperado:** Paso 1: «No puedes archivar este salón: tiene 1 reserva apartada o confirmada. Reprográmalas a otro salón o cancélalas primero.». Paso 2: «No puedes archivar este salón: tiene 2 reservas apartadas o confirmadas. Reprográmalas a otro salón o cancélalas primero.». Mientras tanto el salón sigue en la lista. Paso 3: el salón se archiva y sale de la lista.

### QA-CFG-09 — Cambiar nombre, color y esquema, ver la vista previa y guardar

| Campo        | Valor                                                                                                                                                                      |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                       |
| Cubre        | [CFG-RN-14](../../funciones/configuracion.md#reglas) · [CFG-RN-16](../../funciones/configuracion.md#reglas) · [CFG-RN-18](../../funciones/configuracion.md#reglas) · CA-25 |
| Rol          | Propietario                                                                                                                                                                |
| Dispositivo  | Ambos                                                                                                                                                                      |
| Automatizado | parcial: `tests/db/appearance.test.ts`, `tests/unit/theme-preview.test.ts`                                                                                                 |

**Precondición:** sesión del Propietario Prueba y del Vendedor Prueba en dos ventanas.

**Pasos:**

1. Como Propietario, toca «Apariencia» en el menú de Inicio.
2. Cambia el «Nombre» a `Eventos Demo 2`. En «Color principal» elige un azul oscuro (por ejemplo `#1d4ed8`). En «Esquema» elige «Oscuro».
3. Toca «Vista previa».
4. En la ventana del Vendedor, recarga Inicio.
5. Vuelve a la ventana del Propietario y toca «Guardar». Recarga.
6. Abre «Calendario», «Clientes» y un evento.
7. En la ventana del Vendedor, recarga Inicio.
8. Vuelve a «Apariencia» y elige «Claro»; toca «Guardar».

**Resultado esperado:** Con «Vista previa», el color y el esquema elegidos se ven en la ventana del Propietario (si no cambian de inmediato, recarga; el nombre no entra en la vista previa), y la ventana del Vendedor no cambia (paso 4). Al guardar, un aviso al centro dice «Guardado»; al recargar, la primera pantalla ya sale con el color y el esquema guardados, sin que se vea un destello del anterior. El esquema «Oscuro» cambia los fondos y los textos de todas las pantallas, no solo el menú (H-19). Cada texto se sigue leyendo. El Vendedor ve el nombre «Eventos Demo 2» y los colores nuevos (paso 7). Con «Claro» vuelven los fondos claros.

**Negativos:**

- Un Administrador o un Vendedor no ve «Apariencia» en el menú (ver QA-CFG-14).

### QA-CFG-10 — Un color ilegible se rechaza

| Campo        | Valor                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                |
| Cubre        | [CFG-RN-15](../../funciones/configuracion.md#reglas) · [CFG-RN-16](../../funciones/configuracion.md#reglas) · CA-26 |
| Rol          | Propietario                                                                                                         |
| Dispositivo  | Escritorio                                                                                                          |
| Automatizado | sí: `tests/db/appearance.test.ts` (rechaza `#F5F5F5`), `tests/unit/theme-contrast.test.ts`                          |

**Precondición:** sesión del Propietario Prueba, en «Apariencia» con el esquema «Claro».

**Pasos:**

1. En «Color principal» elige `#F5F5F5` (casi igual al fondo claro). En Chrome, abre el selector de color y escribe el valor en su campo hexadecimal (cambia el formato con la flecha hasta ver HEX); si tu navegador no deja escribirlo, elige el gris más claro, casi blanco.
2. Toca «Vista previa».
3. Toca «Guardar».
4. Recarga la página.

**Resultado esperado:** Pasos 2 y 3: «Ese color no se puede leer sobre el fondo». No se guarda nada: tras recargar, el color y el nombre son los de antes y no se aplicó ninguna vista previa.

### QA-CFG-11 — Poner y cambiar el logo

| Campo        | Valor                                                                                   |
| ------------ | --------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                  |
| Cubre        | [CFG-RN-19](../../funciones/configuracion.md#reglas)                                    |
| Rol          | Propietario                                                                             |
| Dispositivo  | Escritorio                                                                              |
| Automatizado | parcial: `tests/db/appearance-logo-asset.test.ts`, `tests/unit/appearance-logo.test.ts` |

**Precondición:** archivos de prueba que no sean de la empresa: un PNG pequeño, un PDF cualquiera, un archivo `.png` de entre 1 000 001 y 1 040 000 bytes (por ejemplo `head -c 1020000 /dev/zero > logo-grande.png`; si la app lo rechaza por otro motivo, usa una imagen real de ese tamaño) y otro `.png` de 2 MB o más. El límite de la app es 1 000 000 bytes; arriba de aproximadamente 1 MB falla antes el tope de las Server Actions de Next (H-47).

**Pasos:**

1. En «Apariencia», en «Logo», elige el PNG pequeño y toca «Guardar».
2. Recarga y mira la imagen «Logo actual» y la cabecera de la aplicación.
3. Elige otro PNG pequeño distinto y toca «Guardar».
4. Elige el PDF (si el selector de archivos del navegador no deja elegir el PDF, cambia su filtro a todos los archivos; el texto depende del navegador y del sistema) y toca «Guardar».
5. Elige el `.png` de entre 1 000 001 y 1 040 000 bytes y toca «Guardar».
6. Elige el `.png` de 2 MB o más y toca «Guardar».

**Resultado esperado:** Paso 1: un aviso al centro dice «Guardado». Paso 2: se ve el logo en «Logo actual» y en la cabecera de la aplicación, en lugar de las iniciales de la empresa. Paso 3: el logo nuevo sustituye al anterior. Paso 4: «El logo debe ser PNG, JPEG o WebP». Paso 5: «El logo no puede pasar de 1 MB». Paso 6: no sale el mensaje de la app sino un error genérico del framework (anota su texto exacto; es el hallazgo H-47). En los pasos 4 a 6 el logo anterior se conserva. Debajo del campo, un texto recuerda usar PNG o JPEG para que el logo salga en los recibos y contratos.

### QA-CFG-12 — Restablecer la apariencia

| Campo        | Valor                                                        |
| ------------ | ------------------------------------------------------------ |
| Prioridad    | normal                                                       |
| Cubre        | [CFG-RN-17](../../funciones/configuracion.md#reglas) · CA-25 |
| Rol          | Propietario                                                  |
| Dispositivo  | Ambos                                                        |
| Automatizado | parcial: `tests/db/appearance.test.ts`                       |

**Precondición:** en «Apariencia», un nombre distinto del original, un color azul guardado, el esquema «Oscuro» y un logo subido, todo guardado.

**Pasos:**

1. En «Apariencia», lee el texto encima de «Restablecer».
2. Toca «Restablecer». Recarga.

**Resultado esperado:** El texto dice «Vuelve al color y al menú de producto. El nombre no cambia.». Tras restablecer, el color vuelve al de fábrica del producto (el azul `#366EDD`) y el esquema a «Claro»; el nombre no cambia y se quita el logo. El plan no cambia: Apariencia no tiene interruptores ([CFG-RN-17](../../funciones/configuracion.md#reglas)).

### QA-CFG-13 — Apariencia no enciende áreas

| Campo        | Valor                                                                                                                                                              |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Prioridad    | alta                                                                                                                                                               |
| Cubre        | [CFG-RN-14](../../funciones/configuracion.md#reglas) · [CFG-RN-17](../../funciones/configuracion.md#reglas) · [CFG-RN-20](../../funciones/configuracion.md#reglas) |
| Rol          | Propietario                                                                                                                                                        |
| Dispositivo  | Ambos                                                                                                                                                              |
| Automatizado | parcial: `tests/db/appearance.test.ts`                                                                                                                             |

**Precondición:** sesión del Propietario en el plan de la preparación (Max, salvo que el caso diga otro).

**Pasos:**

1. Abre «Apariencia» y recorre el formulario.
2. Cambia el nombre, toca «Guardar» y recarga.
3. Toca «Restablecer» y recarga.

**Resultado esperado:** No hay sección «Módulos» ni casillas de Comisiones, Gastos, Notificaciones o Documentos. «Guardar» y «Restablecer» cambian la marca (nombre, color, esquema, logo) y no el plan: al recargar sigues viendo las áreas de Max (Cobros, Citas, Reportes, Mensajes, Comisiones).

**Negativos:**

- Un Administrador o un Vendedor no llega a «Apariencia» (ver QA-CFG-14). Qué se oculta en Starter y Plus está en QA-CFG-18 y QA-CFG-19.

### QA-CFG-14 — El Administrador y el Vendedor no configuran la instalación

| Campo        | Valor                                                                                                       |
| ------------ | ----------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                        |
| Cubre        | [CFG-RN-01](../../funciones/configuracion.md#reglas) · [CFG-RN-14](../../funciones/configuracion.md#reglas) |
| Rol          | Administrador; repetir con Vendedor                                                                         |
| Dispositivo  | Ambos                                                                                                       |
| Automatizado | parcial: `tests/db/appearance.test.ts`, `tests/db/settings.test.ts`, `tests/db/venues.test.ts`              |

**Precondición:** sesión del Administrador Prueba (y luego del Vendedor Prueba).

**Pasos:**

1. En Inicio, mira el menú.
2. Abre `/configuracion/empresa`, `/configuracion/salones` y `/configuracion/equipo` escribiendo cada dirección.
3. Abre `/configuracion/apariencia`.
4. Mira el nombre y los colores de la aplicación.

**Resultado esperado:** El menú trae solo «Inicio», «Calendario» y «Clientes», más «Salir». En el paso 2, cada dirección muestra «No tienes permiso para ver esto», sin formularios ni datos de la empresa. En el paso 3 ves una página no encontrada (404). El nombre de la empresa y su color se ven igual que para el Propietario.

### QA-CFG-15 — Las políticas no tienen pantalla y traen sus valores iniciales

| Campo        | Valor                                                                                                                                                              |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Prioridad    | alta                                                                                                                                                               |
| Cubre        | [CFG-RN-10](../../funciones/configuracion.md#reglas) · [CFG-RN-11](../../funciones/configuracion.md#reglas) · [CFG-RN-13](../../funciones/configuracion.md#reglas) |
| Rol          | Propietario                                                                                                                                                        |
| Dispositivo  | Ambos                                                                                                                                                              |
| Automatizado | parcial: `tests/unit/balance.test.ts`, `tests/db/settings.test.ts` (los valores iniciales)                                                                         |

**Precondición:** «Ana Ejemplo» con un borrador en «Salón Jardín Demo» en una fecha a 30 días o más. El interruptor del contrato puede estar en cualquier valor.

**Pasos:**

1. Recorre «Empresa», «Apariencia», «Salones» y «Equipo» buscando campos de horas de apartado, anticipo, descuento máximo o días de liquidación.
2. Abre el borrador, toca «Precio», elige «Importe libre», «Cantidad» `1`, «Descripción» `Renta del salón`, «Importe unitario» `10000` y toca «Agregar línea».
3. Toca «Pagos», «Registrar abono», desmarca «Registrar abono ahora» y toca «Apartar». Anota la hora a la que lo hiciste.
4. Lee la cabecera.
5. Toca «Pagos». En «Registrar abono» escribe «Importe» `1999.99` y mira la línea «Saldo después de este abono». Toca «Registrar abono».
6. Escribe «Importe» `0.01`, mira la línea y toca «Registrar abono».

**Resultado esperado:** Paso 1: no existe ningún campo de política; el único interruptor es el contrato automático. Paso 2: «Total contratado» `$10,000.00` y el evento pasa a Cotizado. Paso 4: «Apartado vence:» marca una hora 48 horas después de la que anotaste, y «Liquidar antes del …» marca la fecha 14 días antes del evento. Paso 5: dice «Saldo después de este abono: pendiente $8,000.01 · a favor $0.00», sin «Con este abono el evento queda confirmado.»; tras registrar, el evento sigue Apartado. Paso 6: ahora la línea dice «Con este abono el evento queda confirmado.» y, tras registrar, el evento queda Confirmado (20 % de $10,000.00 son $2,000.00, que ya se alcanzan).

**Negativos:**

- El tope de descuento del Vendedor (5 %, CFG-RN-12) se comprueba en QA-EVT-11.

### QA-CFG-16 — El catálogo no tiene pantalla de edición

| Campo        | Valor                                                                                                                |
| ------------ | -------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                               |
| Cubre        | [CFG-RN-22](../../funciones/configuracion.md#reglas) · [EVT-RN-08](../../funciones/eventos-y-cotizaciones.md#reglas) |
| Rol          | Propietario                                                                                                          |
| Dispositivo  | Escritorio                                                                                                           |
| Automatizado | parcial: `tests/db/catalog.test.ts` (el servicio)                                                                    |

**Precondición:** requiere datos preparados: el catálogo vacío, que es el estado normal de una base nueva (H-12).

**Pasos:**

1. Como Propietario, recorre el menú de Inicio (Empresa, Apariencia, Salones, Equipo) buscando una sección de paquetes o servicios.
2. Abre un borrador de «Ana Ejemplo», toca «Precio» y en «Tipo de línea» elige «Paquete del catálogo».

**Resultado esperado:** No hay ninguna pantalla para crear, editar o archivar paquetes o servicios. En «Precio», con «Paquete del catálogo» elegido, la pantalla dice «El catálogo aún no tiene precios.» y el botón «Agregar línea» está apagado. Es lo esperado hoy (H-12). El Propietario cotiza con «Importe libre».

### QA-CFG-17 — Pantallas de Configuración: carga, vacío, error y contenido extenso

| Campo        | Valor                                                                                                                                                                             |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                              |
| Cubre        | [CFG-RN-02](../../funciones/configuracion.md#reglas) · [CFG-RN-05](../../funciones/configuracion.md#reglas) · [CFG-RN-14](../../funciones/configuracion.md#reglas) · D-25 · CA-25 |
| Rol          | Propietario                                                                                                                                                                       |
| Dispositivo  | Ambos                                                                                                                                                                             |
| Automatizado | parcial: `tests/e2e/layout-mobile.spec.ts` (a 390 px, con datos cortos)                                                                                                           |

**Precondición:** requiere datos preparados para el estado vacío: una instalación sin salones (base nueva, antes de QA-CFG-05). Para lo demás, Preparación completa.

**Pasos:**

1. Sin salones creados, abre «Salones».
2. Crea un salón con «Nombre» `Salon Jardin Con Un Nombre Largo Para Revisar Que Todo Se Acomode En La Pantalla` (80 caracteres). Mira la lista.
3. En «Empresa», escribe en «Nombre comercial» un texto de 80 caracteres sin espacios (por ejemplo, la letra `X` repetida 80 veces), guarda y abre «Calendario».
4. Pon la red del navegador en «3G lenta» y abre «Empresa», «Apariencia» y «Salones». Quita la limitación.
5. Pon la red en «Sin conexión», cambia el «Nombre comercial» y toca «Guardar». Restablece la red y recarga.
6. Solo en tu base local de desarrollo (nunca en staging ni con datos reales), detén PostgreSQL con `docker compose --profile dev stop postgres`, recarga «Empresa», «Salones» y «Apariencia», y vuelve a levantarlo al terminar con `docker compose --profile dev start postgres`.
7. Repite los pasos 1 al 3 en móvil (390×844) y en escritorio (1280 o más).

**Resultado esperado:** Paso 1: la lista dice «Aún no hay salones. Crea el primero.». Paso 2: el nombre largo se parte en líneas y no desborda; «Archivar» sigue visible y tocable. Paso 3: el nombre sin espacios no desplaza la página en horizontal. Paso 4: antes del contenido se ve «Cargando…» (en «Apariencia» la página no muestra aviso propio). Paso 5: la pantalla no dice «Guardado» sin conexión; muestra un aviso de error (anota su texto exacto, porque el comportamiento sin conexión de este formulario no está documentado) y, tras recargar, el nombre guardado es el anterior. Paso 6: con la base detenida no se ve ningún formulario ni dato a medias; se ve una pantalla de error. Hoy no es «Ocurrió un error» sino la pantalla de error por defecto de Next, porque el layout de la aplicación consulta la sesión fuera del límite de `error.tsx` (H-48); anota lo que ves. Al levantarla y recargar vuelve todo. Nada se corta en 390 px ni en 1280 px; las etiquetas se leen y los botones miden al menos 44 px de alto.

### QA-CFG-18 — Qué se ve en Starter

| Campo        | Valor                                                                                                                                                              |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Prioridad    | alta                                                                                                                                                               |
| Cubre        | [CFG-RN-20](../../funciones/configuracion.md#reglas) · [CFG-RN-21](../../funciones/configuracion.md#reglas) · [PAG-RN-06](../../funciones/pagos-y-saldo.md#reglas) |
| Rol          | Propietario; repetir el menú con Vendedor                                                                                                                          |
| Dispositivo  | Ambos                                                                                                                                                              |
| Automatizado | parcial: `tests/unit/plan.test.ts`, `tests/db/plan-caps.test.ts`, `tests/db/starter-account.test.ts`                                                               |

**Precondición:** quien opera arrancó con `PLAN=starter`, `MAX_VENUES=1` y `MAX_USERS=3`. Un salón y los tres usuarios de Preparación (el Propietario cuenta). Sesión del Propietario.

**Pasos:**

1. Mira el menú en Inicio y en «Más».
2. Abre «Apariencia» y «Políticas».
3. En Empresa, busca el contrato automático.
4. Intenta crear un segundo salón.
5. Intenta crear un cuarto usuario.
6. Escribe `/citas`, `/cobros`, `/reportes`, `/mensajes` y `/comisiones`.

**Resultado esperado:** Paso 1: se ven Inicio, Calendario y Clientes. No Cobros, Citas, Reportes, Mensajes ni Comisiones. Inicio muestra la fecha, «Eventos del mes» y los próximos eventos; no «Próximas citas», «Agendar cita», «Cobrado de eventos del mes», «Resultado del mes» ni «Pendiente a 30 días». Paso 2: Apariencia no tiene «Módulos». Políticas muestra las horas de apartado y no el anticipo, el descuento ni los días para liquidar. Paso 3: no está «Emitir el contrato automáticamente al confirmar». Paso 4: «Tu plan permite 1 salón. Archiva uno para crear otro.» Paso 5: «Tu plan permite 3 usuarios. Archiva uno para crear otro.» Paso 6: no se abre la pantalla.

**Negativos:**

- El Vendedor ve el mismo recorte de menú, más la limitación de su rol.

### QA-CFG-19 — Qué se ve en Plus

| Campo        | Valor                                                                                                                                                           |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                            |
| Cubre        | [CFG-RN-20](../../funciones/configuracion.md#reglas) · [CIT-RN-22](../../funciones/citas.md#reglas) · [CAJ-RN-14](../../funciones/caja-gastos-cobros.md#reglas) |
| Rol          | Propietario                                                                                                                                                     |
| Dispositivo  | Ambos                                                                                                                                                           |
| Automatizado | parcial: `tests/unit/plan.test.ts`, `tests/db/plan-gates.test.ts`                                                                                               |

**Precondición:** quien opera arrancó con `PLAN=plus`, `MAX_VENUES=3` y `MAX_USERS=8`. Los datos de Preparación (dos salones y tres usuarios) caben. Sesión del Propietario.

**Pasos:**

1. Mira el menú y Inicio.
2. Abre Políticas, Empresa y Catálogo.
3. Abre Cobros.
4. Escribe `/reportes`, `/mensajes`, `/comisiones` y `/configuracion/plantillas-whatsapp`.

**Resultado esperado:** Paso 1: además de lo de Starter se ven Citas y Cobros. Inicio suma «Próximas citas» y «Cobrado de eventos del mes». No «Resultado del mes» ni «Pendiente a 30 días». Paso 2: Políticas muestra anticipo, descuento y días para liquidar. Empresa muestra el contrato automático. Catálogo está en el menú. Paso 3: Cobros no ofrece registrar un gasto. Paso 4: no se abre la pantalla. Reportes, Mensajes, Comisiones y Plantillas de WhatsApp no están en el menú.

**Negativos:**

- Un abono por transferencia nuevo pide comprobante y queda «En revisión» (QA-PAG-24). En Starter ese abono no pide comprobante (QA-CFG-18 no lo recorre: está en [PAG-RN-06](../../funciones/pagos-y-saldo.md#reglas)).

### QA-CFG-20 — Qué se ve en Max

| Campo        | Valor                                                                                                                                                                     |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                      |
| Cubre        | [CFG-RN-20](../../funciones/configuracion.md#reglas) · [REP-RN-13](../../funciones/panel-y-reportes.md#reglas) · [MSG-RN-22](../../funciones/mensajes-whatsapp.md#reglas) |
| Rol          | Propietario                                                                                                                                                               |
| Dispositivo  | Ambos                                                                                                                                                                     |
| Automatizado | parcial: `tests/unit/plan.test.ts`                                                                                                                                        |

**Precondición:** el arranque de Preparación, `PLAN=max`, `MAX_VENUES=5` y `MAX_USERS=20`. Sesión del Propietario.

**Pasos:**

1. Mira el menú y Inicio.
2. Abre Cobros, Comisiones, Reportes y Mensajes.
3. En Configuración, busca Plantillas de WhatsApp.

**Resultado esperado:** Paso 1: se ve lo de Plus, más Comisiones, Reportes y Mensajes. Inicio suma «Resultado del mes» y «Pendiente a 30 días». Paso 2: Cobros permite un gasto. Comisiones, Reportes y Mensajes abren. Paso 3: Plantillas de WhatsApp está en el menú del Propietario.

**Negativos:**

- El Vendedor no ve Cobros, Reportes ni Mensajes aunque el plan sea Max: eso es de su rol, no del plan.

### QA-CFG-21 — Mostrar un paquete o servicio en la página pública

| Campo        | Valor                                                                                                                        |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                         |
| Cubre        | [CFG-RN-22](../../funciones/configuracion.md#reglas) · [PUB-RN-16](../../funciones/pagina-publica.md#reglas)                 |
| Rol          | Propietario; Administrador y Vendedor para el negativo                                                                       |
| Dispositivo  | Ambos                                                                                                                        |
| Automatizado | parcial: `tests/db/catalog-public.test.ts`, `tests/db/catalog-public-action.test.ts`, `tests/e2e/cotizacion-publica.spec.ts` |

**Precondición:** Plus o Max, con un paquete «Paquete básico» y un servicio «Mesa de dulces» creados. Sesión del Propietario.

**Pasos:**

1. Abre Más → Configuración → «Catálogo» y mira cada fila.
2. Toca el interruptor «Mostrar en la página pública» de «Paquete básico».
3. Recarga la pantalla. Toca el mismo interruptor otra vez.
4. Con «Mesa de dulces» apagada, toca «Editar», cambia el precio y guarda.
5. Enciende «Mesa de dulces» y archívala.

**Resultado esperado:** Paso 1: cada paquete y servicio trae el interruptor apagado («No») con la etiqueta «Mostrar en la página pública» y el texto «Los visitantes de tu página verán este nombre y precio.». Paso 2: el aviso dice «Se muestra en la página pública» y el interruptor queda en «Sí» solo después de ese aviso. Paso 3: tras recargar sigue en «Sí»; al apagarlo, el aviso dice «Ya no se muestra en la página pública» y queda en «No». Paso 4: el precio cambia y la marca sigue como estaba. Paso 5: «Mesa de dulces» sale de la lista y de la página pública.

**Negativos:**

- El Administrador y el Vendedor no ven «Catálogo» en Configuración; si abren la dirección, ven «No tienes permiso para ver esto» ([CFG-RN-01](../../funciones/configuracion.md#reglas)).
- En un servidor Starter, `/configuracion/catalogo` responde «No encontramos esta página.».
- Cada cambio de la marca deja una entrada en la bitácora del paquete o servicio.
