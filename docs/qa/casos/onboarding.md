# Casos de QA: onboarding

> Estado: Disponible (V8) · Revisado: 2026-11-19 contra `62845af` · Fuente: spec §7.2 (Onboarding), R-11, CA-11, D-22, D-23, D-24, D-25; diseño V8; catálogo de [configuración](../../funciones/configuracion.md) y de [panel y reportes](../../funciones/panel-y-reportes.md); [manual del propietario](../../manual/propietario.md#dejar-lista-la-instalación); [permisos](../permisos.md)

Casos del asistente de arranque (`/empezar`) y de la franja «Primeros pasos» de Inicio. Casi todos piden una **instalación nueva**: base vacía (`pnpm db:reset`) y solo el Propietario creado por consola, como en [Preparación, apartado 2](../preparacion.md#2-un-usuario-por-rol). Ahí no hay salones, políticas confirmadas, clientes ni eventos. El plan sale de las tres variables de [Preparación, apartado 1](../preparacion.md#1-requisitos-y-arranque-local); salvo que el caso diga otra cosa, es Max. Deja corriendo `pnpm worker`.

Para que los salones queden como en Preparación, en el paso Salón escribe «Salón Jardín Demo» y capacidad `150`; el paso ya no pide montaje ni limpieza y el salón queda con `0` en ambos.

### QA-ONB-01 — Una instalación nueva abre el asistente, guarda cada paso y retoma donde iba

| Campo        | Valor                                                                                                                                                                              |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                               |
| Cubre        | [CFG-RN-23](../../funciones/configuracion.md#reglas) · [CFG-RN-24](../../funciones/configuracion.md#reglas) · [CFG-RN-25](../../funciones/configuracion.md#reglas) · CA-11 · CA-25 |
| Rol          | Propietario                                                                                                                                                                        |
| Dispositivo  | Ambos                                                                                                                                                                              |
| Automatizado | sí: `tests/e2e/onboarding/ca11-onboarding.spec.ts` (recorrido a 390×844 y con teclado), `tests/db/onboarding-redirect.test.ts`                                                     |

**Precondición:** instalación nueva en Max. Ventana de 390×844; repite en 1280.

**Pasos:**

1. Entra por `/login` como Propietario y toca «Entrar».
2. Escribe en la barra de direcciones `/inicio`. Después, `/configuracion/empresa`.
3. En «Tu empresa», escribe «Nombre de empresa» `A` y toca «Continuar».
4. Cambia el nombre a `Salones Prueba QA` y toca «Continuar».
5. En «Tu primer salón», cierra la pestaña sin tocar nada. Abre otra y entra a `/inicio`.
6. Toca «Atrás».
7. Toca «Continuar» y, en «Tu primer salón», mira el último campo.

**Resultado esperado:** Paso 1: se abre «Tu empresa» en `/empezar/empresa`, a pantalla completa, sin menú ni barra de navegación. Arriba dice «Paso 1 de 6» con una barra de seis segmentos; no hay botón «Atrás». Paso 2: las dos direcciones regresan a «Tu empresa». Paso 3: mientras se envía, el botón dice «Guardando…»; luego el campo dice «El nombre debe tener al menos 2 caracteres.», el paso no avanza y la `A` sigue escrita. Paso 4: se abre «Tu primer salón» con «Paso 2 de 6». Paso 5: llegas directo a «Tu primer salón», no a «Tu empresa»: la empresa ya quedó guardada. Paso 6: «Tu empresa» trae `Salones Prueba QA`. Paso 7: vuelve a «Tu primer salón». En 390, «Atrás» y «Continuar» quedan fijos abajo y no tapan el último campo. En 1280, el asistente es una tarjeta centrada y el pie va dentro de ella. En ningún tamaño hay desplazamiento horizontal.

**Negativos:**

- Termina los pasos obligatorios (Salón y Políticas) y abre otra vez `/empezar/empresa` → se abre para editar, y al ir a `/inicio` ya no te regresa al asistente.

### QA-ONB-02 — El Administrador y el Vendedor no ven el asistente ni la franja

| Campo        | Valor                                                                                                                          |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| Prioridad    | alta                                                                                                                           |
| Cubre        | [CFG-RN-23](../../funciones/configuracion.md#reglas) · [REP-RN-11](../../funciones/panel-y-reportes.md#reglas)                 |
| Rol          | Administrador; repetir con Vendedor                                                                                            |
| Dispositivo  | Ambos                                                                                                                          |
| Automatizado | parcial: `tests/db/onboarding-redirect.test.ts`, `tests/db/onboarding-marks.test.ts` (el servidor rechaza confirmar los pasos) |

**Precondición:** instalación con los pasos obligatorios hechos y la franja «Primeros pasos» todavía visible para el Propietario (por ejemplo, sin clientes). El Administrador Prueba y el Vendedor Prueba existen ([Preparación](../preparacion.md#2-un-usuario-por-rol)).

**Pasos:**

1. Entra como Administrador Prueba y mira Inicio.
2. Escribe en la barra de direcciones `/empezar`. Después, `/empezar/empresa`, `/empezar/politicas` y `/empezar/listo`.
3. Repite los pasos 1 y 2 como Vendedor Prueba.

**Resultado esperado:** Paso 1: Inicio no muestra «Primeros pasos». Paso 2: cada dirección lleva a Inicio, sin mostrar ningún paso del asistente. Paso 3: igual para el Vendedor.

**Negativos:**

- Como Propietario, en la misma instalación, Inicio sí muestra «Primeros pasos».

### QA-ONB-03 — Starter: cuatro pasos y Políticas solo pide las horas

| Campo        | Valor                                                                                                                                                                                                                                                                               |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                                                                                                                |
| Cubre        | [CFG-RN-24](../../funciones/configuracion.md#reglas) · [CFG-RN-30](../../funciones/configuracion.md#reglas) · [CFG-RN-05](../../funciones/configuracion.md#reglas) · [CFG-RN-31](../../funciones/configuracion.md#reglas) · [REP-RN-11](../../funciones/panel-y-reportes.md#reglas) |
| Rol          | Propietario                                                                                                                                                                                                                                                                         |
| Dispositivo  | Móvil 390×844                                                                                                                                                                                                                                                                       |
| Automatizado | sí: `tests/e2e/onboarding/starter-onboarding.spec.ts`                                                                                                                                                                                                                               |

**Precondición:** instalación nueva arrancada con `PLAN=starter`, `MAX_VENUES=1` y `MAX_USERS=3`.

**Pasos:**

1. Entra como Propietario y lee el encabezado de «Tu empresa».
2. Llena «Nombre de empresa» y toca «Continuar».
3. En «Tu primer salón», mira qué campos hay. Llena el salón como dice la introducción y toca «Continuar».
4. En «Políticas», mira qué campos hay y toca «Continuar».
5. Lee «Listo para operar».
6. Escribe en la barra `/empezar/catalogo`. Después, `/empezar/equipo`.
7. Vuelve a `/empezar/listo` y toca «Ir a Inicio». Lee la franja.
8. Entra a Configuración → Salones y toca «Editar» en «Salón Jardín Demo».

**Resultado esperado:** Paso 1: «Paso 1 de 4» y una barra de cuatro segmentos. Paso 3: solo «Nombre del salón» y «Capacidad (personas)»; no hay «Cómo se renta», turnos ni «Montaje y limpieza». Paso 4: solo «Horas de apartado», con `48`; no hay anticipo, días para liquidar ni descuento. Paso 5: «Paso 4 de 4»; la lista trae «Datos de tu empresa», «Tu primer salón» y «Políticas de apartado» como «Hecho», y no trae «Paquetes y servicios» ni «Tu equipo». Paso 6: las dos direcciones dicen «No encontramos esta página.» con «Ir a Inicio». Paso 7: «Primeros pasos · 3 de 6» y «Sigue: Registra a tu primer cliente». Paso 8: «Montaje (min antes)» y «Limpieza (min después)» valen `0` y la hoja dice «Montaje y limpieza solo cuentan en «Por horario». En «Día completo» se ignoran; los minutos quedan guardados.».

**Negativos:**

- En la lista de Inicio, «Registra un abono» dice «Tras apartar» y no tiene botón.

### QA-ONB-04 — Políticas en Plus y Max: valores sugeridos, importe fijo y errores en el campo

| Campo        | Valor                                                                                                                                                                                                                     |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                                                      |
| Cubre        | [CFG-RN-31](../../funciones/configuracion.md#reglas) · [CFG-RN-25](../../funciones/configuracion.md#reglas) · [CFG-RN-10](../../funciones/configuracion.md#reglas) · [CFG-RN-11](../../funciones/configuracion.md#reglas) |
| Rol          | Propietario                                                                                                                                                                                                               |
| Dispositivo  | Ambos                                                                                                                                                                                                                     |
| Automatizado | parcial: `tests/db/wizard-policies.test.ts`                                                                                                                                                                               |

**Precondición:** instalación nueva en Plus (`PLAN=plus`, `MAX_VENUES=3`, `MAX_USERS=8`) o Max, con «Tu empresa» y «Tu primer salón» hechos. Estás en «Políticas» (`/empezar/politicas`).

**Pasos:**

1. Lee los campos y sus valores.
2. Toca «Importe fijo» y lee el importe.
3. Escribe `abc` en «Importe del anticipo (MXN)» y toca «Continuar».
4. Toca «Porcentaje». Borra «Horas de apartado» y toca «Continuar».
5. Escribe `48` en «Horas de apartado» y toca «Continuar».
6. Toca «Atrás» y lee los valores.

**Resultado esperado:** Paso 1: «Horas de apartado» `48`, «Días para liquidar» `14`, «Descuento máximo del vendedor (%)» `5` y, en «Anticipo mínimo», «Porcentaje» elegido con «Porcentaje del anticipo (%)» `20`. Paso 2: «Importe del anticipo (MXN)» trae `$1,000.00`. Paso 3: el campo del importe dice «Importe inválido» y el paso no avanza. Paso 4: el campo dice «Indica las horas de apartado» y el paso no avanza; lo demás sigue escrito. Paso 5: se abre «Paquetes y servicios» con «Paso 4 de 6». Paso 6: «Políticas» trae lo guardado: 48 horas, 14 días, 5 % y anticipo de 20 %. Configuración → Políticas muestra los mismos valores.

**Negativos:**

- En Starter esta pantalla solo trae «Horas de apartado» (QA-ONB-03).

### QA-ONB-05 — Paquetes y servicios: «Hacerlo después», varios renglones y regreso a Inicio

| Campo        | Valor                                                                                                                                                                 |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                                                                                |
| Cubre        | [CFG-RN-26](../../funciones/configuracion.md#reglas) · [CFG-RN-32](../../funciones/configuracion.md#reglas) · [REP-RN-11](../../funciones/panel-y-reportes.md#reglas) |
| Rol          | Propietario                                                                                                                                                           |
| Dispositivo  | Ambos                                                                                                                                                                 |
| Automatizado | parcial: `tests/db/wizard-catalog.test.ts`, `tests/unit/wizard-catalog-parse.test.ts`                                                                                 |

**Precondición:** instalación nueva en Max, con los pasos obligatorios hechos y el catálogo vacío. Estás en «Paquetes y servicios» (`/empezar/catalogo`).

**Pasos:**

1. Sin llenar nada, toca «Continuar».
2. Toca «Hacerlo después».
3. En «Tu equipo», toca «Hacerlo después». En «Listo para operar», toca «Ir a Inicio».
4. Toca la franja «Primeros pasos» y, en «Paquetes y servicios», toca «Agregar». Mira el pie.
5. En «Renglón 1» deja «Paquete», escribe `Paquete Básico Demo` y `12000`. Toca «Agregar otro renglón». En «Renglón 2» elige «Servicio», escribe `Mesa de dulces` y `abc`. Toca «Guardar».
6. Cambia el precio del renglón 2 a `1500` y toca «Guardar».
7. Abre Configuración → Catálogo.

**Resultado esperado:** Paso 1: «Agrega al menos un renglón o elige «Hacerlo después».» y el paso no avanza. Paso 2: se abre «Tu equipo» («Paso 5 de 6») sin guardar nada. Paso 3: Inicio con «Primeros pasos · 3 de 8». Paso 4: se abre el paso con la misma barra; el botón principal dice «Guardar» y «Atrás» lleva a Inicio. Paso 5: un mensaje que empieza con «Renglón 2:» y no se guarda ninguno de los dos. Paso 6: vuelves a Inicio y, al desplegar la franja, «Paquetes y servicios» dice «Hecho» y la cuenta sube a 4. Paso 7: «Paquete Básico Demo» con `$12,000.00` en Paquetes y «Mesa de dulces» con `$1,500.00` en Servicios.

**Negativos:**

- Abre otra vez `/empezar/catalogo` → avisa «Ya tienes 2 renglones» y solo agrega nuevos; «Continuar» sin renglones ya no da error.

### QA-ONB-06 — Tu equipo: alta, conteo, correo repetido y tope del plan

| Campo        | Valor                                                                                                                                                                                                                       |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                                                        |
| Cubre        | [CFG-RN-33](../../funciones/configuracion.md#reglas) · [CFG-RN-26](../../funciones/configuracion.md#reglas) · [ACC-RN-07](../../funciones/acceso-y-equipo.md#reglas) · [CFG-RN-20](../../funciones/configuracion.md#reglas) |
| Rol          | Propietario                                                                                                                                                                                                                 |
| Dispositivo  | Ambos                                                                                                                                                                                                                       |
| Automatizado | parcial: `tests/db/wizard-team.test.ts`                                                                                                                                                                                     |

**Precondición:** instalación nueva en Plus (`PLAN=plus`, `MAX_VENUES=3`, `MAX_USERS=8`), con los pasos obligatorios hechos y solo el Propietario como usuario. Estás en «Tu equipo» (`/empezar/equipo`).

**Pasos:**

1. Lee el conteo y el pie.
2. Escribe «Nombre» `Vendedor Prueba`, un correo de prueba, deja «Rol» en «Vendedor» y «Salón» en «Salón Jardín Demo». En «Contraseña temporal (mínimo 10)» escribe `corta` y toca «Agregar usuario».
3. Escribe una contraseña de prueba de 10 caracteres o más y toca «Agregar usuario».
4. Repite el alta con otro nombre y el mismo correo.
5. Lee el pie y toca «Continuar».

**Resultado esperado:** Paso 1: «1 de 8 usuarios», sin lista, y el pie dice «Hacerlo después». Paso 2: el campo de la contraseña dice «La contraseña debe tener al menos 10 caracteres.» y no se crea nadie. Paso 3: mientras se envía, «Agregando…»; luego un aviso dice «Usuario agregado», la lista trae «Vendedor Prueba» con «Vendedor ·» y su correo, el conteo pasa a «2 de 8 usuarios» y el formulario queda vacío. Paso 4: «Ese correo ya está registrado» y el conteo no cambia. Paso 5: el pie dice «Continuar» y lleva a «Listo para operar».

**Negativos:**

- Con 8 usuarios activos (crea los que falten en Configuración → Equipo), el paso muestra «8 de 8 usuarios» y, en lugar del formulario, «Llegaste al tope de usuarios de tu plan. Archiva uno en Configuración para agregar otro.».

### QA-ONB-07 — Tu empresa: zona sugerida, vista previa del color y zona fija tras la primera reserva

| Campo        | Valor                                                                                                                                                                                                                     |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                                                      |
| Cubre        | [CFG-RN-28](../../funciones/configuracion.md#reglas) · [CFG-RN-04](../../funciones/configuracion.md#reglas) · [CFG-RN-16](../../funciones/configuracion.md#reglas) · [CFG-RN-23](../../funciones/configuracion.md#reglas) |
| Rol          | Propietario                                                                                                                                                                                                               |
| Dispositivo  | Ambos                                                                                                                                                                                                                     |
| Automatizado | parcial: `tests/db/onboarding-marks.test.ts`                                                                                                                                                                              |

**Precondición:** instalación nueva en Max. Estás en «Tu empresa».

**Pasos:**

1. Lee «Zona horaria», abre la lista y lee el texto de debajo.
2. Elige «Ciudad de México (Centro)». En «Color principal» elige otro color y, en «Esquema», «Oscuro». No toques «Continuar» todavía.
3. Vuelve a «Claro», escribe el nombre y toca «Continuar». Termina «Tu primer salón» y «Políticas».
4. Ve a Calendario y bloquea una fecha libre del salón ([Bloquear una fecha](../../manual/administrador.md#bloquear-una-fecha)).
5. Abre `/empezar/empresa`.
6. Toca «Continuar».

**Resultado esperado:** Paso 1: viene elegida «Tijuana (Baja California)»; la lista trae solo zonas de México (Tijuana, Hermosillo, Mazatlán, Chihuahua, Ciudad de México, Monterrey, Mérida y Cancún) y debajo dice «Se fija al apartar la primera fecha.». Paso 2: los botones y la barra toman el color elegido y la pantalla pasa a fondo oscuro al momento, antes de guardar. Paso 3: el asistente avanza con el color guardado y el esquema claro. Paso 5: la zona ya no es una lista: dice `America/Mexico_City` como texto y debajo «Fija desde la primera reserva.». No te obliga a seguir el asistente. Paso 6: guarda sin error y avanza.

**Negativos:**

- En Configuración → Empresa, la zona aparece deshabilitada con «Fija desde la primera reserva.» (CFG-RN-04).

### QA-ONB-08 — La franja «Primeros pasos»: plegar, desplegar, botones por pendiente y «Tras apartar»

| Campo        | Valor                                                                                                                                                                               |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                |
| Cubre        | [REP-RN-11](../../funciones/panel-y-reportes.md#reglas) · [CFG-RN-26](../../funciones/configuracion.md#reglas) · CA-11                                                              |
| Rol          | Propietario                                                                                                                                                                         |
| Dispositivo  | Ambos                                                                                                                                                                               |
| Automatizado | sí: `tests/e2e/onboarding/ca11-onboarding.spec.ts` (de cliente a contrato y la franja desaparece); `tests/unit/onboarding-strip.test.ts`, `tests/unit/onboarding-checklist.test.ts` |

**Precondición:** instalación nueva en Max con los pasos obligatorios hechos, y «Paquetes y servicios» y «Tu equipo» dejados con «Hacerlo después». Sin clientes ni eventos.

**Pasos:**

1. Abre Inicio y lee la franja, arriba de las cifras.
2. Con el teclado, pulsa Tab hasta la franja y Enter. Lee cada renglón. Pulsa Enter otra vez y vuelve a tocarla con el dedo o el ratón.
3. Toca «Registrar». Crea el cliente `Laura Primeros`, teléfono `5500000030`, y vuelve a Inicio.
4. Despliega la franja y toca «Apartar». Guarda el borrador de «Laura Primeros», agrega en «Precio» un «Importe libre» `Renta del salón` de `10000` y, en «Datos», toca «Apartar». Vuelve a Inicio.
5. Despliega la franja y toca «Abonar». Registra `1000` en «Efectivo» y vuelve a Inicio.
6. Recarga Inicio.
7. Desde la franja, agrega un paquete con «Agregar» en «Paquetes y servicios» y un usuario con «Agregar» en «Tu equipo». Vuelve a Inicio.

**Resultado esperado:** Paso 1: plegada, «Primeros pasos · 3 de 8» y «Sigue: Paquetes y servicios». Paso 2: la franja recibe el foco y Enter la despliega ahí mismo con ocho renglones; Enter otra vez la pliega y tocarla la vuelve a desplegar. «Datos de tu empresa», «Tu primer salón» y «Políticas de apartado» dicen «Hecho», con marca y sin botón. «Paquetes y servicios» y «Tu equipo» dicen «Pendiente» con «Agregar»; «Registra a tu primer cliente» con «Registrar»; «Aparta una fecha» con «Apartar». «Registra un abono» dice «Tras apartar» y no tiene botón. Paso 3: «Registrar» abre Clientes con el alta de «Nuevo cliente» abierta; al volver, «4 de 8». Paso 4: «Apartar» abre Calendario con la hoja «Nueva reserva»; al volver, «5 de 8» y «Registra un abono» ya tiene «Abonar». Paso 5: «Abonar» abre el evento de «Laura Primeros» en la pestaña «Pagos»; al volver, «6 de 8». Paso 6: la franja vuelve plegada. Paso 7: con todo hecho, la franja ya no aparece.

**Negativos:**

- El Administrador y el Vendedor nunca ven la franja (QA-ONB-02).
