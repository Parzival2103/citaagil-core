# Casos de QA: eventos y cotizaciones

> Estado: Disponible (V1, V2, V3) · Revisado: 2026-11-23 contra `bc01dc0` · Fuente: spec §3.1, §3.2, §4.3, §5.6, §7.2; catálogo de [eventos y cotizaciones](../../funciones/eventos-y-cotizaciones.md); [manual del vendedor](../../manual/vendedor.md) y [del administrador](../../manual/administrador.md); [permisos](../permisos.md)

Casos para guardar un borrador, abrir un evento, capturar sus datos, armar y corregir el precio, ver su historial y cambiar de vendedor. Apartar, confirmar, reprogramar y cancelar son del área [Calendario y disponibilidad](calendario-y-disponibilidad.md). Prepara el entorno con [Preparación](../preparacion.md).

El catálogo de paquetes y servicios no tiene pantalla (H-12). Mientras esté vacío, el Propietario y el Administrador cotizan con «Importe libre» y el Vendedor no puede cotizar nada. Los casos que necesitan un paquete llevan «requiere datos preparados» en la precondición: un programador debe cargar «Paquete Básico Demo» a `$12,000.00` en la base local (ver Preparación, apartado 3). Los demás usan «Importe libre».

Cambiar el importe de una línea ya guardada no existe (se quita y se agrega otra, H-25). Que dos personas cambien el mismo evento a la vez, la clave de operación repetida y el precio de catálogo que cambia mientras se cotiza no se reproducen a mano; los cubren las pruebas automáticas.

### QA-EVT-01 — Guardar un borrador desde «Nueva reserva»

| Campo        | Valor                                                                                                                                                                                                                                                         |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                                                                                          |
| Cubre        | [EVT-RN-01](../../funciones/eventos-y-cotizaciones.md#reglas) · [EVT-RN-02](../../funciones/eventos-y-cotizaciones.md#reglas) · [EVT-RN-03](../../funciones/eventos-y-cotizaciones.md#reglas) · [EVT-RN-04](../../funciones/eventos-y-cotizaciones.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo)                                                                                                                                                                                                                                  |
| Dispositivo  | Ambos                                                                                                                                                                                                                                                         |
| Automatizado | sí: `tests/e2e/quick-capture.spec.ts` (cliente → captura rápida; fecha tomada), `tests/db/quick-capture.test.ts`                                                                                                                                              |

**Precondición:** sesión del Vendedor Prueba. No existe ningún cliente con el teléfono `5500000004`. El día que vas a tocar no tiene eventos.

**Pasos:**

1. En el menú, toca «Calendario». Si el día libre a 30 días o más cae en otro mes, elígelo con «Mes siguiente» o con el selector de mes.
2. Toca un día libre, a 30 días o más. Se abre la hoja «Nueva reserva».
3. Escribe «Nombre» `Carla Ejemplo` y «Teléfono» `5500000004`. Revisa que la «Fecha de interés» sea el día que tocaste.
4. Lee el texto debajo de los campos.
5. Toca «Guardar borrador».
6. Toca «Completar».
7. Vuelve a «Calendario» y mira ese día.
8. Toca «Nueva reserva» en la cabecera del calendario. Escribe «Nombre» `Dario Ejemplo` y «Teléfono» `5500000008`, escribe en «Fecha de interés» el mismo día del paso 2 y toca «Guardar borrador».

**Resultado esperado:** Paso 2: la hoja se abre sola porque el día no tiene nada; no hay campo «Salón» porque el Vendedor tiene un solo salón. Paso 4: «Al guardar queda como borrador. La fecha no queda apartada.». Paso 5: una ventana al centro, con el fondo atenuado, dice «Guardado como borrador» y «La fecha no está apartada.», con una cruz «Cerrar» y el botón «Completar» (no «Apartar ahora»; H-07); no hay aviso que se vaya solo. Paso 6: se abre el evento con la insignia «Borrador», el cliente «Carla Ejemplo», el salón «Salón Jardín Demo» y el vendedor «Vendedor Prueba». Paso 7: el día tiene un punto de «Pendiente» y no está ocupado, pero ya no admite otra reserva nueva en este salón. Paso 8: «Salón Jardín Demo ya está ocupado el …. Elige otra fecha.» con la fecha larga; el nombre, el teléfono y la fecha siguen escritos, no se crea el borrador y «Dario Ejemplo» no aparece en «Clientes».

**Negativos:**

- Abre «Nueva reserva» de nuevo, llena el nombre y toca «Cerrar» → no se crea ningún borrador.
- Con otro día libre, llena nombre y teléfono y toca «Guardar y continuar»: se abre el evento con la insignia «Borrador», sin ventana intermedia.
- Con otro día libre, toca «Guardar borrador» y luego la cruz «Cerrar» de la ventana (repite con Esc y con un toque en el fondo): la ventana y la hoja se cierran, el calendario queda a la vista y ese día aparece como «Pendiente»; no queda el formulario relleno ni se crea un segundo borrador.
- Escribe un teléfono que ya existe y guarda con Enter o con «Usar este cliente»: guarda como «Guardar borrador» (sale la ventana).
- Repite con «Teléfono» `(550) 000-0005`, `+52 55 0000 0006` o `01 55 0000 0007`: se crea el borrador y el cliente queda con el teléfono en 10 dígitos (`5500000005`, `5500000006`, `5500000007`).
- Toca «Nueva reserva» en la cabecera del calendario: la «Fecha de interés» viene en hoy y el selector no deja elegir un día anterior. El aviso del servidor «Elige hoy o un día posterior» solo sale si el navegador no aplica ese mínimo, y lo cubre `tests/db/quick-capture.test.ts`.
- La hoja no pide «Asistentes»: se capturan después, en «Datos».
- Repite el paso 8 con la fecha de un evento Apartado, Confirmado o Realizado del Jardín, o de un día con bloqueo (datos preparados: [Preparación, «Dos reservas en la misma fecha y salón»](../preparacion.md#dos-reservas-en-la-misma-fecha-y-salón)): el mismo aviso. En «Salón Terraza Demo» (por horario) también avisa aunque el evento sea a otra hora.
- Después del aviso, cambia la «Fecha de interés» a un día libre y toca «Guardar borrador»: se guarda con el nombre y el teléfono que ya estaban escritos.
- Con un teléfono que ya existe y una fecha tomada, sale primero el aviso de fecha; el de teléfono repetido (con «Crear uno nuevo de todos modos») sigue en la hoja y se resuelve al corregir la fecha.

### QA-EVT-02 — Teléfono repetido en la captura rápida

| Campo        | Valor                                                                                                           |
| ------------ | --------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                          |
| Cubre        | [EVT-RN-03](../../funciones/eventos-y-cotizaciones.md#reglas) · [CLI-RN-04](../../funciones/clientes.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo)                                                                                    |
| Dispositivo  | Ambos                                                                                                           |
| Automatizado | sí: `tests/e2e/quick-capture.spec.ts` (teléfono repetido), `tests/e2e/v2-correcciones.spec.ts` (C-7)            |

**Precondición:** «Ana Ejemplo» con el teléfono `5500000000`.

**Pasos:**

1. En «Calendario», toca un día libre. En «Nueva reserva» escribe «Teléfono» `5500000000`, sin tocar nada más.
2. Toca «Usar este cliente».
3. Abre «Clientes» y busca `5500000000`.
4. Repite el paso 1 con «Nombre» `Persona Distinta` y esta vez toca «Guardar borrador».
5. Cambia el «Teléfono» a `5500000099`.
6. Repite el paso 4 con el teléfono `5500000000`, toca «Crear uno nuevo de todos modos» y «Guardar borrador».
7. Como Propietario o Administrador, archiva a «Persona Distinta» en su ficha, para que el teléfono `5500000000` vuelva a tener un solo cliente.

**Resultado esperado:** Paso 1: sin pulsar nada aparece «Ya existe un cliente con este teléfono:» con «Ana Ejemplo · 5500000000» y el botón «Usar este cliente». Paso 2: la ventana dice «Guardado como borrador» y, con «Completar», el evento queda a nombre de Ana Ejemplo. Paso 3: sigue habiendo un solo cliente con ese teléfono. Paso 4: el servidor no guarda y vuelve el aviso, con el botón «Crear uno nuevo de todos modos». Paso 5: el aviso desaparece, porque ya es otro teléfono. Paso 6: se crea el borrador con un cliente nuevo «Persona Distinta», aunque comparte el teléfono con Ana Ejemplo.

### QA-EVT-03 — La captura rápida rechaza datos inválidos

| Campo        | Valor                                                                                                       |
| ------------ | ----------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                      |
| Cubre        | [EVT-RN-03](../../funciones/eventos-y-cotizaciones.md#reglas)                                               |
| Rol          | Vendedor (Salón Jardín Demo)                                                                                |
| Dispositivo  | Ambos                                                                                                       |
| Automatizado | parcial: `tests/db/quick-capture.test.ts` (salón archivado o inexistente, con dos salones exige elegir uno) |

**Precondición:** «Salón Archivable Demo» (Día completo) creado, y un «Vendedor Tres» creado después con «Salón Jardín Demo» y «Salón Archivable Demo» asignados (los salones de un usuario ya creado no se cambian, H-16). Los pasos 1 a 3 los hace el Vendedor Prueba; el paso 4, «Vendedor Tres». Si no lo tienes, omite el paso 4.

**Pasos:**

1. En «Nueva reserva» escribe «Nombre» `Carla Ejemplo` y «Teléfono» `+1 (555) 123-4567` (lada de Estados Unidos). Toca «Guardar borrador».
2. Cambia el «Teléfono» a `55000004` (8 dígitos) y toca «Guardar borrador».
3. Cambia el «Teléfono» a `5500000004`, el «Nombre» a `C` y toca «Guardar borrador».
4. Como «Vendedor Tres», abre «Nueva reserva», escribe nombre y teléfono válidos y elige «Salón Archivable Demo» en «Salón». Sin guardar, en otra ventana, como Propietario, archiva ese salón en «Salones». Vuelve a la primera ventana y toca «Guardar borrador».

**Resultado esperado:** Pasos 1 y 2: «Teléfono a 10 dígitos»: un `+1` y un largo distinto de 10 dígitos se rechazan. Paso 3: no se crea el borrador y la pantalla da un aviso de error; hoy el texto es «El valor es demasiado corto.», sin decir que se trata del nombre (H-45). Paso 4: «Salón no encontrado». En ningún caso queda un borrador ni un cliente nuevo.

**Negativos:**

- «Elige un salón» se alcanza con un Vendedor sin salones asignados: ver QA-ACC-09, paso 5.
- «Fecha inválida» no se alcanza desde la pantalla, porque el selector de fecha no deja escribir un día que no existe. Lo cubren las pruebas automáticas.

### QA-EVT-04 — Abrir un evento: cabecera y pestañas

| Campo        | Valor                                                         |
| ------------ | ------------------------------------------------------------- |
| Prioridad    | alta                                                          |
| Cubre        | [EVT-RN-06](../../funciones/eventos-y-cotizaciones.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo)                                  |
| Dispositivo  | Ambos                                                         |
| Automatizado | no                                                            |

**Precondición:** un borrador de «Ana Ejemplo» en «Salón Jardín Demo» creado por el Vendedor Prueba, en el plan Max de Preparación.

**Pasos:**

1. Abre el evento desde la hoja de un día, desde «Agenda» y desde la sección «Eventos» de la ficha de Ana Ejemplo.
2. Lee la cabecera y las cifras.
3. Toca cada pestaña, una por una.
4. Como Propietario, en «Apariencia» apaga «Documentos» y vuelve a abrir el evento.

**Resultado esperado:** Los tres caminos abren el mismo evento. La cabecera trae la fecha con el día de la semana, el nombre del cliente, el salón, el vendedor y la insignia con texto «Borrador». Debajo hay cuatro cifras: «Contratado», «Cobrado», «Pendiente» y «Saldo a favor», todas en `$0.00`. Las pestañas son «Datos», «Precio», «Pagos», «Documentos» e «Historial» y cada una abre su contenido. Con «Documentos» apagado la pestaña desaparece; enciéndelo otra vez al terminar.

### QA-EVT-05 — Guardar asistentes, tipo y notas

| Campo        | Valor                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                |
| Cubre        | [EVT-RN-18](../../funciones/eventos-y-cotizaciones.md#reglas)                                                       |
| Rol          | Vendedor (Salón Jardín Demo)                                                                                        |
| Dispositivo  | Ambos                                                                                                               |
| Automatizado | parcial: `tests/db/events-service.test.ts`, `tests/db/update-event-data.test.ts`, `tests/unit/non-monetary.test.ts` |

**Precondición:** un borrador de «Ana Ejemplo» en «Salón Jardín Demo», con «Fecha de interés» a 30 días o más.

**Pasos:**

1. Abre el evento y la pestaña «Datos».
2. Escribe «Asistentes» `120`, «Tipo» `Boda` y «Notas» `Quieren montaje de mesas redondas`.
3. Cambia la «Fecha de interés» a otro día en que el Jardín no tenga reserva ni bloqueo.
4. Cambia «Asistentes» a `200` (el Jardín cabe 150) y lee el texto debajo del campo. Vuelve a escribir `120`.
5. Toca «Guardar datos».
6. Recarga y abre «Historial».

**Resultado esperado:** Paso 4: con `200` aparece «Este salón cabe 150 personas. Puedes guardar de todas formas.»; con `120` el aviso desaparece. Mientras se guarda, el botón dice «Guardando…» y un aviso al centro dice «Datos guardados» y se va solo. Tras recargar, los campos conservan lo escrito y la cabecera muestra la nueva fecha. El «Historial» trae «Datos actualizados» con «Vendedor Prueba».

**Negativos:**

- Escribe `200` en «Asistentes» y guarda: se guarda igual, porque el aviso de capacidad no bloquea.
- La «Fecha de interés» no deja elegir un día anterior a hoy; el aviso del servidor «Elige hoy o un día posterior» solo sale si el navegador no aplica ese mínimo. En un evento cuya fecha ya pasó, guardar solo «Asistentes» o «Notas» sí se puede (requiere datos preparados).
- Cambia la «Fecha de interés» a un día en que el Jardín ya tiene otra reserva (en cualquier estado) o un bloqueo, escribe `80` en «Asistentes» y toca «Guardar datos»: dice «Salón Jardín Demo ya está ocupado el …. Elige otra fecha.» con la fecha larga, la fecha y los asistentes siguen escritos y, al recargar, el evento conserva su fecha anterior y el «Historial» no suma «Datos actualizados». Repítelo con un evento Cotizado.
- Con el borrador en una fecha que ya comparte con otra reserva (datos preparados: [Preparación, «Dos reservas en la misma fecha y salón»](../preparacion.md#dos-reservas-en-la-misma-fecha-y-salón)), guarda solo «Notas» sin tocar la fecha: se guarda; el aviso solo sale si la fecha cambia.

### QA-EVT-06 — Qué datos se pueden editar según el estado y el rol

| Campo        | Valor                                                                                                                         |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                                        |
| Cubre        | [EVT-RN-18](../../funciones/eventos-y-cotizaciones.md#reglas) · [EVT-RN-19](../../funciones/eventos-y-cotizaciones.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo); repetir con Administrador                                                                       |
| Dispositivo  | Ambos                                                                                                                         |
| Automatizado | parcial: `tests/unit/non-monetary.test.ts`, `tests/db/events-service.test.ts`                                                 |

**Precondición:** requiere esperar o datos preparados: cuatro eventos de «Ana Ejemplo» en «Salón Jardín Demo» con «Importe libre» de `10000`: uno Apartado, uno Confirmado (con «Confirmar sin anticipo»), uno Cancelado (con «Cancelar evento») y uno Realizado. El Realizado se prepara con una fecha pasada, un abono de al menos `3000` y «Marcar realizado» (Preparación, apartado 4).

**Pasos:**

1. Abre el evento Apartado y la pestaña «Datos».
2. Abre el evento Confirmado y la pestaña «Datos», como Vendedor y como Administrador.
3. Abre el evento Realizado y el Cancelado y la pestaña «Datos».

**Resultado esperado:** Apartado: ves «Asistentes», «Tipo» y «Notas», sin «Fecha de interés» (la fecha se cambia con «Reprogramar»). Confirmado: el Administrador ve «Asistentes», «Tipo» y «Notas»; el Vendedor solo «Asistentes» y «Notas», sin «Tipo». Realizado y Cancelado: los datos se muestran como lectura (Fecha, Asistentes, Tipo, Notas), sin formulario ni «Guardar datos», y debajo dice «Los datos se editan mientras el evento es borrador o cotización. Para cambiar fecha u horario de un apartado o confirmado se usa Reprogramar.». Ese texto es incompleto en un apartado y confirmado (H-26), pero aquí aparece solo cuando el evento ya no se edita.

### QA-EVT-07 — Armar el precio con «Importe libre»

| Campo        | Valor                                                                                                                         |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                          |
| Cubre        | [EVT-RN-07](../../funciones/eventos-y-cotizaciones.md#reglas) · [EVT-RN-09](../../funciones/eventos-y-cotizaciones.md#reglas) |
| Rol          | Propietario                                                                                                                   |
| Dispositivo  | Ambos                                                                                                                         |
| Automatizado | parcial: `tests/db/quote-event-line.test.ts`                                                                                  |

**Precondición:** un borrador de «Ana Ejemplo» en «Salón Jardín Demo» sin líneas.

**Pasos:**

1. Abre el evento y la pestaña «Precio».
2. En «Tipo de línea» elige «Importe libre». Escribe «Cantidad» `3`, «Descripción» `Servicio de mesas` y «Importe unitario» `1000`.
3. Toca «Agregar línea».
4. Agrega otra línea de «Importe libre»: «Cantidad» `1`, «Descripción» `Renta del salón`, «Importe unitario» `10000.50`.
5. Mira la cabecera.

**Resultado esperado:** Paso 1: «Sin líneas todavía» y «Total contratado» `$0.00`. Paso 3: mientras se envía, el botón dice «Agregando…»; luego aparece «Servicio de mesas × 3» con `$3,000.00` y «Total contratado» `$3,000.00`, y la insignia pasa de «Borrador» a «Cotizado». El formulario se vacía. Paso 4: «Renta del salón» con `$10,000.50` y «Total contratado» `$13,000.50`. Paso 5: «Contratado» de la cabecera dice `$13,000.50`.

**Negativos:**

- En «Importe unitario» el campo solo deja escribir dígitos y un punto con hasta 2 decimales: `10.005` se queda en `10.00`, `abc` queda vacío y `-5` queda en `5`.

### QA-EVT-08 — El Vendedor cotiza con un paquete del catálogo

| Campo        | Valor                                                                                                                                                                                         |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                          |
| Cubre        | [EVT-RN-08](../../funciones/eventos-y-cotizaciones.md#reglas) · [EVT-RN-09](../../funciones/eventos-y-cotizaciones.md#reglas) · [EVT-RN-11](../../funciones/eventos-y-cotizaciones.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo)                                                                                                                                                                  |
| Dispositivo  | Ambos                                                                                                                                                                                         |
| Automatizado | parcial: `tests/db/quote-event-line.test.ts`, `tests/db/catalog.test.ts`                                                                                                                      |

**Precondición:** requiere datos preparados: «Paquete Básico Demo» a `$12,000.00` cargado en el catálogo (H-12). Un borrador de «Ana Ejemplo» en «Salón Jardín Demo».

**Pasos:**

1. Como Vendedor Prueba, abre el evento y la pestaña «Precio».
2. Abre la lista «Tipo de línea».
3. Elige «Paquete del catálogo». Abre la lista «Paquete». Escribe «Cantidad» `2`.
4. Toca «Agregar línea».

**Resultado esperado:** Paso 2: las opciones son «Paquete del catálogo», «Servicio del catálogo» y «Descuento»; no está «Importe libre». Paso 3: la lista «Paquete» trae «Paquete Básico Demo · $12,000.00». Paso 4: aparece «Paquete Básico Demo × 2» con `$24,000.00`, «Total contratado» `$24,000.00` y la insignia «Cotizado».

### QA-EVT-09 — Catálogo vacío: nadie cotiza con paquetes

| Campo        | Valor                                                                                                                         |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                                        |
| Cubre        | [EVT-RN-08](../../funciones/eventos-y-cotizaciones.md#reglas) · [EVT-RN-11](../../funciones/eventos-y-cotizaciones.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo); repetir con Administrador                                                                       |
| Dispositivo  | Ambos                                                                                                                         |
| Automatizado | no                                                                                                                            |

**Precondición:** requiere datos preparados: el catálogo vacío, que es el estado de una base nueva (H-12). Un borrador de «Ana Ejemplo» en «Salón Jardín Demo».

**Pasos:**

1. Abre el evento y la pestaña «Precio».
2. Con «Paquete del catálogo» elegido, mira el formulario.
3. Elige «Servicio del catálogo» y mira de nuevo.
4. Como Administrador, abre «Tipo de línea».

**Resultado esperado:** Se lee «El catálogo aún no tiene precios.». No hay lista «Paquete» ni «Servicio», y el botón «Agregar línea» está apagado. El Vendedor no puede agregar ninguna línea. El Administrador ve además «Importe libre» y «Descuento» y puede cotizar con «Importe libre».

### QA-EVT-10 — Agregar un descuento

| Campo        | Valor                                                         |
| ------------ | ------------------------------------------------------------- |
| Prioridad    | alta                                                          |
| Cubre        | [EVT-RN-10](../../funciones/eventos-y-cotizaciones.md#reglas) |
| Rol          | Administrador                                                 |
| Dispositivo  | Ambos                                                         |
| Automatizado | parcial: `tests/db/quote-event-line.test.ts`                  |

**Precondición:** un borrador de «Ana Ejemplo» en «Salón Jardín Demo» sin líneas. El Administrador Prueba tiene el Jardín asignado.

**Pasos:**

1. En «Precio», elige «Descuento», «Descripción» `Cortesía de apertura`, «Importe» `500.00` (en positivo). Toca «Agregar línea».
2. Agrega una línea de «Importe libre» `Renta del salón` de `10000`.
3. Elige «Descuento», «Descripción» `Cortesía de apertura`, «Importe» `500.00`. Toca «Agregar línea».
4. Elige «Descuento», «Descripción» `Otro`, «Importe» `0` y toca «Agregar línea».
5. Elige «Descuento», «Descripción» `Otro`, «Importe» `99999` y toca «Agregar línea».
6. Elige «Descuento» y en «Importe» escribe `-500`; mira lo que queda en el campo.

**Resultado esperado:** Paso 1: «El total contratado no puede quedar negativo»; un descuento solo no cotiza y el evento sigue «Borrador». Paso 3: la línea `-$500.00` aparece (se escribió en positivo y se guarda como importe negativo) y «Total contratado» `$9,500.00`. Paso 4: «El descuento debe ser mayor a cero». Paso 5: «El total contratado no puede quedar negativo». En los pasos 4 y 5 no se agrega ninguna línea. Paso 6: el campo se queda con `500`: no deja escribir el signo menos.

**Negativos:**

- No hay descuento en porcentaje: el campo es un importe en pesos.
- El aviso «El descuento se escribe en positivo» solo sale si el servidor recibe un importe con signo menos por otra vía; lo cubre `tests/db/quote-event-line.test.ts`.

### QA-EVT-11 — El Vendedor no usa «Importe libre» y no pasa su tope de descuento

| Campo        | Valor                                                                                                                |
| ------------ | -------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                 |
| Cubre        | [EVT-RN-11](../../funciones/eventos-y-cotizaciones.md#reglas) · [CFG-RN-12](../../funciones/configuracion.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo)                                                                                         |
| Dispositivo  | Ambos                                                                                                                |
| Automatizado | parcial: `tests/db/quote-event-line.test.ts` (V no agrega importe libre; el tope del descuento)                      |

**Precondición:** un evento de «Ana Ejemplo» en «Salón Jardín Demo» (Borrador o Cotizado) al que el Propietario ya le agregó «Importe libre» `Renta del salón` de `10000`.

**Pasos:**

1. Como Vendedor Prueba, abre el evento, «Precio» y la lista «Tipo de línea».
2. Elige «Descuento», «Descripción» `Cortesía`, «Importe» `500.00`. Toca «Agregar línea».
3. Repite el paso 2 con `0.01`.
4. Como Administrador, repite el paso 2.

**Resultado esperado:** Paso 1: «Paquete del catálogo», «Servicio del catálogo» y «Descuento»; no hay «Importe libre». Paso 2: la línea se agrega y «Contratado» baja a `$9,500.00`: `$500.00` es justo el tope del Vendedor (5 % de fábrica, CFG-RN-12). Paso 3: «El descuento excede el máximo permitido para tu rol» y no se agrega la línea, porque el tope cuenta el descuento que ya estaba. Paso 4: el Administrador sí lo agrega y «Contratado» baja otra vez.

### QA-EVT-12 — El Vendedor no quita ciertas líneas

| Campo        | Valor                                                                                         |
| ------------ | --------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                          |
| Cubre        | [EVT-RN-12](../../funciones/eventos-y-cotizaciones.md#reglas)                                 |
| Rol          | Vendedor (Salón Jardín Demo)                                                                  |
| Dispositivo  | Ambos                                                                                         |
| Automatizado | parcial: `tests/db/quote-event-line.test.ts` (V no quita importe libre; V no esquiva su tope) |

**Precondición:** un evento Cotizado de «Ana Ejemplo» con una línea de «Importe libre» `Renta del salón` de `10000`. Para el paso 3: requiere datos preparados («Paquete Básico Demo» en el catálogo; H-12).

**Pasos:**

1. Como Vendedor Prueba, abre el evento, «Precio» y toca «Quitar» junto a «Renta del salón».
2. Como Administrador, agrega «Paquete del catálogo» «Paquete Básico Demo» y un «Descuento» de `100.00`. Como Vendedor, recarga y toca «Quitar» junto al paquete.

**Resultado esperado:** Paso 1: «Solo un administrador puede quitar una línea de importe libre»; la línea sigue en la lista. Paso 2: «Quitar esta línea dejaría un descuento mayor al que tu rol permite; pide ayuda a un administrador»; el paquete sigue en la lista. Mientras se envía, el botón dice «Quitando…».

### QA-EVT-13 — Quitar una línea

| Campo        | Valor                                                                                                                                                                                         |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                          |
| Cubre        | [EVT-RN-07](../../funciones/eventos-y-cotizaciones.md#reglas) · [EVT-RN-12](../../funciones/eventos-y-cotizaciones.md#reglas) · [EVT-RN-17](../../funciones/eventos-y-cotizaciones.md#reglas) |
| Rol          | Administrador                                                                                                                                                                                 |
| Dispositivo  | Ambos                                                                                                                                                                                         |
| Automatizado | parcial: `tests/db/quote-event-line.test.ts`                                                                                                                                                  |

**Precondición:** un borrador de «Ana Ejemplo» en «Salón Jardín Demo» con las líneas `Renta del salón` de `10000` y `Servicio de mesas` de `1000`.

**Pasos:**

1. Abre «Precio» y busca un botón para editar el importe de una línea.
2. Toca «Quitar» junto a «Servicio de mesas».
3. Abre «Historial».
4. Agrega un «Descuento» de `9500.00` y luego toca «Quitar» junto a «Renta del salón».
5. Quita primero el descuento y después «Renta del salón».

**Resultado esperado:** Paso 1: no existe; cada línea solo tiene «Quitar» (se quita y se agrega otra, H-25). Paso 2: la línea sale de la lista y «Contratado» baja `$1,000.00`. Paso 3: dice «Línea quitada» con «Administrador Prueba». Paso 4: «Quitar esta línea dejaría el total contratado en negativo; quita antes el descuento» y la línea sigue. Paso 5: la lista queda con «Sin líneas todavía», «Total contratado» `$0.00` y el evento sigue «Cotizado» (no regresa a «Borrador»).

### QA-EVT-14 — Cambiar el precio con abonos o con el evento confirmado

| Campo        | Valor                                                                                                                         |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                          |
| Cubre        | [EVT-RN-13](../../funciones/eventos-y-cotizaciones.md#reglas) · [EVT-RN-14](../../funciones/eventos-y-cotizaciones.md#reglas) |
| Rol          | Administrador; repetir con Vendedor (Salón Jardín Demo)                                                                       |
| Dispositivo  | Ambos                                                                                                                         |
| Automatizado | parcial: `tests/db/line-changes.test.ts`, `tests/e2e/v3b-devoluciones.spec.ts` (descuento sin motivo en un evento confirmado) |

**Precondición:** dos eventos de «Ana Ejemplo» en «Salón Jardín Demo». El primero Apartado con «Importe libre» de `10000` y un abono de `1000` («Apartar y abonar», QA-CAL-09). El segundo Confirmado con «Confirmar sin anticipo» y sin abonos. Para el Vendedor en el primero: requiere datos preparados («Paquete Básico Demo» en el catálogo).

**Pasos:**

1. Como Administrador, abre el primer evento y «Precio».
2. Agrega «Importe libre» `Servicio extra`, `500`. Toca «Agregar línea».
3. Agrega un «Descuento» `Cortesía`, `200.00`. Toca «Agregar línea».
4. Toca «Quitar» junto a `Servicio extra`, deja vacío el motivo y toca «Quitar línea»; luego toca «No quitar».
5. Toca otra vez «Quitar» junto a `Servicio extra`, escribe en «Motivo del cambio» `Ya no lleva mesas extra` y toca «Quitar línea».
6. Abre «Historial».
7. Como Vendedor, abre el primer evento y «Precio»; mira las opciones, los botones y los textos; agrega «Paquete del catálogo» «Paquete Básico Demo».
8. Como Vendedor, abre el segundo evento y «Precio».

**Resultado esperado:** Paso 1: no hay un campo «Motivo del cambio» fijo en la pestaña. Paso 2: la línea se agrega sin pedir motivo y «Contratado» sube `$500.00`. Paso 3: el descuento se agrega sin pedir motivo y «Contratado» baja `$200.00`. Paso 4: se abre una ventana al centro con el título «Quitar Servicio extra», el campo «Motivo del cambio» y los botones «No quitar» y «Quitar línea» (rojo); sin motivo no se quita (la ventana marca el campo o dice «Escribe el motivo del cambio» dentro de ella); «No quitar» la cierra y la línea sigue. Paso 5: la ventana se cierra solo después de guardar, la línea sale de la lista y «Contratado» baja `$500.00`. Paso 6: «Línea agregada» con «Administrador Prueba» dos veces, sin motivo, y «Línea quitada» con «Administrador Prueba» con «Motivo: Ya no lleva mesas extra». Paso 7: el Vendedor ve «Puedes agregar paquetes y servicios del catálogo. Quitar una línea la hace un administrador, con motivo.»; no ve botones «Quitar», ni «Descuento», ni «Importe libre»; el paquete se agrega sin pedir motivo. Paso 8: dice «Solo un administrador cambia el precio.» y no hay formulario.

### QA-EVT-15 — Un evento cancelado ya no admite cambios de precio

| Campo        | Valor                                                                           |
| ------------ | ------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                          |
| Cubre        | [EVT-RN-13](../../funciones/eventos-y-cotizaciones.md#reglas)                   |
| Rol          | Administrador                                                                   |
| Dispositivo  | Escritorio                                                                      |
| Automatizado | parcial: `tests/db/line-changes.test.ts` (Completado y Cancelado: nadie cambia) |

**Precondición:** un evento de «Ana Ejemplo» con «Importe libre» `10000`.

**Pasos:**

1. Abre la pestaña «Acciones» del evento, escribe en «Motivo de cancelación» `Cliente desistió` y toca «Cancelar evento».
2. Abre la pestaña «Precio».

**Resultado esperado:** La insignia dice «Cancelado». En «Precio» se lee «El evento ya no admite cambios de precio en este estado», las líneas siguen listadas y no hay formulario ni botón «Quitar». Lo mismo vale para un evento Realizado o Vencido.

### QA-EVT-16 — El historial del evento

| Campo        | Valor                                                         |
| ------------ | ------------------------------------------------------------- |
| Prioridad    | normal                                                        |
| Cubre        | [EVT-RN-22](../../funciones/eventos-y-cotizaciones.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo); repetir con Administrador       |
| Dispositivo  | Ambos                                                         |
| Automatizado | no                                                            |

**Precondición:** un evento creado por el Vendedor Prueba al que se le guardaron datos, se agregó una línea, se quitó otra y el Administrador le cambió el vendedor con un motivo (QA-EVT-17).

**Pasos:**

1. Como Vendedor Prueba, abre el evento y la pestaña «Historial».
2. Repite como Administrador y como Propietario.

**Resultado esperado:** La sección se llama «Historial del evento» y trae primero lo más reciente. Cada hecho es una tarjeta con su icono y su nombre; debajo trae quién lo hizo, la fecha y la hora, y «Motivo: …» si lo hubo. Se ven, por ejemplo, «Creado como borrador» con «Vendedor Prueba», «Datos actualizados», «Línea agregada», «Línea quitada» y «Vendedor cambiado». El Vendedor también ve la pestaña: el diseño original la reservaba al Propietario (H-39), pero hoy la ve quien puede abrir el evento.

**Negativos:**

- «Sin hechos registrados» no se alcanza: todo evento nace con «Creado como borrador».

### QA-EVT-17 — Cambiar el vendedor de una reserva

| Campo        | Valor                                                                                       |
| ------------ | ------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                        |
| Cubre        | [EVT-RN-20](../../funciones/eventos-y-cotizaciones.md#reglas)                               |
| Rol          | Administrador                                                                               |
| Dispositivo  | Ambos                                                                                       |
| Automatizado | parcial: `tests/db/events-service.test.ts`, `tests/unit/event-detail-seller-change.test.ts` |

**Precondición:** un evento Cotizado de «Ana Ejemplo» en «Salón Jardín Demo» a nombre de «Vendedor Prueba». Existen «Vendedor Dos» (Salón Jardín Demo) y un «Vendedor Terraza» asignado solo a «Salón Terraza Demo».

**Pasos:**

1. Como Administrador, abre el evento y baja hasta el final: el formulario «Cambiar vendedor».
2. Abre la lista «Vendedor».
3. Elige «Vendedor Dos», escribe «Motivo» `Reasignación por carga de trabajo` y toca «Cambiar vendedor».
4. Abre «Historial».
5. Vuelve a elegir «Vendedor Dos» (el que ya tiene el evento), escribe un «Motivo» y toca «Cambiar vendedor».

**Resultado esperado:** Paso 2: la lista trae a «Propietario Prueba», a quienes tienen asignado «Salón Jardín Demo» y al vendedor actual; no trae a «Vendedor Terraza». Paso 3: la cabecera muestra «Vendedor Dos». Paso 4: «Vendedor cambiado» con «Administrador Prueba» y «Motivo: Reasignación por carga de trabajo». Paso 5: «Ese vendedor ya tiene asignado el evento» y no cambia nada.

### QA-EVT-18 — El Vendedor no cambia el vendedor ni cancela

| Campo        | Valor                                                                                                      |
| ------------ | ---------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                       |
| Cubre        | [EVT-RN-20](../../funciones/eventos-y-cotizaciones.md#reglas)                                              |
| Rol          | Vendedor (Salón Jardín Demo)                                                                               |
| Dispositivo  | Ambos                                                                                                      |
| Automatizado | parcial: `tests/db/events-service.test.ts` (cambiar vendedor es solo P/A), `tests/db/cancel-event.test.ts` |

**Precondición:** un evento Cotizado de «Ana Ejemplo» en «Salón Jardín Demo» a nombre del Vendedor Prueba.

**Pasos:**

1. Como Vendedor Prueba, abre el evento y baja hasta el final de la pantalla, debajo de cualquier pestaña.
2. Toca cada pestaña y revisa si cambia el final de la pantalla.

**Resultado esperado:** No ves el formulario «Cambiar vendedor» ni «Cancelar evento» en ninguna pestaña. Es igual para un evento Apartado y Confirmado.

### QA-EVT-19 — Precio con descripciones largas y 30 líneas

| Campo        | Valor                                                                                                                                        |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                         |
| Cubre        | [EVT-RN-06](../../funciones/eventos-y-cotizaciones.md#reglas) · [EVT-RN-09](../../funciones/eventos-y-cotizaciones.md#reglas) · D-25 · CA-25 |
| Rol          | Propietario                                                                                                                                  |
| Dispositivo  | Ambos                                                                                                                                        |
| Automatizado | parcial: `tests/e2e/layout-mobile.spec.ts` (a 390 px, con un evento de datos cortos)                                                         |

**Precondición:** un cliente con el nombre `Cliente Con Un Nombre Largo Para Revisar Que Todo Se Acomode Bien En La Pantalla` (80 caracteres, QA-CLI-14) y un borrador suyo en «Salón Jardín Demo».

**Pasos:**

1. Abre el evento y mira la cabecera.
2. En «Precio», agrega una línea de «Importe libre» con la «Descripción» `Línea con una descripción muy larga para revisar que el texto se parta y no tape el importe ni el botón Quitar` y `1234567.89` de «Importe unitario».
3. Agrega 29 líneas más de «Importe libre» (`Línea de prueba 02` a `Línea de prueba 30`, de `100` cada una).
4. Baja por toda la pantalla y toca «Quitar» en la línea 15.
5. Abre «Datos» y escribe 30 líneas en «Notas». Toca «Guardar datos».
6. Haz los pasos 1 al 5 en móvil (390×844) y en escritorio (1280 o más).

**Resultado esperado:** El nombre del cliente se parte en líneas en la cabecera. Cada línea con su importe cabe en la pantalla: la descripción larga se parte y el importe y «Quitar» siguen visibles y tocables. Con 30 líneas el contenido se desplaza hacia abajo sin tapar nada y «Total contratado» `$1,237,467.89` (1 234 567.89 más 29 × 100) se lee completo. Las cifras de la cabecera no se cortan. En ningún tamaño hay desplazamiento horizontal de la página.

### QA-EVT-20 — Evento inexistente, carga y sin conexión

| Campo        | Valor                                                                                                                                |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| Prioridad    | normal                                                                                                                               |
| Cubre        | [EVT-RN-05](../../funciones/eventos-y-cotizaciones.md#reglas) · [EVT-RN-15](../../funciones/eventos-y-cotizaciones.md#reglas) · D-25 |
| Rol          | Administrador                                                                                                                        |
| Dispositivo  | Ambos                                                                                                                                |
| Automatizado | parcial: `tests/e2e/v2-correcciones.spec.ts` (C-8, sin conexión al apartar)                                                          |

**Precondición:** un borrador de «Ana Ejemplo» en «Salón Jardín Demo».

**Pasos:**

1. Abre `/eventos/no-existe`.
2. Con la red en «3G lenta», abre el borrador desde «Calendario». Quita la limitación.
3. En «Precio», prepara una línea de «Importe libre» (`Prueba`, `100`), pon la red en «Sin conexión» y toca «Agregar línea».
4. Restablece la red y toca «Agregar línea» otra vez. Mira «Contratado».
5. Solo en tu base local de desarrollo (nunca en staging ni con datos reales), detén PostgreSQL con `docker compose --profile dev stop postgres`, recarga el evento y vuelve a levantarlo al terminar con `docker compose --profile dev start postgres`.

**Resultado esperado:** Paso 1: una página no encontrada (404), sin datos de ningún evento. Paso 2: la página aparece completa al terminar de cargar, sin datos a medias. Paso 3: dice «No se pudo completar. Revisa tu conexión e inténtalo de nuevo.», el botón vuelve a poder tocarse y la línea no se agrega. Paso 4: la línea se agrega una sola vez y «Contratado» sube solo `$100.00`. Paso 5: con la base detenida no se ve el evento a medias; se ve una pantalla de error. Hoy no es «Ocurrió un error» sino la pantalla de error por defecto de Next, porque el layout de la aplicación consulta la sesión fuera del límite de `error.tsx` (H-48); anota lo que ves. Al levantar la base y recargar vuelve el evento.

### QA-EVT-21 — Comentarios posteriores de un evento realizado

| Campo        | Valor                                                                                                   |
| ------------ | ------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                  |
| Cubre        | [EVT-RN-24](../../funciones/eventos-y-cotizaciones.md#reglas) · CA-30                                   |
| Rol          | Propietario y Vendedor asignado                                                                         |
| Dispositivo  | Ambos                                                                                                   |
| Automatizado | parcial: `tests/unit/event-comments-policy.test.ts`, `tests/db/event-comments.test.ts`; la pantalla, no |

**Precondición:** un evento Realizado asignado a Vendedor Prueba y un evento Confirmado.

**Pasos:**

1. Como Propietario, abre el Realizado. En «Datos» busca «Comentarios posteriores»: dice «Sin comentarios».
2. Toca «Agregar comentario» sin escribir.
3. Escribe un comentario de varias líneas, con una palabra de 80 letras sin espacios, y guárdalo. Agrega otro.
4. Abre «Historial».
5. Entra como el vendedor asignado y abre el mismo evento.
6. Abre el evento Confirmado.
7. Haz los pasos 1 al 3 en móvil (390×844) y en escritorio (1280 o más). Repite el 3 sin conexión.

**Resultado esperado:** El formulario no se envía vacío. Cada comentario aparece arriba de los anteriores con autor y fecha, respeta los saltos de línea y no se sale de la pantalla. Las «Notas» no cambian. El Historial dice «Comentario agregado». El vendedor los lee y no ve el formulario. El Confirmado no muestra la sección. Sin conexión dice que no se pudo completar y conserva lo escrito.

### QA-EVT-22 — El historial del evento registra la garantía

| Campo        | Valor                                                         |
| ------------ | ------------------------------------------------------------- |
| Prioridad    | alta                                                          |
| Cubre        | [EVT-RN-25](../../funciones/eventos-y-cotizaciones.md#reglas) |
| Rol          | Propietario                                                   |
| Dispositivo  | Ambos                                                         |
| Automatizado | parcial: `tests/db/expire-guarantee.test.ts`                  |

**Precondición:** un evento Apartado.

**Pasos:**

1. Recibe una garantía y devuélvela.
2. Abre «Historial».

**Resultado esperado:** aparecen «Garantía de daños recibida» y «Garantía de daños devuelta o retenida», con quién y cuándo.

**Negativos:**

- El historial no muestra un cambio de estado del evento por la garantía.
