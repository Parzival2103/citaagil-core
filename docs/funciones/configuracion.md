# Configuración

> Estado: Disponible (V0, V0.5, V6.5) · Revisado: 2026-10-27 contra `fed5581` · Fuente: spec §2.1 (fila Configuración), §7.1, §4.3, D-20, D-23, D-24, D-25; diseño V6.5

## Qué resuelve

El propietario deja listo su salón para operar: los datos de la empresa que salen en los documentos, los salones que renta y cómo se ocupan, y la apariencia de la aplicación con su nombre, logo y color. El plan de la instalación (Starter, Plus o Max) no se elige aquí: lo fija quien opera el servidor. También reúne el catálogo de paquetes y servicios con que el equipo cotiza.

Cada instalación atiende a una sola empresa, así que esta configuración es de toda la instalación. Solo el propietario la cambia.

## Quién puede hacerlo

| Acción                                                             | Propietario               | Administrador | Vendedor |
| ------------------------------------------------------------------ | ------------------------- | ------------- | -------- |
| Ver y cambiar los datos de la empresa y la zona horaria            | Sí                        | No            | No       |
| Elegir si el contrato se emite solo al confirmar                   | Sí                        | No            | No       |
| Crear y archivar salones                                           | Sí                        | No            | No       |
| Cambiar apariencia (nombre, color, esquema y logo)                 | Sí                        | No            | No       |
| Cambiar las políticas (apartado, anticipo, descuento, liquidación) | Sí                        | No            | No       |
| Crear, editar y archivar paquetes y servicios                      | Sí                        | No            | No       |
| Usar el catálogo al cotizar                                        | Sí                        | Sí            | Sí       |
| Ver el nombre y la marca de la empresa                             | Sí                        | Sí            | Sí       |

Detalle por estado: [matriz de permisos de QA](../qa/permisos.md) · spec §4.3.

## Reglas

**Quién configura**

- **CFG-RN-01** Solo el Propietario configura la instalación. Los enlaces Empresa, Apariencia, Políticas, Salones, Catálogo y Equipo aparecen en el menú solo para él. Si un Administrador o un Vendedor abre una de esas pantallas por URL, ve «No tienes permiso para ver esto»; en Apariencia ve una página no encontrada. Los intentos de guardar cambios de otro rol se rechazan. Fuente: spec §4.3, §7.2, D-25, CA-25.

**Empresa y documentos**

- **CFG-RN-02** El Propietario guarda en Empresa el nombre comercial, la razón social, el teléfono, el correo y la dirección. Esos datos salen en los recibos y contratos. Al guardar, un aviso al centro de la pantalla dice «Guardado» y se va solo a los 4 segundos. El nombre comercial pide al menos 2 caracteres («El nombre debe tener al menos 2 caracteres.») y el correo debe ser válido («El correo no es válido.»). La moneda es el peso mexicano y no se cambia. Fuente: spec §2.1, §5.1.
- **CFG-RN-03** ⚠ difiere del spec. Debajo de los datos de la empresa, el interruptor «Emitir el contrato automáticamente al confirmar» decide si el contrato se genera solo cuando una reserva queda confirmada. En el código viene encendido (`autoIssueContract` por defecto `true`; el alcance de V4 lo fijó así). El spec (O-02) propone el valor por defecto en emisión manual (apagado). Con el interruptor apagado, el contrato se emite desde la pestaña Documentos de cada evento confirmado. Solo el Propietario lo cambia. Ver H-29. Fuente: spec §2.1, §8.2, §11.2 (O-02); alcance V4 (decisión 3).
- **CFG-RN-04** La zona horaria se escribe como nombre de zona (por ejemplo, `America/Tijuana`, que es el valor inicial) y un nombre que no existe dice «Zona horaria inválida». Queda fija al crearse la primera ocupación de fechas, es decir, al apartar por primera vez o al bloquear una fecha; guardar un borrador no la fija. Desde ese momento el campo aparece deshabilitado con «Fija desde la primera reserva.» y cualquier cambio se rechaza con «La zona horaria quedó fija al crear la primera reserva». El resto de los datos de la empresa se sigue pudiendo editar. Antes de fijarse, la pantalla dice «Se fija al crear la primera reserva.». Fuente: spec §5.3, D-23.

**Salones**

- **CFG-RN-05** Disponible (V6.5). En Salones, el Propietario crea un salón con nombre (de 2 a 120 caracteres), capacidad en personas, forma de rentarlo («Día completo», «Por horario» o «Por turnos»), «Montaje (min antes)», «Limpieza (min después)» y la regla de anticipo del salón («El de la empresa» o una propia, en porcentaje o en pesos). Con «Por turnos» la hoja pide al menos un turno (nombre, inicio, fin y si termina al día siguiente). Al terminar, un aviso al centro dice «Salón creado». Una capacidad o unos minutos negativos se rechazan, por ejemplo con «El montaje no puede ser negativo.», y el montaje o la limpieza no pueden pasar de un día. Fuente: spec §2.1, CA-9; diseño V6.5.
- **CFG-RN-06** El modo «Día completo» ocupa toda la fecha del evento; el modo «Por horario» pide hora de inicio y de fin al apartar y admite horarios que cruzan la medianoche. Los minutos de montaje y limpieza se suman a la ocupación, así que dos reservas no pueden traslaparse ni siquiera por esos minutos. Fuente: spec §2.1, §5.3, CA-2, CA-9.
- **CFG-RN-07** Disponible (V6.5). El modo «Por turnos» se elige al crear o al editar el salón; la hoja pide al menos un turno y se pueden agregar o quitar filas. Dos turnos pueden cruzarse: el servicio no lo impide. Un salón en ese modo guarda los turnos, pero apartar o bloquear sigue respondiendo «Este salón todavía no admite apartados ni bloqueos desde la app». Reservar por turno queda fuera de esta versión. Fuente: spec §2.1, §5.3; diseño V6.5.
- **CFG-RN-08** Archivar un salón se hace con «Archivar», dentro de «Editar», debajo de «Guardar». Pide confirmación («Sí, archivar»). Si el salón tiene reservas apartadas o confirmadas, no se archiva y la pantalla dice, por ejemplo, «No puedes archivar este salón: tiene 1 reserva apartada o confirmada. Reprográmalas a otro salón o cancélalas primero.» (en plural: «tiene 3 reservas apartadas o confirmadas»). Si solo tiene borradores, cotizaciones o reservas que ya no ocupan fecha, se archiva. Un salón archivado deja de aparecer en listas y selectores y ya no recibe borradores nuevos. Sus eventos no se borran ni se mueven. Fuente: spec §5.2 (I-02), §2.1.
- **CFG-RN-09** Disponible (V6.5). En Salones, «Editar» abre la misma hoja que el alta. Cambiar el modo de ocupación con reservas apartadas o confirmadas se rechaza con el mensaje de reprogramar o cancelar primero; nombre, capacidad, montaje, limpieza, anticipo y la lista de turnos sí se pueden guardar con reservas vivas. El montaje, la limpieza y los turnos nuevos valen en el próximo apartado o reprogramación; el hueco ya calculado no se reinterpreta. Al guardar, un aviso al centro dice «Salón guardado». Fuente: spec §2.1, §5.2 (I-02), §5.3; diseño V6.5.

**Políticas**

- **CFG-RN-10** Disponible (V6.5). En Políticas, el Propietario cambia las «Horas de apartado» (entero de 1 a 720; hoy 48). Un apartado vence ese número de horas después de apartarse. Al extenderlo, el Propietario o el Administrador fija un vencimiento nuevo de ahora más esas horas (no suma sobre el vencimiento anterior; también sirve sobre un apartado ya vencido). El Vendedor no puede extender. Las horas nuevas valen desde el próximo apartado o la próxima extensión; un apartado ya hecho no cambia de vencimiento. Fuente: spec §2.1, §3.2, §4.3, §5.3; diseño V6.5.
- **CFG-RN-11** Disponible (V6.5). Para confirmar un apartado hay que cobrar al menos el anticipo mínimo de la empresa (hoy 30 % de lo contratado), que el Propietario edita en Políticas como porcentaje o importe fijo. Un salón puede tener su propia regla en Salones («El de la empresa» o una propia); la del salón gana sobre la general. Un importe fijo nunca pasa de lo contratado y un porcentaje no puede pasar de 100 % («El porcentaje no puede exceder 100 %»). El anticipo de la empresa y el de cada salón se leen al calcular el saldo, así que un cambio en Políticas o en Salones también afecta los eventos ya abiertos; los documentos ya emitidos no se reescriben (I-05). Fuente: spec §2.1, §3.4, D-14, I-04; diseño V6.5.
- **CFG-RN-12** Disponible (V6.5). En Políticas, el Propietario fija el «Descuento máximo del vendedor» (porcentaje de 0 a 100; hoy 0 %). Si un Vendedor lo supera al cotizar, ve «El descuento excede el máximo permitido para tu rol». El Propietario y el Administrador no tienen tope. El valor nuevo vale desde la próxima cotización. Fuente: spec §4.3, D-20; diseño V6.5.
- **CFG-RN-13** Disponible (V6.5). En Políticas, el Propietario cambia los «Días para liquidar» (entero de 0 a 365 hacia atrás desde la fecha del evento; hoy 7). Esa fecha sale en los documentos y en «Liquidar antes del …» de la cabecera del evento. El valor nuevo se usa al calcular el saldo en eventos ya abiertos. Fuente: spec §2.1, §3.4, I-04; diseño V6.5.

**Apariencia**

- **CFG-RN-14** En Apariencia, el Propietario cambia el nombre, el color principal, el esquema y el logo. No enciende ni apaga áreas: eso lo fija el plan de la instalación. «Guardar» confirma la marca: si algo falla, no se guarda nada a medias, y un aviso al centro dice «Guardado» cuando el servidor confirma. Tras recargar, la primera pintura ya usa la marca guardada, sin parpadeo. Fuente: spec §7.1, D-24, D-25, CA-25.
- **CFG-RN-15** Un color principal solo se acepta si el texto sobre él se puede leer con contraste suficiente (4.5 a 1). El sistema elige texto blanco o negro, el que cumpla. Si ninguno cumple, se rechaza con «Ese color no se puede leer sobre el fondo» y no se guarda. El rechazo por color «casi igual al fondo» (poco contraste con la página y poco color) solo aplica al esquema claro. En el esquema oscuro, un color demasiado oscuro se aclara solo al pintar; se guarda el color que eligió la persona. Fuente: spec §7.1, D-25, CA-26.
- **CFG-RN-16** «Vista previa» pinta el color y el esquema elegidos solo en el navegador de quien la pide, durante 30 minutos, sin guardar nada ni cambiar lo que ve el resto del equipo. Un color ilegible se rechaza igual que al guardar. Guardar o restablecer la quita. Fuente: spec §7.1, D-25, CA-25.
- **CFG-RN-17** ⚠ difiere del spec. «Restablecer» regresa al color verde y al esquema claro del producto y no cambia el nombre, pero también quita el logo. Ya no vuelve a encender los cuatro módulos: el plan no se toca. El texto de la pantalla solo menciona el color y el menú: «Vuelve al color y al menú de producto. El nombre no cambia.». Ver H-20. Fuente: spec §7.1, D-24, D-25.
- **CFG-RN-18** ⚠ difiere del spec. El esquema «Claro» u «Oscuro» cambia los fondos y los textos de toda la interfaz, no solo el menú. El spec lo llama «menú claro/oscuro». Ver H-19. Fuente: spec §7.1, D-25.
- **CFG-RN-19** El logo debe ser PNG, JPEG o WebP y pesar hasta 1 MB; si no, la pantalla dice «El logo debe ser PNG, JPEG o WebP» o «El logo no puede pasar de 1 MB». Un logo nuevo sustituye al anterior. El logo guardado se ve en la cabecera de la aplicación, en lugar de las iniciales, y en los PDF. Para que salga en los recibos y contratos hay que usar PNG o JPEG; un logo WebP solo se ve en la aplicación. Los documentos ya emitidos conservan el logo con el que se emitieron. Fuente: spec §7.1, D-25; alcance V4 (decisión 12).

**Plan**

- **CFG-RN-20** El plan de la instalación (Starter, Plus o Max) enciende las áreas. Starter es 1 salón y 3 usuarios: clientes, calendario, apartado, un precio y abonos en el evento. Plus es 3 y 8, y suma catálogo, cotización, anticipo que confirma solo, documentos, citas y Cobros. Max es 5 y 20, y suma comisiones, gastos, reportes y avisos de WhatsApp. Por encima de Max, cada paso suma 1 salón y 6 usuarios, con las mismas áreas de Max. Otra combinación no arranca. Apariencia no tiene interruptores: el Propietario no enciende áreas. En Políticas, Starter muestra las horas de apartado; el anticipo, el descuento del vendedor y los días para liquidar aparecen desde Plus, igual que el contrato automático en Empresa. Al llegar al tope, el alta se rechaza con «Tu plan permite 1 salón. Archiva uno para crear otro.» (el número es el del archivo; con más de uno dice «salones») o «Tu plan permite 3 usuarios. Archiva uno para crear otro.» (el número es el de usuarios). Un salón o un usuario que ya existía por encima del tope sigue operando, y no se crean más hasta volver a caber. Fuente: spec §1.3, D-24.
- **CFG-RN-21** Bajar de plan oculta las áreas que ese plan no incluye y el servidor las rechaza. Lo ya guardado sigue en su sitio y vuelve a mostrarse cuando el plan incluye otra vez esa área. Fuente: spec §1.3, D-24.

**Catálogo**

- **CFG-RN-22** Disponible (V6.5). En Catálogo, el Propietario mantiene dos listas — Paquetes y Servicios — con nombre (de 2 a 120 caracteres) y precio en pesos. «Nuevo paquete» o «Nuevo servicio» abre una hoja; «Archivar» pide confirmación con el nombre y saca el ítem de la lista y de los selectores al cotizar. Una línea ya capturada conserva su precio (I-06, D-08). No hay «volver a activar» ni categorías, variantes ni fotos. El éxito dice «Paquete creado» o «Paquete guardado» en un aviso al centro, y «Paquete archivado» al archivar; lo mismo con «Servicio». El Administrador y el Vendedor solo usan el catálogo al cotizar. Fuente: spec §4.2, §4.3, D-08, D-20; diseño V6.5.

## Límites actuales

- **Políticas**: la pantalla no incluye la tolerancia del recordatorio, la duración por defecto de la cita ni el contrato automático (este sigue en Empresa).
- **Salones por turnos**: se pueden definir turnos, pero apartar y bloquear ese modo sigue rechazado hasta otra entrega.
- **Catálogo**: solo nombre y precio; sin categorías, variantes ni imágenes.
- **Plan**: Apariencia no tiene interruptores. Quien opera el servidor fija Starter, Plus o Max; esta pantalla no lo cambia. Bajar de plan oculta y rechaza, y lo guardado sigue.
- **El RFC de la empresa no tiene campo** en la pantalla de Empresa.
- **Desde Calendario y Clientes no hay enlace a Configuración**: se entra desde Inicio (H-42).
- **Planeado (V8):** recorrido guiado de arranque de 6 pasos con barra de progreso (empresa y apariencia, primer salón, políticas, paquetes y servicios, equipo, primera operación). Puede cambiar. En esta versión se configura cada pantalla por separado.
- Plantillas de documentos y de WhatsApp, canales de contacto, % de comisión por defecto y consulta de la auditoría: Planeado, sin pantalla en esta versión.

## Dónde se ve

- Empresa: `/configuracion/empresa`. Datos de la empresa, zona horaria y el interruptor «Emitir el contrato automáticamente al confirmar».
- Políticas: `/configuracion/politicas`. Horas de apartado, anticipo mínimo, días para liquidar y descuento máximo del vendedor.
- Salones: `/configuracion/salones`. Lista con iniciales y «Editar» arriba a la derecha. «Archivar» está en la hoja de edición, debajo de «Guardar». El formulario «Nuevo salón» abre desde el título.
- Catálogo: `/configuracion/catalogo`. Listas de paquetes y servicios vigentes.
- Apariencia: `/configuracion/apariencia`. Nombre, color principal, esquema, logo, «Vista previa», «Guardar» y «Restablecer». Sin interruptores de módulos.
- Equipo: `/configuracion/equipo`. Ver [acceso y equipo](acceso-y-equipo.md).
- Menú: Empresa, Apariencia, Políticas, Salones, Catálogo y Equipo (y Plantillas WhatsApp si el plan incluye avisos) aparecen junto a Inicio, Calendario y Clientes, solo para el Propietario y solo en las pantallas de Inicio y Configuración.

## Referencias

- Spec del producto §2.1, §3.2, §3.4, §4.2, §4.3, §5.2, §5.3, §7.1; decisiones D-14, D-20, D-23, D-24 y D-25; criterios CA-2, CA-9, CA-25 y CA-26.
- Alcance y plan de la entrega: [V0.5 sistema visual](../superpowers/plans/2026-10-12-v0.5-visual-system.md) y [V0 base](../superpowers/plans/2026-10-12-v0-foundation.md); contrato automático en el [alcance de V4](../superpowers/plans/2026-10-19-v4-documentos-scope.md).
- Pruebas: `tests/db/settings.test.ts`, `tests/db/venues.test.ts`, `tests/db/venue-reservations.test.ts`, `tests/db/appearance.test.ts`, `tests/db/appearance-schema.test.ts`, `tests/db/appearance-logo-asset.test.ts`, `tests/db/appearance-logo-failure.test.ts`, `tests/db/catalog.test.ts`, `tests/db/document-access.test.ts`, `tests/db/auto-contract.test.ts`, `tests/db/hold-lifecycle.test.ts`, `tests/db/quote-event-line.test.ts`, `tests/unit/theme-contrast.test.ts`, `tests/unit/theme-preview.test.ts`, `tests/unit/theme-tokens.test.ts`, `tests/unit/appearance-logo.test.ts`, `tests/unit/scheduling-period.test.ts`, `tests/unit/no-brand-hex.test.ts`.
