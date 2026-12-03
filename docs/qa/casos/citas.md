# Casos de QA: citas

> Estado: Disponible (V5) · Revisado: 2026-10-22 contra `41f7f78` · Fuente: spec §2.1, §3.5, §4.2, §4.3, §5.4, §7.2, D-07, D-24; catálogo de [citas](../../funciones/citas.md); alcance y plan de implementación de V5; [permisos](../permisos.md)

V5 ya está en `main`, pero estos casos todavía no se contrastaron con la pantalla real: ejecútalos y corrige lo que difiera.

Estos casos están escritos antes del código: salen de la página de [citas](../../funciones/citas.md) y del plan de implementación de V5 (se escribieron antes de que V5 llegara a `main`). Todo lo que describen como resultado puede cambiar. Los textos que la página de funciones fija van entre comillas; los que solo trae el plan de implementación llevan «el plan prevé». Al ejecutar cada caso, corrige lo que la pantalla real diga distinto y pasa «Automatizado» de `no` a la prueba que lo cubra, si existe (hay pruebas de V5 en `tests/db`, `tests/unit` y `tests/e2e/v5-citas.spec.ts`).

Prepara el entorno con [Preparación](../preparacion.md): un usuario por rol, «Salón Jardín Demo» y «Salón Terraza Demo», el Vendedor Prueba asignado solo al Jardín, el cliente «Ana Ejemplo» y el worker corriendo. Los avisos de WhatsApp de estas citas se prueban en [Mensajes de WhatsApp](mensajes-whatsapp.md). Una cita no aparta ni ocupa el salón, así que usa fechas cualesquiera, siempre en el futuro. Dos cosas no se reproducen a mano: dos altas del mismo vendedor que llegan a la vez (CA-15) y que el sistema por sí solo nunca crea una cita; las cubrirán las pruebas de base de datos que prevé V5.

### QA-CIT-01 — Agendar una cita desde la ficha del cliente

| Campo        | Valor                                                                                                                                                                                                                                                                                   |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                                                                                                                    |
| Cubre        | [CIT-RN-01](../../funciones/citas.md#reglas) · [CIT-RN-02](../../funciones/citas.md#reglas) · [CIT-RN-03](../../funciones/citas.md#reglas) · [CIT-RN-05](../../funciones/citas.md#reglas) · [CIT-RN-06](../../funciones/citas.md#reglas) · [CIT-RN-19](../../funciones/citas.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo)                                                                                                                                                                                                                                                            |
| Dispositivo  | Móvil 390×844                                                                                                                                                                                                                                                                           |
| Automatizado | no                                                                                                                                                                                                                                                                                      |

**Precondición:** «Ana Ejemplo» creada. El Vendedor Prueba no tiene otras citas en el horario que vas a usar.

**Pasos:**

1. Como Vendedor Prueba, abre la ficha de «Ana Ejemplo», toca la pestaña «Citas» y luego «Nueva cita».
2. Revisa los campos: el cliente ya viene puesto. Elige «Tipo» «Visita», una «Fecha» de mañana, «Hora» `10:00`. Deja la «Duración (minutos)» como viene. Elige el «Salón» «Salón Jardín Demo». Escribe «Notas» `Quiere ver el jardín`.
3. Toca «Agendar cita».
4. Abre el menú «Más» y toca «Citas». Busca la cita. Abre también «Calendario» en esa fecha.

**Resultado esperado:** Paso 1: la sección «Citas» ya no dice «Disponible en una próxima entrega.»; trae «Nueva cita». Paso 2: el plan prevé los campos `Nombre`, `Teléfono`, `Tipo`, `Fecha`, `Hora`, `Duración (minutos)`, `Salón`, `Vendedor`, `Fecha de interés`, `Notas`; la duración viene en 60 minutos; el Vendedor no puede elegir otro vendedor, la cita es suya. Paso 3: mientras se envía, el botón dice «Agendando…»; después se abre el detalle de la cita con la insignia «Programada», «Visita», «Ana Ejemplo», el salón, las notas y la hora. Paso 4: «Citas» lista la cita agrupada por día, con la hora, el cliente, «Visita», el salón y la insignia de estado. La cita no aparece en «Calendario»: no aparta ni ocupa la fecha.

**Negativos:**

- No hay botón para convertir la cita en un evento: el Vendedor crea el evento aparte desde la ficha del cliente.

### QA-CIT-02 — Dar de alta al cliente dentro de la cita y el teléfono repetido

| Campo        | Valor                                                                                          |
| ------------ | ---------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                         |
| Cubre        | [CIT-RN-02](../../funciones/citas.md#reglas) · [CLI-RN-04](../../funciones/clientes.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo)                                                                   |
| Dispositivo  | Ambos                                                                                          |
| Automatizado | no                                                                                             |

**Precondición:** «Ana Ejemplo» con el teléfono `5500000000`. No existe ningún cliente con el teléfono `5500000030`.

**Pasos:**

1. Abre la pantalla «Nueva cita» desde «Más» → «Citas».
2. Escribe «Teléfono» `5500000000`, sin tocar nada más.
3. Toca «Usar este cliente» y agenda la cita.
4. Abre otra «Nueva cita» y escribe «Nombre» `Carla Ejemplo` y «Teléfono» `5500000030`. Agéndala.
5. Abre «Clientes» y busca `5500000030`.

**Resultado esperado:** Paso 2: aparece «Ya existe un cliente con este teléfono:» con «Ana Ejemplo · 5500000000» y el botón «Usar este cliente». Paso 3: la cita queda a nombre de Ana Ejemplo y no se crea otro cliente. Paso 4: la cita se agenda y crea al cliente nuevo. Paso 5: hay un solo «Carla Ejemplo».

**Negativos:**

- Repite el paso 4 con «Teléfono» `+52 55 0000 0031`: se agenda y el cliente queda con `5500000031`. Con `+1 555 123 4567` dice «Teléfono a 10 dígitos» y no se crea nada.
- La «Fecha» de la cita no deja elegir un día anterior a hoy. El aviso del servidor «Elige hoy o un día posterior» solo sale si el navegador no aplica ese mínimo, y lo cubre `tests/db/schedule-appointment.test.ts`.

### QA-CIT-03 — Una llamada sin salón y con otra duración

| Campo        | Valor                                                                                                                                                                                     |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                                                                                                    |
| Cubre        | [CIT-RN-01](../../funciones/citas.md#reglas) · [CIT-RN-03](../../funciones/citas.md#reglas) · [CIT-RN-04](../../funciones/citas.md#reglas) · [CIT-RN-21](../../funciones/citas.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo)                                                                                                                                                              |
| Dispositivo  | Ambos                                                                                                                                                                                     |
| Automatizado | no                                                                                                                                                                                        |

**Precondición:** «Ana Ejemplo» creada.

**Pasos:**

1. En «Nueva cita» elige a Ana Ejemplo, «Tipo» «Llamada», la fecha de pasado mañana, «Hora» `12:00`, «Duración (minutos)» `30`, y deja el «Salón» en «Sin salón».
2. Toca «Agendar cita».
3. Abre «Citas» y la cita.

**Resultado esperado:** La cita se crea. En la lista y en el detalle dice «Llamada» y «Sin salón», y la duración es de 30 minutos. La duración por defecto de las demás citas sigue siendo de 60.

### QA-CIT-04 — El mismo vendedor no puede tener dos citas encimadas

| Campo        | Valor                                                                                               |
| ------------ | --------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                |
| Cubre        | [CIT-RN-07](../../funciones/citas.md#reglas) · [CIT-RN-08](../../funciones/citas.md#reglas) · CA-15 |
| Rol          | Vendedor (Salón Jardín Demo)                                                                        |
| Dispositivo  | Ambos                                                                                               |
| Automatizado | no                                                                                                  |

**Precondición:** una cita del Vendedor Prueba mañana de `10:00` a `11:00` (60 minutos).

**Pasos:**

1. Como Vendedor Prueba, agenda otra cita mañana a las `10:30` con 60 minutos. Toca «Agendar cita».
2. Cambia la hora a `11:00` y vuelve a tocar.
3. Cambia la hora a `09:30` con 60 minutos.

**Resultado esperado:** Paso 1: no se agenda. La pantalla dice «Se encima con otra cita del mismo vendedor el» con la fecha larga «a las 10:00.» (así lo prevé el plan), y un texto que pide elegir otra hora (el plan prevé «Elige otra hora: el vendedor ya tiene una cita en ese horario.»). El Vendedor no ve ningún botón «Agendar de todos modos» ni campo de motivo. Paso 2: se agenda, porque la cita nueva empieza justo cuando termina la otra. Paso 3: se encima con la primera (de `09:30` a `10:30`) y no se agenda.

### QA-CIT-05 — Agendar de todos modos, con motivo (Administrador y Propietario)

| Campo        | Valor                                                                                               |
| ------------ | --------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                |
| Cubre        | [CIT-RN-08](../../funciones/citas.md#reglas) · [CIT-RN-06](../../funciones/citas.md#reglas) · CA-15 |
| Rol          | Administrador; repetir con Propietario                                                              |
| Dispositivo  | Escritorio                                                                                          |
| Automatizado | no                                                                                                  |

**Precondición:** una cita del Vendedor Prueba mañana de `10:00` a `11:00`.

**Pasos:**

1. Como Administrador Prueba, abre «Nueva cita». Elige a Ana Ejemplo, el «Vendedor» «Vendedor Prueba», mañana a las `10:30`. Toca «Agendar cita».
2. Escribe «Motivo para encimar» `Cliente pidió esa hora` y toca el botón, que ahora dice «Agendar de todos modos».
3. Abre el detalle de la cita nueva.

**Resultado esperado:** Paso 1: «Se encima con otra cita del mismo vendedor el … a las 10:00.», aparece el campo «Motivo para encimar» y el botón pasa a «Agendar de todos modos». Paso 2: la cita se agenda. Paso 3: el detalle dice «Encimada con permiso: Cliente pidió esa hora» (el plan prevé ese texto), y el hecho queda en la auditoría.

### QA-CIT-06 — Dos vendedores pueden tener citas a la misma hora en el mismo salón

| Campo        | Valor                                                |
| ------------ | ---------------------------------------------------- |
| Prioridad    | normal                                               |
| Cubre        | [CIT-RN-05](../../funciones/citas.md#reglas) · CA-15 |
| Rol          | Administrador                                        |
| Dispositivo  | Escritorio                                           |
| Automatizado | no                                                   |

**Precondición:** un segundo vendedor, «Vendedor Dos», asignado al Salón Jardín Demo.

**Pasos:**

1. Como Administrador Prueba, agenda mañana a las `16:00` una cita en «Salón Jardín Demo» para el Vendedor Prueba.
2. Agenda otra, a la misma hora y en el mismo salón, para «Vendedor Dos».
3. Abre «Calendario» en esa fecha.

**Resultado esperado:** Las dos citas se agendan sin aviso. El Calendario no muestra ninguna: las citas no ocupan el salón.

### QA-CIT-07 — Cada persona ve solo las citas de su alcance

| Campo        | Valor                                                                                                                                             |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                              |
| Cubre        | [CIT-RN-15](../../funciones/citas.md#reglas) · [CIT-RN-21](../../funciones/citas.md#reglas) · [CIT-RN-04](../../funciones/citas.md#reglas) · CA-1 |
| Rol          | Vendedor (Salón Jardín Demo); Administrador de solo el Jardín; Propietario                                                                        |
| Dispositivo  | Ambos                                                                                                                                             |
| Automatizado | no                                                                                                                                                |

**Precondición:** una cita del Vendedor Prueba en «Salón Jardín Demo»; una cita de «Vendedor Dos» sin salón (comparte el Jardín con el Vendedor Prueba); una cita de un «Vendedor Terraza», asignado solo a «Salón Terraza Demo», en la Terraza. Un Administrador con solo el Jardín.

**Pasos:**

1. Como Vendedor Prueba, abre «Citas» en el día de las tres citas.
2. Pega por su dirección (`/citas/…`) el identificador de la cita de «Vendedor Dos» y el de la del Vendedor Terraza.
3. Como el Administrador del Jardín, abre «Citas» en ese día y filtra por «Vendedor».
4. Como Propietario, abre «Citas».

**Resultado esperado:** Paso 1: la propia con cliente y detalle; la de «Vendedor Dos» en alcance como fila (fecha, hora, salón si hay, estado y vendedor; sin cliente, teléfono ni notas). Paso 2: la de «Vendedor Dos» abre como fila con el mismo detalle; la del Vendedor Terraza responde como no encontrada, sin datos de la cita. Paso 3: las del Jardín y la sin salón de «Vendedor Dos» (comparte salón con el Vendedor Prueba); no la de la Terraza; el filtro «Vendedor» las separa. Paso 4: las tres, con el nombre del vendedor en cada fila. Las listas no cuentan las citas que quedan fuera de alcance.

### QA-CIT-08 — Reprogramar una cita

| Campo        | Valor                                                                                                                                      |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Prioridad    | alta                                                                                                                                       |
| Cubre        | [CIT-RN-10](../../funciones/citas.md#reglas) · [CIT-RN-11](../../funciones/citas.md#reglas) · [CIT-RN-07](../../funciones/citas.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo)                                                                                                               |
| Dispositivo  | Móvil 390×844                                                                                                                              |
| Automatizado | no                                                                                                                                         |

**Precondición:** una cita del Vendedor Prueba mañana a las `10:00` y otra a las `13:00` ese día.

**Pasos:**

1. Abre el detalle de la cita de las `10:00` y toca «Reprogramar».
2. Escribe «Nueva fecha» (pasado mañana), «Nueva hora» `12:00` y toca «Guardar nueva hora».
3. Reprograma de nuevo a las `13:00` del día de la otra cita.
4. Toca «Editar datos», cambia las «Notas» y guarda.

**Resultado esperado:** Paso 1: el plan prevé los textos `Nueva fecha` y `Nueva hora` y el botón `Guardar nueva hora`. Paso 2: la cita queda con la fecha y la hora nuevas (la hora junto a «60 minutos») y la insignia «Programada»; «Nueva fecha» no deja elegir un día anterior a hoy (el aviso del servidor «Elige hoy o un día posterior» lo cubre `tests/db/appointment-lifecycle.test.ts`). Paso 3: se encima con la otra cita del mismo vendedor y no se guarda («Se encima con otra cita del mismo vendedor el … a las 13:00.»); la propia cita no cuenta contra sí misma. Paso 4: «Editar» cambia las notas sin tocar la fecha ni la hora.

### QA-CIT-09 — Editar los datos sin reprogramar

| Campo        | Valor                                        |
| ------------ | -------------------------------------------- |
| Prioridad    | normal                                       |
| Cubre        | [CIT-RN-11](../../funciones/citas.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo)                 |
| Dispositivo  | Ambos                                        |
| Automatizado | no                                           |

**Precondición:** una cita Programada de tipo «Visita» con salón «Salón Jardín Demo». Para ver el efecto sobre los avisos: ver QA-MSG-04.

**Pasos:**

1. Abre el detalle y toca «Editar datos».
2. Cambia el «Tipo» a «Llamada», el «Salón» a «Sin salón», la «Fecha de interés» y las «Notas». Guarda.
3. Busca en el formulario algún campo para cambiar la fecha, la hora o la duración.

**Resultado esperado:** Paso 2: la cita guarda los cambios. Paso 3: ese formulario no trae fecha, hora ni duración: cambiarlas es siempre «Reprogramar».

### QA-CIT-10 — Cancelar una cita

| Campo        | Valor                                                                                       |
| ------------ | ------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                        |
| Cubre        | [CIT-RN-10](../../funciones/citas.md#reglas) · [CIT-RN-14](../../funciones/citas.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo)                                                                |
| Dispositivo  | Ambos                                                                                       |
| Automatizado | no                                                                                          |

**Precondición:** una cita Programada del Vendedor Prueba.

**Pasos:**

1. Abre el detalle y toca «Cancelar cita».
2. Lee el resumen. Toca la opción para no cancelar (el plan prevé un botón de cerrar).
3. Vuelve a tocar «Cancelar cita», escribe «Motivo de la cancelación» `Cliente avisó que no llega` y toca «Sí, cancelar la cita».
4. Busca acciones en la cita cancelada.

**Resultado esperado:** Paso 2: un resumen con el cliente, la fecha y la hora; la cita sigue Programada. Paso 3: mientras se envía, el botón dice «Cancelando…» (el plan lo prevé) y la cita queda «Cancelada». Paso 4: la cita sigue visible con su historial y no se borra; ya no ofrece «Reprogramar», «Cancelar cita», «Marcar realizada» ni «No asistió».

### QA-CIT-11 — Cerrar una cita solo desde su hora de inicio

| Campo        | Valor                                                                                       |
| ------------ | ------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                      |
| Cubre        | [CIT-RN-12](../../funciones/citas.md#reglas) · [CIT-RN-10](../../funciones/citas.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo)                                                                |
| Dispositivo  | Ambos                                                                                       |
| Automatizado | no                                                                                          |

**Precondición:** requiere esperar o datos preparados: dos citas del Vendedor Prueba que empiezan en 10 minutos. Espera a que empiece la primera. Los avisos pendientes al cerrar la cita se prueban en [QA-MSG-06](mensajes-whatsapp.md) (CIT-RN-13).

**Pasos:**

1. Abre el detalle de la primera cita antes de su hora de inicio y toca «Marcar realizada».
2. Espera a la hora de inicio, recarga y toca «Marcar realizada».
3. Abre la segunda cita, ya iniciada, y toca «No asistió».
4. Busca acciones en las dos citas cerradas.

**Resultado esperado:** Paso 1: «Podrás cerrarla cuando empiece la cita.» (así lo prevé el plan) y la cita sigue Programada. Paso 2: queda «Realizada». Paso 3: queda «No asistió». Paso 4: ninguna ofrece reprogramar, cancelar ni reabrirse: los estados son finales.

### QA-CIT-12 — Cambiar el vendedor de una cita

| Campo        | Valor                                        |
| ------------ | -------------------------------------------- |
| Prioridad    | normal                                       |
| Cubre        | [CIT-RN-06](../../funciones/citas.md#reglas) |
| Rol          | Administrador; el Vendedor como contraste    |
| Dispositivo  | Escritorio                                   |
| Automatizado | no                                           |

**Precondición:** una cita Programada del Vendedor Prueba; «Vendedor Dos» asignado al mismo salón.

**Pasos:**

1. Como Administrador Prueba, abre el detalle de la cita y toca «Cambiar vendedor». Elige «Vendedor Dos», escribe el motivo y confirma.
2. Como Vendedor Prueba, abre «Citas» y busca la cita.
3. Como Vendedor Dos, abre «Citas».
4. Como Vendedor Dos, abre el detalle de una cita de otro vendedor, que copiaste como Administrador.

**Resultado esperado:** Paso 1: el vendedor de la cita cambia y el hecho queda en la auditoría con el motivo. Paso 2: la cita ya no aparece. Paso 3: aparece. Paso 4: el Vendedor no ve «Cambiar vendedor» y la cita de otro vendedor es una página no encontrada. Si el cambio dejara al nuevo vendedor con una cita encimada, el sistema lo rechaza igual que al agendar.

### QA-CIT-13 — Un vendedor sin teléfono: la cita se agenda con un aviso

| Campo        | Valor                                        |
| ------------ | -------------------------------------------- |
| Prioridad    | normal                                       |
| Cubre        | [CIT-RN-18](../../funciones/citas.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo)                 |
| Dispositivo  | Ambos                                        |
| Automatizado | no                                           |

**Precondición:** el Vendedor Prueba sin teléfono registrado en «Equipo».

**Pasos:**

1. Como Vendedor Prueba, abre «Nueva cita».
2. Lee el formulario sobre el botón y agenda la cita.

**Resultado esperado:** El formulario dice «No recibirá avisos por WhatsApp» (el plan prevé: «No recibirá avisos por WhatsApp: el vendedor no tiene teléfono registrado.») y la cita se crea igual. El efecto sobre los avisos está en QA-MSG-09.

### QA-CIT-14 — La lista de Citas: día, semana y estados vacíos

| Campo        | Valor                                        |
| ------------ | -------------------------------------------- |
| Prioridad    | normal                                       |
| Cubre        | [CIT-RN-21](../../funciones/citas.md#reglas) |
| Rol          | Administrador                                |
| Dispositivo  | Ambos                                        |
| Automatizado | no                                           |

**Precondición:** citas de dos vendedores en tres días distintos de la misma semana. Un día de la semana sin citas.

**Pasos:**

1. Abre «Más» → «Citas».
2. Toca «Semana» y luego «Día».
3. Toca «Anterior», «Siguiente» y «Hoy».
4. Elige un día sin citas.

**Resultado esperado:** Cada fila trae la hora, el cliente, «Visita» o «Llamada», el salón o «Sin salón», el estado en texto y, para el Administrador, el vendedor. «Semana» agrupa por día con la fecha larga; «Día» muestra uno. Los botones de periodo mueven la lista. En un día sin citas, el plan prevé «Sin citas en estos días.» con un enlace «Agenda una» que lleva a «Nueva cita».

### QA-CIT-15 — La sección «Citas» de la ficha y «Próximas citas» en Inicio

| Campo        | Valor                                                                                       |
| ------------ | ------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                      |
| Cubre        | [CIT-RN-19](../../funciones/citas.md#reglas) · [CIT-RN-20](../../funciones/citas.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo); repetir con Administrador                                     |
| Dispositivo  | Ambos                                                                                       |
| Automatizado | no                                                                                          |

**Precondición:** seis citas Programadas futuras del Vendedor Prueba con «Ana Ejemplo» y una de otro vendedor. Un cliente sin citas.

**Pasos:**

1. Como Vendedor Prueba, abre Inicio.
2. Abre la ficha de «Ana Ejemplo» y toca la pestaña «Citas».
3. Abre la ficha del cliente sin citas.
4. Cancela las seis citas del Vendedor Prueba y abre Inicio.

**Resultado esperado:** Paso 1: la tarjeta «Próximas citas» lista las 5 más próximas Programadas en su alcance: las propias con cliente y detalle; si la del otro vendedor entra en el cupo y comparte alcance, como fila (fecha, hora, salón si hay, estado y vendedor; sin cliente, teléfono ni notas). Paso 2: la sección lista las citas del cliente en su alcance —propias con detalle y la de un compañero en alcance como fila con fecha, hora, salón si hay, estado y vendedor—, con «Nueva cita». Paso 3: la ficha sin citas dice «Sin citas registradas». Paso 4: «No tienes citas próximas», la frase de las citas que agendes y el botón «Nueva cita». Para el Administrador, la tarjeta suma las de su alcance.

### QA-CIT-16 — En Plus las citas siguen y no nacen avisos

| Campo        | Valor                                                                                               |
| ------------ | --------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                              |
| Cubre        | [CIT-RN-22](../../funciones/citas.md#reglas) · [CFG-RN-20](../../funciones/configuracion.md#reglas) |
| Rol          | Propietario; Vendedor                                                                               |
| Dispositivo  | Escritorio                                                                                          |
| Automatizado | parcial: `tests/db/plan-gates.test.ts`                                                              |

**Precondición:** quien opera arrancó con `PLAN=plus`, `MAX_VENUES=3` y `MAX_USERS=8`. Sesión del Propietario Prueba.

**Pasos:**

1. Como Vendedor Prueba, agenda una cita, reprográmala y ciérrala.
2. Mira el detalle de la cita y «Más».

**Resultado esperado:** Paso 1: la cita se agenda, se reprograma y se cierra. Paso 2: no nacen avisos y «Mensajes» no está en el menú (QA-MSG-20). En Starter, Citas no está (QA-CFG-18).

### QA-CIT-17 — La hora de la cita sale en la zona horaria de la empresa

| Campo        | Valor                                        |
| ------------ | -------------------------------------------- |
| Prioridad    | normal                                       |
| Cubre        | [CIT-RN-17](../../funciones/citas.md#reglas) |
| Rol          | Propietario                                  |
| Dispositivo  | Escritorio                                   |
| Automatizado | no                                           |

**Precondición:** requiere datos preparados: una instalación sin ninguna reserva ni bloqueo, para que la zona horaria de «Empresa» siga editable (CFG-RN-04).

**Pasos:**

1. Anota la «Zona horaria» de «Empresa».
2. Agenda una cita mañana a las `10:00`.
3. Vuelve a «Empresa» y mira el campo de la zona horaria.
4. Abre la cita.

**Resultado esperado:** Paso 3: el campo sigue editable: crear una cita no bloquea el cambio de zona (a diferencia de apartar una fecha). Paso 4: la cita muestra las `10:00` en la zona de la empresa con que se creó.

### QA-CIT-18 — Citas con muchos datos, nombres largos y estados de pantalla

| Campo        | Valor                                                       |
| ------------ | ----------------------------------------------------------- |
| Prioridad    | alta                                                        |
| Cubre        | [CIT-RN-21](../../funciones/citas.md#reglas) · D-25 · CA-25 |
| Rol          | Administrador; Vendedor                                     |
| Dispositivo  | Ambos                                                       |
| Automatizado | no                                                          |

**Precondición:** un cliente con el nombre `Cliente Con Un Nombre Largo Para Revisar Que Todo Se Acomode Bien En La Pantalla` (80 caracteres) y 30 citas en una semana, de varios vendedores. Crear 30 citas a mano es lento: calcula un buen rato.

**Pasos:**

1. Con la red en «3G lenta», abre «Citas» en la vista «Semana». Quita la limitación.
2. Baja por toda la lista y abre una cita del cliente con el nombre largo.
3. Repite en móvil (390×844) y en escritorio (1280 o más), con el Administrador y con el Vendedor.
4. Abre «Citas» en un día sin ninguna.
5. Solo en tu base local de desarrollo (nunca en staging ni con datos reales), detén PostgreSQL con `docker compose --profile dev stop postgres`, recarga y vuélvelo a levantar al terminar con `docker compose --profile dev start postgres`.

**Resultado esperado:** Paso 1: la página aparece completa al terminar de cargar. Paso 2: los nombres largos se parten en líneas y cada fila se puede tocar. En ninguno de los dos tamaños hay desplazamiento horizontal de la página. Paso 4: el estado vacío con el enlace para agendar. Paso 5: con la base detenida se ve una pantalla de error; hoy no es «Ocurrió un error» sino la pantalla de error por defecto de Next (H-48); anota lo que ves.
