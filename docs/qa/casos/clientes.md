# Casos de QA: clientes

> Estado: Disponible (V1, V2) · Revisado: 2026-11-23 contra `bc01dc0` · Fuente: spec §2.1, §3.3, §4.2, §7.2; catálogo de [clientes](../../funciones/clientes.md); [manual del vendedor](../../manual/vendedor.md); [permisos](../permisos.md)

Casos para dar de alta, buscar, editar y archivar clientes, y para la ficha con sus eventos y abonos. Los clientes son de toda la empresa; lo que se limita por salón es su historial. Prepara el entorno con [Preparación](../preparacion.md). Los teléfonos de los casos son de México a 10 dígitos, como `5500000000` (también se aceptan con máscara, `52`, `+52` o `01`). Fusionar clientes duplicados no tiene pantalla y no tiene caso.

La sección «Citas» de la ficha es de V5 (En construcción): hoy solo se comprueba el texto que muestra.

### QA-CLI-01 — Dar de alta un cliente

| Campo        | Valor                                                                    |
| ------------ | ------------------------------------------------------------------------ |
| Prioridad    | alta                                                                     |
| Cubre        | [CLI-RN-01](../../funciones/clientes.md#reglas)                          |
| Rol          | Vendedor (Salón Jardín Demo)                                             |
| Dispositivo  | Ambos                                                                    |
| Automatizado | parcial: `tests/e2e/quick-capture.spec.ts`, `tests/db/customers.test.ts` |

**Precondición:** sesión del Vendedor Prueba, que no tiene salones fuera del Jardín. «Ana Ejemplo» ya existe desde Preparación, así que este caso usa otro cliente: no existe nadie con el teléfono `5500000010`.

**Pasos:**

1. En el menú, toca «Clientes».
2. En «Nuevo cliente», escribe «Nombre» `Carlos Ejemplo` y «Teléfono» `5500000010`. Deja «Origen» vacío.
3. Toca «Crear cliente».
4. En «Buscar por nombre o teléfono» escribe `Carlos` y toca «Buscar». Toca el nombre.

**Resultado esperado:** Mientras se envía, el botón dice «Guardando…». Después un aviso al centro dice «Cliente creado.» y se va solo a los 4 segundos, y el formulario se vacía. En la lista aparece «Carlos Ejemplo» con su teléfono. La ficha muestra la etapa Contactado.

**Negativos:**

- El «Origen» es opcional: repite con otro cliente y escribe `Recomendación`; se crea igual.
- El teléfono admite máscara y lada: repite con «Teléfono» `(550) 000-0011`, luego con `+52 55 0000 0012`, con `01 55 0000 0013` y con `52 1 55 0000 0014`. Al salir del campo el número se ve con máscara, por ejemplo `(550) 000-0011`, y cada cliente se crea con el teléfono guardado en 10 dígitos (`5500000011`, `5500000012`, `5500000013`, `5500000014`).

### QA-CLI-02 — El alta rechaza datos inválidos

| Campo        | Valor                                                                            |
| ------------ | -------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                           |
| Cubre        | [CLI-RN-01](../../funciones/clientes.md#reglas)                                  |
| Rol          | Vendedor (Salón Jardín Demo)                                                     |
| Dispositivo  | Ambos                                                                            |
| Automatizado | parcial: `tests/db/customers.test.ts` (rechaza un teléfono con formato inválido) |

**Precondición:** sesión del Vendedor Prueba, en «Clientes».

**Pasos:**

1. En «Nuevo cliente», «Nombre» `Beto Ejemplo`, «Teléfono» `+1 (555) 123-4567` (lada de Estados Unidos). Toca «Crear cliente».
2. Cambia «Teléfono» a `550000000` (9 dígitos) y toca «Crear cliente».
3. Cambia «Teléfono» a `5500000001` y «Nombre» a `B`. Toca «Crear cliente».

**Resultado esperado:** Pasos 1 y 2: «Teléfono a 10 dígitos»: un `+1` y un largo distinto de 10 dígitos se rechazan. Paso 3: «El nombre debe tener al menos 2 caracteres.». En ningún caso se crea el cliente.

### QA-CLI-03 — Aviso de teléfono repetido al dar de alta

| Campo        | Valor                                                                    |
| ------------ | ------------------------------------------------------------------------ |
| Prioridad    | alta                                                                     |
| Cubre        | [CLI-RN-04](../../funciones/clientes.md#reglas)                          |
| Rol          | Vendedor (Salón Jardín Demo)                                             |
| Dispositivo  | Ambos                                                                    |
| Automatizado | parcial: `tests/db/customers.test.ts`, `tests/e2e/quick-capture.spec.ts` |

**Precondición:** «Ana Ejemplo» con el teléfono `5500000000` ya creada y ningún otro cliente con ese teléfono. Este caso crea un duplicado; el negativo lo archiva para dejar el entorno como estaba.

**Pasos:**

1. En «Clientes», en «Nuevo cliente» escribe «Nombre» `Otra Persona` y «Teléfono» `5500000000`. No toques nada más.
2. Toca «Ver cliente existente».
3. Regresa a «Clientes» y repite el paso 1. Esta vez toca «Crear cliente».
4. Toca «Crear uno nuevo de todos modos» y vuelve a tocar «Crear cliente».

**Resultado esperado:** Paso 1: apenas completas un teléfono válido aparece «Ya existe un cliente con este teléfono:» con «Ana Ejemplo · 5500000000» y el enlace «Ver cliente existente». Paso 2: abre la ficha de Ana Ejemplo. Paso 3: no se crea nada; vuelve el aviso, ahora con el botón «Crear uno nuevo de todos modos». Paso 4: un aviso al centro dice «Cliente creado.» y ahora hay dos clientes con ese teléfono en la lista.

**Negativos:**

- Archiva (Propietario o Administrador) al segundo cliente, `Otra Persona`, y vuelve a escribir `5500000000` en «Nuevo cliente»: el aviso solo menciona a «Ana Ejemplo»; un cliente archivado no cuenta.

### QA-CLI-04 — Buscar clientes

| Campo        | Valor                                                                                             |
| ------------ | ------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                              |
| Cubre        | [CLI-RN-02](../../funciones/clientes.md#reglas) · [CLI-RN-03](../../funciones/clientes.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo)                                                                      |
| Dispositivo  | Ambos                                                                                             |
| Automatizado | parcial: `tests/db/customers.test.ts`                                                             |

**Precondición:** «Ana Ejemplo» (`5500000000`) y «Beto Ejemplo» (`5500000001`) creados. El Vendedor Prueba no tiene ningún evento de ellos en su salón.

**Pasos:**

1. En «Clientes», sin escribir nada, toca «Buscar».
2. En «Buscar por nombre o teléfono» escribe `ana` y toca «Buscar».
3. Escribe `0000001` y toca «Buscar».
4. Escribe `zzzz` y toca «Buscar».
5. Toca el nombre de un cliente de la lista.

**Resultado esperado:** Paso 1: se listan los clientes ordenados por nombre, cada uno con su teléfono. Paso 2: aparece «Ana Ejemplo» aunque lo escribiste en minúsculas. Paso 3: aparece «Beto Ejemplo» (coincide por parte del teléfono). Paso 4: dice «Sin clientes que coincidan.». Paso 5: abre la ficha aunque el cliente no tenga eventos en los salones de esta persona (los clientes son de toda la empresa).

**Negativos:**

- Un cliente archivado no aparece en la lista ni en la búsqueda.
- Con más de 50 clientes, la lista muestra solo los primeros 50 por nombre (requiere datos preparados: 51 clientes).

### QA-CLI-05 — Editar un cliente y su etapa

| Campo        | Valor                                                                                                                                                                   |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                    |
| Cubre        | [CLI-RN-05](../../funciones/clientes.md#reglas) · [CLI-RN-06](../../funciones/clientes.md#reglas)                                                                       |
| Rol          | Propietario                                                                                                                                                             |
| Dispositivo  | Ambos                                                                                                                                                                   |
| Automatizado | parcial: `tests/db/customers.test.ts` (editar actualiza la etapa a mano; el vendedor no edita) · `tests/e2e/clientes-editar.spec.ts` (la ventana, el cierre y el aviso) |

**Precondición:** «Ana Ejemplo» creada y ningún otro cliente comparte su teléfono (si dejaste duplicados en otros casos, archívalos). Si no, al guardar aparece el aviso de QA-CLI-06.

**Pasos:**

1. Abre la ficha de «Ana Ejemplo».
2. Toca «Editar». Cambia «Origen» a `Recomendación` y escribe en «Notas» `Prefiere sábados`.
3. En «Etapa» elige «Cotizado».
4. Toca «Guardar cambios».
5. Recarga la ficha.
6. Cambia «Etapa» a «Perdido» y luego a «Contactado», guardando cada vez.

**Resultado esperado:** Al tocar «Editar» se abre una ventana (hoja desde abajo en el teléfono, ventana al centro en escritorio) sin mover la barra inferior ni saltar la página. Al guardar, la ventana se cierra y un aviso al centro dice «Cliente actualizado.». Tras recargar, la ficha muestra la etapa Cotizado y, al volver a «Editar», el formulario conserva «Origen» y «Notas». Se puede pasar de cualquier etapa a cualquier otra, en cualquier orden.

**Negativos:**

- Borra el «Nombre» y deja el campo vacío → el navegador no deja enviar (campo obligatorio).
- Como Vendedor, la ficha no muestra «Editar». Guardar por la acción del servidor responde «No tienes permiso para esta acción» y los datos no cambian.

### QA-CLI-06 — Editar el teléfono a uno que ya tiene otro cliente

| Campo        | Valor                                                                                                                                                  |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Prioridad    | normal                                                                                                                                                 |
| Cubre        | [CLI-RN-05](../../funciones/clientes.md#reglas)                                                                                                        |
| Rol          | Propietario                                                                                                                                            |
| Dispositivo  | Ambos                                                                                                                                                  |
| Automatizado | parcial: `tests/db/customers.test.ts` (editar el teléfono a uno ajeno avisa) · `tests/e2e/clientes-editar.spec.ts` (el duplicado no cierra la ventana) |

**Precondición:** «Ana Ejemplo» (`5500000000`) y «Beto Ejemplo» (`5500000001`) creados, sin otros clientes con esos teléfonos.

**Pasos:**

1. Abre la ficha de «Beto Ejemplo».
2. Toca «Editar», cambia «Teléfono» a `5500000000` y toca «Guardar cambios».
3. Recarga la ficha.
4. Repite el paso 2. Toca «Guardar de todos modos» y luego «Guardar cambios».
5. Abre la ficha de «Ana Ejemplo», cambia solo «Notas» y toca «Guardar cambios».
6. Devuelve el «Teléfono» de «Beto Ejemplo» a `5500000001` y toca «Guardar cambios».
7. Abre otra vez la ficha de «Ana Ejemplo», cambia solo «Notas» y toca «Guardar cambios».

**Resultado esperado:** Paso 2: aparece «Ese teléfono ya pertenece a otro cliente:» con «Ana Ejemplo · 5500000000» y el botón «Guardar de todos modos»; no se guarda nada. La ventana sigue abierta con lo que escribiste. Paso 3: el teléfono de Beto sigue siendo `5500000001`. Paso 4: un aviso al centro dice «Cliente actualizado.» y el teléfono cambia, y la ventana se cierra. Paso 5: aunque Ana no cambió su teléfono, aparece «Ese teléfono ya pertenece a otro cliente:» con «Beto Ejemplo · 5500000000», porque otro cliente lo comparte; hoy el aviso salta aunque el teléfono no cambie (es lo esperado hoy). Paso 6: dice «Cliente actualizado.» sin aviso. Paso 7: dice «Cliente actualizado.» sin ningún aviso: guardar sin cambiar el teléfono nunca avisa contra el propio cliente.

### QA-CLI-07 — La etapa comercial no mueve ninguna reserva

| Campo        | Valor                                           |
| ------------ | ----------------------------------------------- |
| Prioridad    | normal                                          |
| Cubre        | [CLI-RN-06](../../funciones/clientes.md#reglas) |
| Rol          | Administrador                                   |
| Dispositivo  | Escritorio                                      |
| Automatizado | parcial: `tests/db/customers.test.ts`           |

**Precondición:** «Ana Ejemplo» con un evento Apartado y con «Importe libre» de `10000` ya cotizado, en «Salón Jardín Demo».

**Pasos:**

1. Anota en el evento el estado, «Contratado», «Cobrado» y «Pendiente», y mira en «Calendario» sus puntos.
2. En la ficha de Ana Ejemplo, cambia «Etapa» a «Ganado» y toca «Guardar cambios». Luego a «Perdido».
3. Vuelve al evento y al calendario.

**Resultado esperado:** El evento sigue Apartado con las mismas cifras de «Contratado», «Cobrado» y «Pendiente». El calendario no cambia. La etapa del cliente solo cambia en la ficha.

### QA-CLI-08 — La etapa pasa sola a Cotizado con la primera línea de precio

| Campo        | Valor                                                                                         |
| ------------ | --------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                        |
| Cubre        | [CLI-RN-07](../../funciones/clientes.md#reglas)                                               |
| Rol          | Propietario                                                                                   |
| Dispositivo  | Escritorio                                                                                    |
| Automatizado | parcial: `tests/db/quote-event-line.test.ts` (el cliente sugiere COTIZADO, y no si ya avanzó) |

**Precondición:** dos clientes nuevos en etapa «Contactado» y, de cada uno, un borrador en «Salón Jardín Demo». A uno de ellos se le cambia la etapa a «Ganado» antes de empezar.

**Pasos:**

1. Con el cliente en «Contactado», abre su borrador, ve a «Precio» y agrega «Importe libre» (`Renta del salón`, `10000`) con «Agregar línea».
2. Abre la ficha de ese cliente y mira «Etapa».
3. Haz lo mismo con el cliente en «Ganado».
4. En el primer cliente, aparta el evento y toca «Confirmar sin anticipo» con un «Motivo». Mira la ficha.

**Resultado esperado:** Paso 1: el evento pasa a Cotizado. Paso 2: la etapa es Cotizado, sin preguntar. Paso 3: el evento pasa a Cotizado y la ficha sigue en Ganado. Paso 4: la etapa no pasa a «Ganado».

### QA-CLI-09 — Archivar un cliente

| Campo        | Valor                                                     |
| ------------ | --------------------------------------------------------- |
| Prioridad    | alta                                                      |
| Cubre        | [CLI-RN-08](../../funciones/clientes.md#reglas)           |
| Rol          | Administrador                                             |
| Dispositivo  | Ambos                                                     |
| Automatizado | parcial: `tests/db/customers.test.ts` (archivar solo P/A) |

**Precondición:** «Beto Ejemplo» con un borrador en «Salón Jardín Demo» y su teléfono `5500000001`.

**Pasos:**

1. Abre la ficha de «Beto Ejemplo» y toca «Archivar».
2. Busca `Beto` en «Clientes».
3. Abre en «Calendario» el borrador de Beto desde la hoja del día.
4. En «Nuevo cliente» escribe el teléfono `5500000001`.
5. Pega la dirección `/clientes/…` de la ficha archivada.

**Resultado esperado:** El botón «Archivar» no pide confirmación ni motivo. Beto sale de la lista y de la búsqueda («Sin clientes que coincidan.»). El borrador y su historial se conservan y abren. Escribir su teléfono no avisa de duplicado. La dirección de la ficha archivada responde con una página no encontrada y no hay forma de desarchivar.

### QA-CLI-10 — El Vendedor no archiva clientes

| Campo        | Valor                                           |
| ------------ | ----------------------------------------------- |
| Prioridad    | alta                                            |
| Cubre        | [CLI-RN-08](../../funciones/clientes.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo)                    |
| Dispositivo  | Ambos                                           |
| Automatizado | parcial: `tests/db/customers.test.ts`           |

**Precondición:** «Ana Ejemplo» creada.

**Pasos:**

1. Entra como Vendedor Prueba y abre la ficha de «Ana Ejemplo».
2. Busca el botón «Archivar» en toda la ficha.

**Resultado esperado:** La ficha tiene «Editar» y «Nueva reserva», pero no el botón «Archivar».

### QA-CLI-11 — Crear una reserva desde la ficha

| Campo        | Valor                                                                                                                    |
| ------------ | ------------------------------------------------------------------------------------------------------------------------ |
| Prioridad    | alta                                                                                                                     |
| Cubre        | [CLI-RN-09](../../funciones/clientes.md#reglas)                                                                          |
| Rol          | Vendedor (Salón Jardín Demo); repetir con Propietario                                                                    |
| Dispositivo  | Ambos                                                                                                                    |
| Automatizado | parcial: `tests/e2e/quick-capture.spec.ts` (ficha → nueva reserva, dos botones y cruz), `tests/db/quick-capture.test.ts` |

**Precondición:** «Ana Ejemplo» creada. El Propietario tiene los dos salones a su alcance.

**Pasos:**

1. Como Vendedor Prueba, abre la ficha de «Ana Ejemplo».
2. En «Nueva reserva» elige la «Fecha de interés» (a 30 días o más; el selector no deja elegir un día anterior a hoy). Mira si hay un campo «Salón».
3. Toca «Guardar borrador». Mira la ventana y toca la cruz «Cerrar»; mira el formulario. Elige otra «Fecha de interés», toca «Guardar y continuar» y mira dónde caes. Para seguir con los pasos 4 y 5, repite con «Guardar borrador» y «Completar».
4. Toca «Completar».
5. Recarga la ficha de Ana Ejemplo y mira «Eventos».
6. Repite como Propietario: ahora hay un campo «Salón»; elige «Salón Terraza Demo».

**Resultado esperado:** El Vendedor, con un solo salón, no ve el campo «Salón». Con «Guardar borrador», una ventana al centro dice «Guardado como borrador» y «La fecha no está apartada.» y ofrece «Completar» y una cruz «Cerrar»; la cruz cierra la ventana y deja el formulario vacío, con la fecha por omisión. «Guardar y continuar» abre el evento sin ventana. «Completar» abre el evento con la insignia «Borrador», el vendedor «Vendedor Prueba» y el salón «Salón Jardín Demo». La ficha lista el evento con su fecha, el salón y «Borrador». El Propietario elige el salón y el evento queda en «Salón Terraza Demo».

**Negativos:**

- Un usuario sin salones asignados no ve el formulario: dice «No tienes salones asignados para crear una reserva.» (ver QA-ACC-09).
- Elige en «Fecha de interés» un día en que el salón ya tiene una reserva o un bloqueo: «<Salón> ya está ocupado el <fecha>. Elige otra fecha.», la fecha sigue escrita y no se crea ningún borrador (EVT-RN-03; datos preparados en [Preparación](../preparacion.md#dos-reservas-en-la-misma-fecha-y-salón)).

### QA-CLI-12 — La ficha solo muestra eventos y abonos de los salones de quien mira

| Campo        | Valor                                                                                                       |
| ------------ | ----------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                        |
| Cubre        | [CLI-RN-02](../../funciones/clientes.md#reglas) · [CLI-RN-10](../../funciones/clientes.md#reglas) · CA-1    |
| Rol          | Propietario, Administrador (solo Salón Jardín Demo) y Vendedor (Salón Jardín Demo)                          |
| Dispositivo  | Ambos                                                                                                       |
| Automatizado | parcial: `tests/db/payments-queries.test.ts` (CA-1 en la lista de abonos), `tests/db/ca1-isolation.test.ts` |

**Precondición:** «Ana Ejemplo» con un evento Apartado en «Salón Jardín Demo» con un abono de `1000`, y otro en «Salón Terraza Demo» con un abono de `2000` (cotiza con «Importe libre» y usa «Apartar y abonar»; ver QA-CAL-09). Un Administrador asignado solo al Jardín.

**Pasos:**

1. Como Propietario, abre la ficha de «Ana Ejemplo» y mira «Eventos» y «Pagos».
2. Repite como el Administrador asignado solo al Jardín.
3. Repite como Vendedor Prueba.
4. Toca un evento y un abono de la lista.

**Resultado esperado:** El Propietario ve los dos eventos y los dos abonos. El Administrador ve solo el del Jardín: ni el evento, ni el abono, ni un conteo, ni una pista del de Terraza. El Vendedor ve el del Jardín solo si él es el vendedor asignado. Un evento del mismo salón asignado a otro vendedor sale en Eventos como fila, sin enlace y sin importe, y su abono no aparece en Pagos. Cada abono visible muestra su fecha, su importe y «Evento del <fecha> · <salón>». Los toques abren el evento. Si un rol no tiene nada, dice «Sin eventos registrados» o «Sin pagos registrados».

### QA-CLI-13 — La sección «Citas» de la ficha aún no está disponible

| Campo        | Valor                                           |
| ------------ | ----------------------------------------------- |
| Prioridad    | normal                                          |
| Cubre        | [CLI-RN-11](../../funciones/clientes.md#reglas) |
| Rol          | Vendedor (Salón Jardín Demo)                    |
| Dispositivo  | Ambos                                           |
| Automatizado | no                                              |

**Precondición:** «Ana Ejemplo» creada. Las citas son V5 y ya están en `main`; contrasta lo que ves con [citas](../../funciones/citas.md).

**Pasos:**

1. Abre la ficha de «Ana Ejemplo» y toca la pestaña «Citas».

**Resultado esperado:** La pestaña «Citas» está entre «Eventos» y «Pagos». Sin citas dice «Sin citas registradas» y ofrece «Nueva cita» (lleva al cliente ya puesto). Con citas lista cada una con fecha y hora, tipo, salón o «Sin salón» y estado. Las otras dos pestañas no se ven mientras esta está abierta.

### QA-CLI-14 — Lista y ficha con un nombre de 80 caracteres

| Campo        | Valor                                                                                                            |
| ------------ | ---------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                             |
| Cubre        | [CLI-RN-01](../../funciones/clientes.md#reglas) · [CLI-RN-03](../../funciones/clientes.md#reglas) · D-25 · CA-25 |
| Rol          | Vendedor (Salón Jardín Demo)                                                                                     |
| Dispositivo  | Ambos                                                                                                            |
| Automatizado | parcial: `tests/e2e/layout-mobile.spec.ts` (a 390 px, con datos cortos)                                          |

**Precondición:** sesión del Vendedor Prueba.

**Pasos:**

1. En «Clientes», crea un cliente con «Nombre» `Cliente Con Un Nombre Largo Para Revisar Que Todo Se Acomode Bien En La Pantalla` (80 caracteres) y «Teléfono» `5500000002`.
2. Crea otro con 80 letras `X` sin espacios como «Nombre» y «Teléfono» `5500000003`.
3. Mira la lista, abre la ficha de cada uno y toca «Editar».
4. En la ficha de uno de ellos, crea una reserva («Nueva reserva» → «Guardar borrador» → «Completar») y mira la cabecera del evento.
5. Repite en móvil (390×844) y en escritorio (1280 o más). Escribe además en «Notas» un texto de 30 líneas.

**Resultado esperado:** En los dos tamaños, el nombre largo se parte en líneas en la lista, en la ficha y en la cabecera del evento, sin desplazamiento horizontal de la página. El nombre sin espacios se corta sin desbordar. Los botones se siguen tocando (alto mínimo de 44 px) y las etiquetas se leen. Con 30 líneas en «Notas», el cuerpo de la ventana «Editar cliente» se desplaza por dentro, el título y la X «Cerrar» quedan a la vista y se alcanza «Guardar cambios» sin salir de la ventana.

### QA-CLI-15 — Ficha inexistente o archivada, y estados de carga y de error

| Campo        | Valor                                                                                                    |
| ------------ | -------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                   |
| Cubre        | [CLI-RN-03](../../funciones/clientes.md#reglas) · [CLI-RN-08](../../funciones/clientes.md#reglas) · D-25 |
| Rol          | Vendedor (Salón Jardín Demo)                                                                             |
| Dispositivo  | Ambos                                                                                                    |
| Automatizado | parcial: `tests/e2e/layout-mobile.spec.ts` (una ficha inexistente responde 404, no 500)                  |

**Precondición:** sesión del Vendedor Prueba. El estado vacío de la lista (sin ningún cliente) solo se ve en una instalación nueva: requiere datos preparados.

**Pasos:**

1. Abre `/clientes/no-existe`.
2. Con la red en «3G lenta», abre «Clientes» y una ficha. Quita la limitación.
3. En «Nuevo cliente» llena el nombre y un teléfono nuevo, pon la red en «Sin conexión» y toca «Crear cliente». Restablece la red y recarga la lista.
4. En una instalación sin clientes, abre «Clientes».
5. Solo en tu base local de desarrollo (nunca en staging ni con datos reales), detén PostgreSQL con `docker compose --profile dev stop postgres`, recarga «Clientes» y una ficha, y vuelve a levantarlo al terminar con `docker compose --profile dev start postgres`.

**Resultado esperado:** Paso 1: una página no encontrada (404), nunca un error 500. Paso 2: la página aparece al terminar de cargar; no queda a medias ni con datos de otra persona. Paso 3: nunca dice «Cliente creado.» sin conexión; muestra un aviso de error (anota su texto exacto, porque este formulario no documenta el comportamiento sin conexión) y, al recargar, el cliente no está. Paso 4: dice «Sin clientes que coincidan.». El formulario «Nuevo cliente» no está a la vista hasta tocar el botón. Paso 5: con la base detenida no se ve la lista ni la ficha a medias; se ve una pantalla de error. Hoy no es «Ocurrió un error» sino la pantalla de error por defecto de Next (en desarrollo, su superposición de error), porque el layout de la aplicación consulta la sesión fuera del límite de `error.tsx` (H-48). Anota lo que ves. Al levantar la base y recargar vuelve todo.

### QA-CLI-16 — La etapa pasa sola a Ganado al abonar y a Perdido al cancelar

| Campo        | Valor                                                                                                       |
| ------------ | ----------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                        |
| Cubre        | [CLI-RN-07](../../funciones/clientes.md#reglas)                                                             |
| Rol          | Propietario                                                                                                 |
| Dispositivo  | Escritorio                                                                                                  |
| Automatizado | sí: `tests/db/customer-stage.test.ts` (efectivo, transferencia pendiente, cancelar solo, cancelar con otro) |

**Precondición:** dos clientes nuevos en «Contactado», cada uno con un borrador cotizado en «Salón Jardín Demo» (fechas distintas).

**Pasos:**

1. Con el primer cliente, toca «Apartar y abonar» y registra un abono en efectivo. Abre su ficha.
2. Con el segundo cliente, registra un abono por transferencia con comprobante (queda pendiente de revisión). Abre su ficha.
3. Cancela la reserva del primer cliente con un motivo. Abre su ficha.
4. En la ficha del primer cliente, cambia «Etapa» a «Ganado» y guarda.

**Resultado esperado:** Paso 1: la etapa es Ganado (verde, con su nombre escrito). Paso 2: la etapa es Ganado aunque el abono siga pendiente de revisión. Paso 3: la etapa es Perdido (rojo), porque no le queda otra reserva con abono. Paso 4: se guarda; las etapas se pueden corregir a mano.
