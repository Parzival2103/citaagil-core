# Manual del propietario

> Estado: Disponible (V0–V8); En construcción (vincular el teléfono de WhatsApp y los avisos del sistema al grupo de WhatsApp, salen en la 1.2.0); En construcción (mostrar el catálogo en la página pública, sale en la 1.3.0) · Revisado: 2026-11-26 contra `55ef2c8`; «Los avisos del sistema al grupo de WhatsApp»: 2026-11-19 contra `0d8dd85` · Fuente: spec §4.3, §7.1, §7.2, §8.1, `qa/permisos.md`, asistente de arranque (`/empezar`), pantallas de Configuración, Clientes, Calendario, Citas, Mensajes, Cobros, Comisiones, Reportes y evento

Esta página es para quien es dueño del negocio y deja listo el sistema: la empresa, los salones, la apariencia, el equipo y las plantillas de WhatsApp. Además puedes hacer todo lo que hace un administrador, en todos los salones, incluso los que crees después. Antes de empezar, lee [Cómo entrar](README.md#cómo-entrar) y [Qué ves según tu rol](README.md#qué-ves-según-tu-rol).

Los ejemplos usan datos inventados: «Salón Jardín Demo», «Ana Ejemplo» y el teléfono `5500000000`.

Para llegar a Configuración, abre **Más → Configuración** (índice con «Empresa», «Apariencia», «Políticas», «Salones», «Catálogo», «Equipo», «Plantillas WhatsApp» y, en Max, «WhatsApp»). Desde Inicio también ves enlaces directos a Empresa, Apariencia, Salones, Equipo y Plantillas WhatsApp; Políticas y Catálogo solo desde ese índice. Desde Calendario, Clientes o un evento el menú lateral de Configuración no aparece (⚠ hallazgo H-42). Tu nombre, correo, teléfono y contraseña están en el menú de la cuenta, en **Perfil**.

## Garantía de daños

La recibes, revisas, devuelves o retienes igual que el administrador ([sus pasos](administrador.md#devolver-o-retener-una-garantía-de-daños)). Lo retenido aparece en el resultado del mes como «Garantías retenidas».

## Empezar

### Dejar lista la instalación

**Para qué:** dejar lo mínimo para operar (tu empresa, tu primer salón y tus políticas) la primera vez que entras.
**Quién:** Propietario. Un administrador o un vendedor nunca ve este asistente: si abre `/empezar`, llega a Inicio ([regla CFG-RN-23](../funciones/configuracion.md#reglas)).

Mientras falte tu empresa, tu salón o tus políticas, cualquier pantalla te lleva al asistente. Va a pantalla completa, un paso a la vez, con «Paso N de M» y una barra arriba, y «Atrás» y «Continuar» abajo. En Starter son 4 pasos; en Plus y Max, 6 ([regla CFG-RN-24](../funciones/configuracion.md#reglas)).

1. Entra con tu correo y contraseña. Si es tu primera vez, elige tu contraseña nueva; después se abre el asistente.
2. **Tu empresa.** Escribe el «Nombre de empresa». Revisa la «Zona horaria»: viene sugerida en Tijuana; elige la de tu salón **antes de apartar la primera fecha**, porque después ya no cambia. Elige el «Color principal» y el «Esquema» («Claro» u «Oscuro»): la pantalla se pinta al momento para que veas cómo queda. Si quieres, sube tu logo (PNG o JPEG para que salga en recibos y contratos). Toca «Continuar» ([regla CFG-RN-28](../funciones/configuracion.md#reglas)).
3. **Tu primer salón.** Escribe el «Nombre del salón» y la «Capacidad (personas)». El salón se renta por día completo, así que el paso no pide montaje ni limpieza: en día completo no cuentan. Si más adelante rentas por horario, los configuras en Configuración → Salones. Toca «Continuar» ([regla CFG-RN-30](../funciones/configuracion.md#reglas)).
4. **Políticas.** Revisa las «Horas de apartado» (48). En Plus y Max revisa también «Días para liquidar» (14), «Descuento máximo del vendedor (%)» (5) y el «Anticipo mínimo»: «Porcentaje» (20) o «Importe fijo» ($1,000.00 sugerido). Toca «Continuar» ([regla CFG-RN-31](../funciones/configuracion.md#reglas)).
5. **Paquetes y servicios** (Plus y Max). En cada renglón elige «Tipo» («Paquete» o «Servicio»), escribe «Nombre» y «Precio (MXN)». «Agregar otro renglón» suma otro. Toca «Continuar», o «Hacerlo después» si aún no lo tienes ([regla CFG-RN-32](../funciones/configuracion.md#reglas)).
6. **Tu equipo** (Plus y Max). Arriba ves «N de M usuarios». Para cada persona escribe «Nombre», «Correo», elige «Rol» y «Salón», escribe la «Contraseña temporal (mínimo 10)» y toca «Agregar usuario». Entrégale la contraseña por un medio privado. Cuando termines, toca «Continuar»; si no agregaste a nadie, el botón dice «Hacerlo después» ([regla CFG-RN-33](../funciones/configuracion.md#reglas)).
7. **Listo para operar.** Lee la lista de lo que falta y toca «Ir a Inicio».

**Al terminar ves:** Inicio con la franja «Primeros pasos · N de M» arriba de las cifras (ver abajo).
**Si algo sale mal:**

- Si un dato está mal, el mensaje sale en su campo, el paso no avanza y lo que escribiste se queda. Corrígelo y vuelve a tocar «Continuar» ([regla CFG-RN-25](../funciones/configuracion.md#reglas)).
- Si se corta la conexión o cierras la aplicación, al volver a entrar retomas donde ibas: cada paso quedó guardado al tocar «Continuar».
- Con «Atrás» vuelves a un paso hecho y lo puedes corregir. Volver al salón y guardar corrige el mismo salón; no crea otro.
- Si en «Tu equipo» ves «Llegaste al tope de usuarios de tu plan. Archiva uno en Configuración para agregar otro.», tu plan ya no admite más personas.
- Si abres un paso que tu plan no incluye, ves «No encontramos esta página.» con «Ir a Inicio».
- Lo que el asistente no pide (razón social, teléfono, correo y dirección de la empresa, el anticipo propio del salón, cómo se renta, el contrato automático, el teléfono y la comisión de cada persona) está en Configuración.

### Seguir los primeros pasos desde Inicio

**Para qué:** terminar lo que dejaste para después y hacer tu primera operación real.
**Quién:** Propietario. El administrador y el vendedor no ven la franja ([regla REP-RN-11](../funciones/panel-y-reportes.md#reglas)).

1. En Inicio, toca la franja «Primeros pasos · N de M». Debajo dice «Sigue:» y lo siguiente que falta.
2. Se despliega la lista. Cada renglón dice «Hecho» o «Pendiente».
3. Toca el botón del pendiente que quieras: «Agregar» en Paquetes y servicios o en Tu equipo (abre ese paso y, al guardar, vuelves a Inicio), «Registrar» para tu primer cliente (abre Clientes con el alta abierta), «Apartar» para apartar una fecha (abre la reserva nueva) y «Abonar» para registrar un abono (abre la pestaña Pagos del último evento apartado).
4. Toca otra vez la franja para plegarla.

**Al terminar ves:** cada renglón se marca solo cuando lo haces de verdad. Cuando todo está hecho, la franja desaparece.
**Si algo sale mal:** «Registra un abono» dice «Tras apartar» y no tiene botón hasta que apartes una fecha. Si archivas tu único salón, la lista vuelve a pedir «Tu primer salón» ([regla CFG-RN-27](../funciones/configuracion.md#reglas)). Ningún pendiente se puede ocultar.

## Lo que haces igual que el administrador

No se repiten aquí. Las tareas de corregir, cancelar y administrar la disponibilidad están en el [manual del administrador](administrador.md), y esas a su vez enlazan las del [manual del vendedor](vendedor.md) (ver la tabla [«Lo que haces igual que el vendedor»](administrador.md#lo-que-haces-igual-que-el-vendedor)). Tú las haces sin límite de salón.

| Tarea                                                                      | Dónde está                                                                                  |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Extender un apartado                                                       | [administrador.md](administrador.md#extender-un-apartado)                                   |
| Re-apartar con abono                                                       | [administrador.md](administrador.md#re-apartar-con-abono)                                   |
| Confirmar sin anticipo                                                     | [administrador.md](administrador.md#confirmar-sin-anticipo)                                 |
| Reprogramar                                                                | [administrador.md](administrador.md#reprogramar)                                            |
| Marcar un evento como realizado                                            | [administrador.md](administrador.md#marcar-un-evento-como-realizado)                        |
| Comentar un evento realizado                                               | [administrador.md](administrador.md#comentar-un-evento-realizado)                           |
| Cancelar un evento                                                         | [administrador.md](administrador.md#cancelar-un-evento)                                     |
| Cambiar el vendedor de una reserva                                         | [administrador.md](administrador.md#cambiar-el-vendedor-de-una-reserva)                     |
| Cotizar con importe libre o con descuento                                  | [administrador.md](administrador.md#cotizar-con-importe-libre-o-con-descuento)              |
| Cambiar el precio de un evento con abonos o confirmado                     | [administrador.md](administrador.md#cambiar-el-precio-de-un-evento-con-abonos-o-confirmado) |
| Registrar un abono con fecha anterior                                      | [administrador.md](administrador.md#registrar-un-abono-con-fecha-anterior)                  |
| Cobrar el cargo de un evento cancelado                                     | [administrador.md](administrador.md#cobrar-el-cargo-de-un-evento-cancelado)                 |
| Anular un abono                                                            | [administrador.md](administrador.md#anular-un-abono)                                        |
| Devolver dinero de un abono                                                | [administrador.md](administrador.md#devolver-dinero-de-un-abono)                            |
| Anular una devolución                                                      | [administrador.md](administrador.md#anular-una-devolución)                                  |
| Decidir un apartado vencido con abono                                      | [administrador.md](administrador.md#decidir-un-apartado-vencido-con-abono)                  |
| Revisar abonos en Cobros: igual que el Administrador, en todos los salones | [administrador.md](administrador.md#revisar-los-abonos-en-cobros)                           |
| Entender el aviso de comisión                                              | [administrador.md](administrador.md#entender-el-aviso-de-comisión)                          |
| Archivar un cliente                                                        | [administrador.md](administrador.md#archivar-un-cliente)                                    |
| Emitir una nueva versión del contrato                                      | [administrador.md](administrador.md#emitir-una-nueva-versión-del-contrato)                  |
| Bloquear una fecha                                                         | [administrador.md](administrador.md#bloquear-una-fecha)                                     |
| Quitar un bloqueo                                                          | [administrador.md](administrador.md#quitar-un-bloqueo)                                      |
| Agendar una cita                                                           | [administrador.md](administrador.md#agendar-una-cita)                                       |
| Reprogramar, editar o cancelar una cita                                    | [administrador.md](administrador.md#reprogramar-editar-o-cancelar-una-cita)                 |
| Cerrar una cita                                                            | [administrador.md](administrador.md#cerrar-una-cita)                                        |
| Ver y conciliar avisos de WhatsApp                                         | [administrador.md](administrador.md#ver-y-conciliar-avisos-de-whatsapp)                     |

## Configurar

Solo tú ves estas pantallas. Si un administrador o un vendedor abre por dirección «Empresa», «Salones» o «Equipo», ve «No tienes permiso para ver esto»; si abre «Apariencia», ve una página no encontrada ([regla CFG-RN-01](../funciones/configuracion.md#reglas)).

### Guardar los datos de la empresa

**Para qué:** dejar el nombre, el teléfono y la dirección que salen en los recibos, contratos y estados de cuenta.
**Quién:** Propietario ([permisos](../qa/permisos.md)).

1. Entra a Inicio y toca «Empresa» en el menú.
2. Llena «Nombre comercial», «Razón social», «Teléfono», «Correo» y «Dirección».
3. Revisa la «Zona horaria». Viene de fábrica en America/Tijuana. Si tu salón está en otra zona, cámbiala **antes de apartar o bloquear la primera fecha**; escríbela como el nombre de la zona, por ejemplo America/Mexico_City. Debajo dice «Se fija al crear la primera reserva.»: después de esa primera fecha ya no se puede cambiar.
4. Toca «Guardar».

**Al terminar ves:** un aviso al centro de la pantalla, «Guardado», que se va solo: se desvanece y desaparece a los 4 segundos, sin botones y sin tapar lo que haces. El nombre comercial se ve en el menú y en los documentos.
**Si algo sale mal:**

- «El nombre debe tener al menos 2 caracteres.» y «El correo no es válido.» te dicen qué campo corregir ([regla CFG-RN-02](../funciones/configuracion.md#reglas)).
- «Zona horaria inválida» significa que el nombre de zona no existe ([regla CFG-RN-04](../funciones/configuracion.md#reglas)).
- Desde que alguien aparta o bloquea una fecha por primera vez, la zona horaria queda fija: el campo aparece apagado con «Fija desde la primera reserva.». Cualquier cambio dice «La zona horaria quedó fija al crear la primera reserva». Elígela bien antes de la primera reserva; el resto de los datos se sigue pudiendo editar.
- No hay campo para el RFC de la empresa.

### Elegir si el contrato se emite solo

**Para qué:** decidir si el contrato se genera automáticamente cuando una reserva queda confirmada.
**Quién:** Propietario.

1. En «Empresa», baja a la sección «Documentos».
2. Marca o desmarca «Emitir el contrato automáticamente al confirmar». Viene marcada.
3. Toca el «Guardar» de esa sección (es un botón distinto al de los datos de la empresa).

**Al terminar ves:** un aviso al centro, «Guardado», que se va solo a los 4 segundos. Con la casilla apagada, el contrato se emite a mano desde la pestaña «Documentos» de cada evento confirmado ([emitir el contrato a mano](vendedor.md#emitir-el-contrato-a-mano)).
**Si algo sale mal:** el cambio solo vale para las confirmaciones que vengan después ([regla CFG-RN-03](../funciones/configuracion.md#reglas)).

### Cambiar las políticas

**Para qué:** fijar cuánto dura un apartado, el anticipo mínimo, cuándo se espera liquidar y el tope de descuento del vendedor.
**Quién:** Propietario.

1. Abre Más → Configuración y toca «Políticas».
2. Revisa «Horas de apartado», «Anticipo mínimo», «Días para liquidar» y «Descuento máximo del vendedor». El porcentaje se escribe como 20, no como 2000.
3. Lee el aviso arriba del botón: el anticipo y los días para liquidar también valen en eventos ya abiertos; las horas de apartado, desde el próximo apartado o extensión; el descuento máximo, desde la próxima cotización.
4. Toca «Guardar».

**Al terminar ves:** un aviso al centro, «Políticas guardadas», que se va solo a los 4 segundos.
**Si algo sale mal:** un porcentaje mayor a 100 o un importe ilegible se señala en su campo ([reglas CFG-RN-10 a CFG-RN-13](../funciones/configuracion.md#reglas)).

### Gestionar el catálogo

**Para qué:** dar de alta paquetes y servicios con los que el equipo cotiza.
**Quién:** Propietario.

1. Abre Más → Configuración y toca «Catálogo».
2. En «Paquetes» o «Servicios», toca «Nuevo paquete» o «Nuevo servicio».
3. Escribe «Nombre» (de 2 a 120 caracteres) y «Precio» en pesos.
4. Toca «Crear paquete» o «Crear servicio».

**Al terminar ves:** un aviso al centro, «Paquete creado» o «Servicio creado», que se va solo a los 4 segundos, y el ítem en la lista. Para corregir, toca «Editar», cambia los datos y guarda (el aviso dice «Paquete guardado» o «Servicio guardado»). Para dar de baja, toca «Archivar»; se abre una ventana al centro que pregunta «¿Archivar …?». Confirma con «Sí, archivar» y el ítem sale de la lista (con «No, conservar» o Esc vuelves sin cambios).
**Si algo sale mal:** una lista vacía dice «Aún no hay paquetes. Crea el primero.» (o lo mismo para servicios). Un ítem archivado ya no aparece aquí ni al cotizar ([regla CFG-RN-22](../funciones/configuracion.md#reglas)).

### Mostrar paquetes y servicios en la página pública

**Para qué:** que quien visita la página pública de tu salón arme una cotización rápida con tus paquetes y servicios y vea un subtotal estimado.
**Quién:** Propietario, en los planes Plus y Max (donde existe el catálogo).

1. Abre Más → Configuración y toca «Catálogo».
2. En cada paquete o servicio que quieras mostrar, toca el interruptor «Mostrar en la página pública».
3. Abre tu página pública (menú de la cuenta → «Vista pública») y baja a «Arma tu cotización».

**Al terminar ves:** un aviso al centro, «Se muestra en la página pública», y el interruptor dice «Sí». Para quitarlo, toca el interruptor otra vez: el aviso dice «Ya no se muestra en la página pública».
**Qué debes saber:** todo empieza apagado, así que al actualizar nada se publica solo. Los visitantes ven el nombre y el precio tal como están en el catálogo; si cambias un precio, lo ven al recargar la página. Un paquete o servicio archivado no se muestra aunque tenga el interruptor encendido. Si ningún paquete está encendido, el bloque no aparece. El visitante elige un paquete a la vez, más servicios con cantidad, y el subtotal es estimado: no incluye impuestos, descuentos ni anticipo. «Enviar mi cotización por WhatsApp» le abre el chat con su selección escrita; en el celular también la ve en una barra inferior con el subtotal mientras arma la cotización. Si antes consultó una fecha en «Consulta tu fecha», con «Cotizar evento aquí» (debajo de «Apartar por WhatsApp» y en cada fecha sugerida) la lleva a su cotización, donde aparece como «Fecha:» con un botón «Quitar», y el mensaje la incluye (y el salón, si tienes más de uno). La aplicación no guarda nada de lo que cotizó ni de la fecha ([reglas CFG-RN-22 y PUB-RN-16 a PUB-RN-19](../funciones/pagina-publica.md#reglas)).

### Crear un salón

**Para qué:** dar de alta un espacio que rentas, para poder reservarlo.
**Quién:** Propietario.

1. Entra a Inicio y toca «Salones» en el menú.
2. En el formulario «Nuevo salón», escribe el «Nombre» (por ejemplo, Salón Jardín Demo).
3. Escribe la «Capacidad (personas)».
4. En «Cómo se renta» elige «Día completo», «Por horario» o «Por turnos». Con «Por turnos» agrega al menos un turno (nombre, inicio, fin y si termina al día siguiente). Un salón por turnos todavía no admite apartados ni bloqueos desde la app.
5. En «Montaje (min antes)» y «Limpieza (min después)» escribe los minutos que el salón necesita antes y después del evento. En «Por horario» se suman a la ocupación: dos reservas no pueden traslaparse ni por esos minutos. En «Día completo» no cuentan: la hoja lo avisa con una nota y los minutos quedan guardados.
6. En «Anticipo del salón» deja «El de la empresa» o define uno propio en porcentaje o en pesos.
7. Toca «Crear salón».

**Al terminar ves:** un aviso al centro, «Salón creado», que se va solo a los 4 segundos, y el salón en la lista, con su modo y su capacidad. Tú ves todos los salones sin asignártelos.
**Si algo sale mal:** «El montaje no puede ser negativo.» y mensajes parecidos te dicen qué número corregir. «Por turnos» sin ningún turno se rechaza ([reglas CFG-RN-05 y CFG-RN-07](../funciones/configuracion.md#reglas)).

### Editar un salón

**Para qué:** corregir nombre, capacidad, modo, montaje, limpieza, anticipo o turnos.
**Quién:** Propietario.

1. En «Salones», toca «Editar» junto al salón.
2. Cambia lo que necesites (los mismos campos que al crear).
3. Toca «Guardar».

**Al terminar ves:** un aviso al centro, «Salón guardado», que se va solo a los 4 segundos.
**Si algo sale mal:** si el salón tiene reservas apartadas o confirmadas, no puedes cambiar el modo de renta hasta reprogramarlas o cancelarlas. Montaje, limpieza, turnos y anticipo sí se pueden guardar con reservas vivas ([reglas CFG-RN-07 y CFG-RN-09](../funciones/configuracion.md#reglas)).

### Archivar un salón

**Para qué:** dar de baja un salón que ya no se renta.
**Quién:** Propietario.

1. En «Salones», toca «Editar» en la tarjeta del salón.
2. Toca «Archivar», debajo de «Guardar». Se abre una ventana al centro de la pantalla, con el fondo atenuado, que pregunta «¿Archivar …?». Confirma con «Sí, archivar»; para volver, toca «No, conservar», toca el fondo o pulsa Esc (la hoja de edición sigue abierta).

**Al terminar ves:** el salón sale de la lista y de los selectores, y ya no recibe borradores nuevos. Sus eventos no se borran ni se mueven.
**Si algo sale mal:** «No puedes archivar este salón: tiene 1 reserva apartada o confirmada. Reprográmalas a otro salón o cancélalas primero.» (o «…tiene 3 reservas…» en plural) significa que antes debes reprogramar o cancelar esas reservas ([regla CFG-RN-08](../funciones/configuracion.md#reglas); ver [Reprogramar](administrador.md#reprogramar) y [Cancelar un evento](administrador.md#cancelar-un-evento)).

### Cambiar el nombre, el color, el esquema y el logo

**Para qué:** que la aplicación se vea como tu empresa.
**Quién:** Propietario.

1. Entra a Inicio y toca «Apariencia» en el menú.
2. Cambia el «Nombre».
3. Elige el «Color principal».
4. En «Esquema» elige «Claro» u «Oscuro». ⚠ Cambia los fondos y textos de toda la aplicación, no solo el menú (hallazgo H-19).
5. Para poner un logo, en «Logo» elige un archivo PNG, JPEG o WebP de hasta 1 MB. Un logo nuevo sustituye al anterior.
6. Si quieres ver cómo queda antes de guardar, toca «Vista previa».
7. Toca «Guardar».

**Al terminar ves:** un aviso al centro, «Guardado», que se va solo a los 4 segundos; si pusiste un logo, se ve en la cabecera de la aplicación en lugar de las iniciales. Con «Vista previa» ves el color y el esquema solo en tu navegador, durante 30 minutos, sin guardar nada ni cambiar lo que ve el resto del equipo.
**Si algo sale mal:**

- «Ese color no se puede leer sobre el fondo» significa que el texto no se leería con ese color; elige uno más claro u oscuro ([regla CFG-RN-15](../funciones/configuracion.md#reglas)).
- «El logo debe ser PNG, JPEG o WebP» y «El logo no puede pasar de 1 MB» te dicen qué archivo usar ([regla CFG-RN-19](../funciones/configuracion.md#reglas)).
- El logo guardado se ve en la cabecera de la aplicación y en los PDF. Para que salga en los recibos y contratos usa PNG o JPEG; un logo WebP solo se ve en la aplicación. Los documentos ya emitidos conservan el logo con el que se emitieron.

### Restablecer la apariencia

**Para qué:** volver al aspecto original del producto.
**Quién:** Propietario.

1. En «Apariencia», toca «Restablecer».

**Al terminar ves:** el color de fábrica del producto (azul) y el esquema claro. El nombre no cambia.
**Si algo sale mal:** la pantalla dice «Vuelve al color y al menú de producto. El nombre no cambia.», y «Restablecer» también quita el logo ([regla CFG-RN-17](../funciones/configuracion.md#reglas)).

### El plan de la instalación

**Para qué:** saber qué áreas tiene esta instalación y qué ve cada quien.
**Quién:** quien opera la instalación. Tú no enciendes ni apagas áreas en Apariencia.

El plan (Starter, Plus o Max) y los topes de salones y usuarios los escribe quien opera la instalación ([regla CFG-RN-20](../funciones/configuracion.md#reglas)). Apariencia solo cambia el nombre, el logo, el color y el esquema.

- **Starter** (1 salón y 3 usuarios). Ves Inicio (la fecha, los eventos del mes y los próximos eventos), Calendario, Clientes y el evento con un precio y sus abonos. En Configuración: Empresa, Apariencia, Políticas (solo las horas de apartado), Salones y Equipo. No ves Cobros, Citas, Reportes, Mensajes, Comisiones, Catálogo ni Plantillas de WhatsApp.
- **Plus** (3 salones y 8 usuarios). Lo de Starter, más Citas, Cobros sin gastos, Catálogo, el anticipo, la liquidación y el descuento en Políticas, el contrato automático en Empresa, y los documentos del evento. Inicio suma las próximas citas y «Cobrado de eventos del mes».
- **Max** (5 salones y 20 usuarios). Lo de Plus, más gastos en Cobros, Comisiones, Reportes, Mensajes y Plantillas de WhatsApp. Inicio suma «Resultado del mes» y «Pendiente a 30 días».

Por encima de Max, cada paso suma 1 salón y 6 usuarios, con las mismas áreas de Max. Si el plan baja, lo ya guardado sigue y vuelve a verse cuando el plan incluye otra vez esa área. Crear un salón o un usuario por encima del tope se rechaza y te pide archivar uno.

## Equipo

### Ver al equipo

**Para qué:** saber quién tiene acceso y a qué salones.
**Quién:** Propietario.

1. Entra a Inicio y toca «Equipo» en el menú.

**Al terminar ves:** la lista de usuarios activos, cada uno con su nombre y rol (Propietario, Administrador o Vendedor) y sus salones, o «Todos los salones» si es propietario, o «Sin salones asignados».
**Si algo sale mal:** nada que corregir aquí. La lista no incluye a usuarios archivados ([regla ACC-RN-06](../funciones/acceso-y-equipo.md#reglas)).

### Dar de alta a un usuario

**Para qué:** darle acceso a una persona de tu equipo.
**Quién:** Propietario. Nadie más puede crear usuarios.

1. Antes, crea los salones donde va a trabajar (ver «Crear un salón»).
2. En «Equipo», baja al formulario «Nuevo usuario».
3. Escribe el «Nombre» y el «Correo».
4. Escribe la «Contraseña temporal (mínimo 10)». Se ve mientras la escribes. Elige una contraseña de prueba, distinta en cada persona, que no uses en ningún otro lugar.
5. En «Rol» elige Vendedor, Administrador o Propietario. Vendedor es la opción inicial.
6. En «Salones asignados (no aplica a propietario)» marca los salones de esa persona. Un propietario ve todos sin marcar ninguno.
7. Si es vendedor o administrador, revisa el «% de comisión por defecto» (empieza en 10 %).
8. Toca «Crear usuario».
9. Entrega la contraseña temporal a la persona por un medio privado.

**Al terminar ves:** un aviso al centro, «Usuario creado», que se va solo a los 4 segundos. La persona entra en «Cita Ágil» con su correo y esa contraseña. Antes de Inicio, la aplicación le pide elegir otra, distinta a la temporal. Vale igual si el rol es Vendedor, Administrador o Propietario.
**Si algo sale mal:**

- «Ese correo ya está registrado» significa que ya existe un usuario con ese correo; no se crea nada ([regla ACC-RN-07](../funciones/acceso-y-equipo.md#reglas)).
- «La contraseña debe tener al menos 10 caracteres.» y «El correo no es válido.» te dicen qué corregir.
- «Algún salón no existe» significa que un salón elegido ya no existe; recarga la página y vuelve a elegir.
- Un administrador o vendedor sin ningún salón asignado entra pero no ve actividad de ninguna reserva: Inicio le dice «Sin salones asignados». Corrígelo con «Editar acceso» (ver abajo).
- En Perfil puede cambiar su nombre, su correo y su teléfono, y restablecer su contraseña. Al restablecerla se cierran sus sesiones y vuelve a entrar.

### Editar el acceso de un usuario

**Para qué:** cambiar el rol o los salones de alguien del equipo.
**Quién:** Propietario.

1. En «Equipo», toca «Editar acceso» en la tarjeta de la persona.
2. Elige el «Rol». Si es Administrador o Vendedor, marca sus salones (puedes dejar ninguno).
3. Toca «Guardar usuario».

**Al terminar ves:** el rol y los salones actualizados en la lista. Si la persona es Propietario, la hoja dice que ve todos los salones y no muestra casillas.
**Si algo sale mal:** «Tiene que quedar al menos un propietario» significa que no puedes bajar el rol del último propietario activo ([reglas ACC-RN-14 y ACC-RN-16](../funciones/acceso-y-equipo.md#reglas)). El cambio vale en la siguiente pantalla que abra esa persona, sin cerrar sesión ([regla ACC-RN-05](../funciones/acceso-y-equipo.md#reglas)).

### Archivar a un usuario

**Para qué:** quitar el acceso a alguien que ya no trabaja en el negocio.
**Quién:** Propietario.

1. En «Equipo», toca «Archivar» en la tarjeta de la persona (no aparece en la tuya).
2. Se abre una ventana al centro de la pantalla, con el fondo atenuado, que pregunta «¿Archivar a …?» con su nombre. Confirma con «Sí, archivar»; para volver, toca «No, conservar», toca el fondo o pulsa Esc.

**Al terminar ves:** esa persona sale de la lista y no puede volver a entrar; su historial se conserva.
**Si algo sale mal:** «No puedes archivar tu propio usuario» ([regla ACC-RN-13](../funciones/acceso-y-equipo.md#reglas)).

### Guardar el teléfono de un usuario

**Para qué:** que el vendedor reciba los avisos de citas por WhatsApp.
**Quién:** Propietario.

1. En «Equipo», busca a la persona en la lista.
2. En «Teléfono de …» escribe el teléfono de México (con máscara, con `52`, `+52`, `01` o `521`; queda en 10 dígitos, por ejemplo `5500000001`) o déjalo vacío para quitarlo.
3. Toca «Guardar teléfono».

**Al terminar ves:** un aviso al centro, «Guardado», y el teléfono guardado. Si quedó vacío, debajo dice «Sin teléfono: no recibirá avisos de citas por WhatsApp.».
**Si algo sale mal:** al agendar una cita para un vendedor sin teléfono, la pantalla de «Nueva cita» avisa «No recibirá avisos por WhatsApp: el vendedor no tiene teléfono registrado.» y la cita se crea igual ([regla MSG-RN-10](../funciones/mensajes-whatsapp.md#reglas) y [regla CIT-RN-18](../funciones/citas.md#reglas)).

### Editar las plantillas de WhatsApp

**Para qué:** cambiar el texto, los destinatarios o apagar un aviso de cita.
**Quién:** Propietario. Las plantillas aparecen cuando el plan incluye avisos de WhatsApp. Ese plan lo fija quien opera la instalación.

1. En Inicio, toca «Plantillas WhatsApp» (o abre Más → Configuración y vuelve a Inicio si hace falta).
2. Toca la plantilla que quieres cambiar («Al registrar», «1 hora antes», «30 minutos antes», «Al inicio» o «Reprogramación»). Solo se abre esa.
3. Edita «Texto del mensaje». Para una variable, elige su nombre en «Insertar variable» (por ejemplo «Nombre de cliente») y toca «Insertar»: en el texto queda el marcador.
4. Elige «Destinatarios»: Vendedor, Cliente o Ambos.
5. Enciende o apaga «Habilitar mensaje automático».
6. Toca «Guardar». «Cancelar» cierra la tarjeta sin guardar.

**Al terminar ves:** un aviso al centro, «Guardado», que se va solo a los 4 segundos. La vista previa debajo muestra el texto con datos de ejemplo, con cada dato en su línea. Lo ya enviado no cambia. Los textos de partida traen un icono por dato; la fecha sale sin año, la hora en 12 horas («11:15 am») y el teléfono con máscara ([regla MSG-RN-14](../funciones/mensajes-whatsapp.md#reglas) y [regla MSG-RN-15](../funciones/mensajes-whatsapp.md#reglas)).
**Si algo sale mal:** si el plan no incluye avisos de WhatsApp, esta pantalla no está: el plan lo fija quien opera la instalación ([regla MSG-RN-13](../funciones/mensajes-whatsapp.md#reglas) y [regla MSG-RN-22](../funciones/mensajes-whatsapp.md#reglas)). Una variable desconocida en el texto se rechaza al guardar.

### Vincular el teléfono de WhatsApp

**Para qué:** ver si el número que manda los avisos de citas está conectado y, si falta, vincularlo con tu teléfono. Es una pantalla En construcción (sale en la 1.2.0).
**Quién:** Propietario. La pantalla aparece cuando el plan incluye avisos de WhatsApp. Antes, quien opera tu instalación da de alta el proveedor, la instancia y el token; tú solo escaneas el código.

1. Abre Más → Configuración y toca «WhatsApp» («Número que manda los avisos»).
2. Mira la etiqueta de arriba:
   - **Conectado**: un icono grande de palomita verde, el título «WhatsApp conectado» y «Los avisos salen desde este número.» No hay nada más que hacer. Debajo, «Qué sale desde aquí» recuerda qué avisos salen, y dos botones te llevan a «Editar plantillas» y a «Ver mensajes enviados».
   - **Sin vincular**: aparece el código QR. En tu teléfono, abre WhatsApp, entra a «Dispositivos vinculados», toca «Vincular un dispositivo» y apunta la cámara al código de la pantalla.
   - **Iniciando**: «Preparando tu número…». Espera; la página se actualiza sola cada 15 segundos.
   - **Con problema**: la pantalla dice el motivo (por ejemplo, token inválido o instancia borrada en el proveedor).
   - **Sin configurar**: «Tu número de WhatsApp todavía no está dado de alta. Pídeselo al equipo de Cita Ágil.»
   - **Simulado**: «Modo de prueba: los avisos no salen por WhatsApp.» Solo pasa en instalaciones de prueba o ensayo.
3. Si el código QR ya venció o no cargó, toca «Actualizar código». Mientras esperas, la página se actualiza sola cada 15 segundos y deja de hacerlo al conectar. Si pasan unos 10 minutos sin conectar, dice «Dejamos de actualizar solos. Toca el botón para revisar otra vez.»

**Al terminar ves:** el icono de palomita, «WhatsApp conectado» y la etiqueta «Conectado». Desde ese momento los avisos de citas salen desde tu número.
**Si algo sale mal:** con «Con problema» o «Sin configurar», avísale al equipo de Cita Ágil: el proveedor, la instancia y el token los cambia el operador, no tú. Si el código no aparece («El código todavía no está listo. Toca «Actualizar código» en unos segundos.»), vuelve a intentar en unos segundos. Esta pantalla no desvincula el teléfono ni cambia de número ([regla MSG-RN-24](../funciones/mensajes-whatsapp.md#reglas) y [regla MSG-RN-25](../funciones/mensajes-whatsapp.md#reglas)). Un aviso que quedó Incierto con Green API no se reintenta solo: revisa en el teléfono si salió y usa «Confirmar enviado» o «Reenviar como nuevo» en Mensajes ([regla MSG-RN-26](../funciones/mensajes-whatsapp.md#reglas)).

### Los avisos del sistema al grupo de WhatsApp

**Para qué:** enterarte por WhatsApp, sin abrir la aplicación, de lo que pasa en el negocio. Es una función En construcción (sale en la 1.2.0).
**Quién:** Propietario. Funciona solo con el plan Max y solo si el equipo de Cita Ágil dejó configurado el grupo de tu instalación. En la aplicación no hay una pantalla para activarlo ni para elegir el grupo.

1. Crea en WhatsApp el grupo al que quieres que lleguen los avisos y mete a las personas que deben enterarse.
2. Pídele al equipo de Cita Ágil que lo configure, y avísale cuál es el grupo. Ellos hacen la configuración; tú no tienes que escribir nada en la aplicación.
3. Cuando esté listo, cada vez que alguien de tu equipo haga una de estas cosas, llega un aviso corto al grupo:
   - **Evento registrado:** se crea el borrador de un evento (desde el Calendario o desde la ficha del cliente). Dice el tipo y el estado, el cliente, la fecha, el salón y quién lo registró.
   - **Abono registrado:** se contabiliza un abono. Dice el importe y la forma de pago, lo pagado, el total y lo pendiente, y si ese abono dejó el evento Confirmado. Un abono por transferencia o depósito avisa cuando se acepta, no cuando se sube el comprobante.
   - **Gasto registrado:** se registra un gasto. Dice el concepto, el importe y, si lo tiene, el evento.
   - **Cambio en el evento:** cambia la fecha, el horario, el salón, los asistentes o el total (al agregar o quitar una línea), o se cancela. Dice qué era y qué quedó. Cambiar las notas, el tipo de evento o el vendedor no avisa.

4. Para revisar lo que se mandó, toca «Más», «Mensajes» y el botón «Avisos del grupo». Ves los últimos 50 avisos, el más reciente primero, cada uno con su tipo, la fecha y la hora, su estado (Pendiente, Enviado, Falló, Incierto…) y el texto tal como salió. Es solo lectura: no hay botones para reintentar.

**Al terminar ves:** los avisos llegan al grupo desde el número de WhatsApp de la instalación y quedan listados en «Avisos del grupo». Los textos son fijos: no los editas ni apagas uno por uno.
**Ten en cuenta:** los importes de abonos, gastos y totales los ve **cualquiera que esté en el grupo**, aunque su rol (por ejemplo, un vendedor) no vea Cobros en la aplicación. La aplicación no controla quién está en el grupo: decídelo tú al armarlo. Anular un abono o un gasto no avisa. Las importaciones del sistema anterior tampoco avisan.
**Si algo sale mal:** si no llega ningún aviso, abre «Avisos del grupo»: si dice «El operador aún no configuró el grupo de avisos.», falta el grupo; si un aviso dice «Falló», debajo se lee la causa. Revisa que tu plan sea Max y pídele al equipo de Cita Ágil que revise el grupo (por ejemplo, si el número salió del grupo o el grupo se borró, el aviso falla). Un fallo del grupo no afecta lo que tu equipo registró ni los avisos de citas ([reglas MSG-RN-27 a MSG-RN-34](../funciones/mensajes-whatsapp.md#reglas)).

### Ayudar a alguien que olvidó su contraseña

**Para qué:** devolverle el acceso a una persona de tu equipo.
**Quién:** Propietario, con ayuda de la persona responsable del sistema.

1. En «Equipo», toca «Editar» en la tarjeta de la persona y luego «Generar enlace de recuperación». Copia el enlace. Vale una sola vez y caduca a los 30 minutos. Si no puedes entrar a Equipo, la persona responsable del sistema puede generarlo por consola.
2. Entrega el enlace a la persona por un medio privado. Vale una sola vez y caduca a los 30 minutos.
3. La persona lo abre, escribe su contraseña nueva en «Nueva contraseña (mínimo 10)» y toca «Guardar» (ver [Si olvidaste tu contraseña](README.md#si-olvidaste-tu-contraseña)).

**Al terminar ves:** la persona entra con su contraseña nueva. Al guardarla se cerraron todas sus sesiones anteriores.
**Si algo sale mal:** si la persona ve «El enlace no es válido o ya caducó», pide otro enlace ([regla ACC-RN-11](../funciones/acceso-y-equipo.md#reglas) y [regla ACC-RN-12](../funciones/acceso-y-equipo.md#reglas)).

## Lo demás

### Ver todos los salones y abrir cualquier evento

**Para qué:** supervisar todo el negocio sin que te asignen salones.
**Quién:** Propietario.

1. En Inicio, el selector de salón de arriba incluye todos los salones, también los que se creen después.
2. En «Calendario», el selector «Salón» trae «Todos» y cada salón.
3. Abre cualquier evento o cliente: tú no ves páginas «no encontradas» por falta de alcance.

**Al terminar ves:** el calendario y las fichas de toda la empresa.
**Si algo sale mal:** si entras con la sesión de un administrador o vendedor ves solo sus salones; es normal ([regla ACC-RN-02](../funciones/acceso-y-equipo.md#reglas) y [regla EVT-RN-05](../funciones/eventos-y-cotizaciones.md#reglas)).

## Lo que todavía no se puede hacer desde la pantalla

Estas cosas son tuyas según el diseño del producto, pero hoy no tienen pantalla. Están registradas como hallazgos para decidir en qué entrega llegan.

- Fusionar clientes duplicados: la pantalla solo avisa del duplicado ([Clientes](../funciones/clientes.md)).
- Consultar la auditoría completa: no tiene pantalla. Cada evento muestra su historial en la pestaña «Historial».

## Caja, gastos y comisiones

**Para qué:** ver el dinero del mes, registrar gastos (incluso generales) y pagar comisiones a tu equipo.
**Quién:** Propietario, en todos los salones.

1. **Cobros** (`/cobros`): pestañas «Movimientos» (el mes de tus eventos: lo cobrado de esos eventos, sus gastos, la comisión generada y el resultado del mes, con filtros), «Por día» (la caja real: cuadre por forma de pago) y «Por revisar». Desde ahí registras gastos de salón o **General** y anulas abonos o gastos como en el evento. En «Movimientos» el mes se elige con las flechas o con el selector y se ven los 5 movimientos más recientes; «Ver todos» abre el resto agrupado por día, y cada abono o gasto dice la fecha de su evento. Un anticipo de un evento de otro mes no suma en el mes: se ve aparte, en «Dinero de otros meses (liquidez)». Los pagos de comisión se ven solo en «Por día». El detalle de un gasto muestra su nota y el de una transferencia o depósito ya aceptado dice «Aceptado por …».
2. **Comisiones** (Más → Comisiones): lista de vendedores con lo **disponible** para pagar y lo que está **por liberar** (se libera el día de cada evento; un cancelado no suma). Entras a cada uno para ver asientos, **Pagar** lo disponible (total o parcial) o **Anular** un pago con motivo. También ves «Mis comisiones» si te asignas ventas.
3. En **Equipo**, al crear o editar un usuario, cambias su «% de comisión por defecto» (los eventos nuevos heredan ese valor al asignar vendedor).
4. En **Inicio** ves «Cobrado de eventos del mes» (lo cobrado de los eventos de ese mes, sin importar cuándo se pagó cada abono), «Resultado del mes» (eso, menos los gastos y la comisión generada de esos eventos), «Pendiente a 30 días» y los pendientes, incluidos el apartado vencido con abono, el confirmado con anticipo insuficiente y el PDF que no se pudo generar.

Detalle: [Caja, gastos y cobros](../funciones/caja-gastos-cobros.md) · [Comisiones](../funciones/comisiones.md).

## Ver reportes y exportar

**Para qué:** comparar un mes y bajar cada cifra a una hoja de cálculo.
**Quién:** Propietario, en todos los salones ([permisos](../qa/permisos.md)).

1. En Calendario, Clientes o un evento, toca «Más» y luego «Reportes».
2. La pantalla abre en el mes en curso, con el nombre del mes y el año (por ejemplo, «octubre 2026»). Toca «Mes anterior» o «Mes siguiente», o elige el mes en el selector, para cambiar de mes. El salón es el del selector de arriba; con «Todos» ves también los gastos generales y los pagos de comisión.
3. Lee los siete bloques. Cada uno trae su definición y «Exportar CSV». En «Flujo de caja», «Exportar movimientos» baja además cada movimiento, con la fecha en que se capturó.
4. En Inicio, la tarjeta «Pendiente a 30 días» abre Reportes. Ahí siguen «A 7 días» y «A 30 días». «Ventas por vendedor» no está en Inicio: está en Reportes. En la computadora, Reportes está en la barra izquierda; en el celular, en Más.

**Al terminar ves:** el archivo se descarga sin salir de Reportes. Excel en español lo abre por columnas. El de movimientos incluye la columna «fecha de captura».
**Si algo sale mal:** si la dirección del archivo trae un rango ilegible, la descarga responde «Indica un rango de fechas válido» ([regla REP-RN-10](../funciones/panel-y-reportes.md#reglas)). El pendiente no usa el mes: cuenta desde hoy ([regla REP-RN-07](../funciones/panel-y-reportes.md#reglas)).
