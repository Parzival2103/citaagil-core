# Decisiones por pantalla

Lo que una pantalla hace distinto del [patrón general](ui-patterns.md). No se promueve a regla del producto. La identidad común está en [identidad visual](visual-identity.md).

Una fila de «Verificación» dice lo que `docs/status.md` anotó como recorrido, no lo que el código parece. Oscuro y un primario claro no se recorrieron en esta pasada.

Revisado: 2026-10-28 contra `main` en `9880805` y el registro de `docs/status.md`. Sección «Asistente de arranque»: 2026-11-02 contra `be7246f` (rama `v8-onboarding`); paso Salón: 2026-11-19 contra `62845af`.

## Inicio

La cifra del mes y el pendiente a 30 días usan `KpiCard`: etiqueta arriba, número debajo, sin la palabra «Ver» en la cifra. La tarjeta del día abre el mes. Las listas de citas y eventos próximos comparten `ScheduleList` con la agenda.

La cabecera móvil va en dos niveles, sin el nombre comercial ni «Mis salones» cuando hay un solo salón. El menú de la cuenta lleva «Cerrar sesión». En escritorio los módulos van en la barra lateral. Perfil se abre desde la cuenta, no desde Más. Tiene dos superficies, Datos y Contraseña, como los formularios de Configuración. El correo se edita. Restablecer la contraseña cierra las sesiones.

**Verificación.** Anotada el 2026-10-27, en `main` (`78a54b5`): 390 y 1280, propietario, claro, primario de esa instalación. No se recorrió carga, error, vacío largo, vendedor, oscuro ni primario claro.

## Calendario

Mes y Agenda son dos segmentos con `appearance="soft"`. Esta pantalla pasa `toggle`: tocar el segmento activo cambia a la otra vista y el indicador se desliza. Es la excepción al patrón, pedida para este par y presente en `main`. No se copia a otros controles.

El cambio de vista funde el contenido en `--motion-crossfade`. Las celdas del mes usan el ancho del calendario (`@container`, `@min-[30rem]`), no el de la ventana. El panel del día es `motion-panel`, no `Sheet`.

**Verificación.** Anotada el 2026-10-27, en `main` (`f610ccd`): 390 y 1280, propietario, claro. No se recorrió vendedor, administrador, oscuro ni primario claro.

## Citas

La lista agrupa por día: un título de día y, debajo, una sola superficie con filas. Cada fila lleva `DateMark`, hora, tipo, salón y `Badge` suave del estado. El vendedor se esconde o se muestra con `@min-[36rem]` dentro de esa tarjeta. El periodo es Día o Semana, con Anterior, Hoy y Siguiente como tres controles distintos. El filtro de vendedor aplica al elegirlo.

En el detalle, el resumen (fecha, hora, salón, contactos) va primero. «Gestionar cita» va antes de los avisos de WhatsApp. El motivo de una cancelación se ve. El historial de avisos se agrupa por el momento programado y cada aviso se puede abrir.

**Verificación.** La misma anotación que Calendario (`f610ccd`): detalle en programada, cancelada, realizada y no asistió; lista en semana y día; cambio de rango. No se recorrió como vendedor.

## Clientes

La lista es de tarjetas sueltas: iniciales, nombre, teléfono, etapa en `Badge` suave con punto, chevron. «+ Nuevo cliente» es el botón primario, a la derecha del título, y el alta empieza oculta. Al abrirlo, en escritorio la lista se corre a la izquierda y el formulario queda al lado; en el teléfono es una hoja desde abajo, con la X roja. La búsqueda es un campo con icono.

La ficha abre con iniciales, nombre, teléfono y la etapa en `Badge` suave. En la fila de acciones, «Nueva cita» es el botón primario, a su lado está el teléfono para marcar, y «Archivar» queda a la derecha en rojo. «Editar» solo está en la tarjeta de información. Debajo, esa tarjeta y «Nueva reserva». Eventos, Citas y Pagos son tres pestañas: se ve una a la vez. Sin datos, esa pestaña muestra el indicador con icono y la acción.

**Verificación.** Anotada el 2026-10-27, en `main` (`9880805`): lista a 390, propietario, claro. No se anota el escritorio de esta lista en esa pasada.

## Cobros

Tres secciones con `SegmentedControl` `soft` y `stretch`: Movimientos, Por día, Por revisar (con el conteo). Cada segmento abre la suya.

El resumen del periodo muestra el neto como cifra grande en color de texto, y entradas y salidas en bloques `success` y `danger` con palabra e icono. Eso es jerarquía de esta pantalla, no el significado del primario.

En Movimientos, un día con más de cinco movimientos muestra cinco y «Ver N más» / «Ver menos» en el mismo sitio, con transición de altura. El cinco es de este grupo anidado. La lista del periodo no se pagina así.

En Por día, si la fecha no es hoy, la flecha del lado contrario se sustituye por «Hoy». Anterior y Siguiente no cambian de significado en las otras pantallas. Aquí se aceptó esa sustitución para no sumar un tercer control en la pastilla. Queda limitada a este panel.

Por revisar, si la cola está vacía, muestra un estado propio («¡Todo en orden!») con icono de hecho. No es `EmptyState`.

**Verificación.** Anotada el 2026-10-27, en `main` (`9880805`): 390, propietario, claro; Movimientos, Por día (hoy, atrás y adelante) y Por revisar vacío. No se recorrió un abono real ni el escritorio de Cobros en esa pasada.

## Reportes

Arriba van tres tarjetas: flujo neto, venta contratada y resultado operativo. Si la cifra es cero y no hay variación contra el mes anterior, debajo dice «Sin movimientos todavía», «Sin eventos registrados» o «Sin información aún». Si hay variación, se ve el porcentaje.

Un bloque sin datos de ese periodo no muestra una tabla o una lista en cero. Muestra un indicador centrado: icono de trazo en el color de acento, título y una frase. «Flujo del periodo» ofrece «Registrar movimiento» (abre Cobros). «Venta contratada» ofrece «Nuevo evento» (abre la reserva del calendario). «Ventas por vendedor», «Ocupación», «Pendiente a 7 y 30 días» y «Resultado operativo» no llevan botón. La definición del bloque y «Exportar CSV» se quedan. Ocupación sigue en filas si hay un salón por turnos o un mes sin días vendibles. El pendiente con saldo sigue mostrando «A 7 días» y «A 30 días».

No es `EmptyState`. El icono usa el mismo acento que el resto de la pantalla.

**Verificación.** 2026-10-28, propietario, claro, primario de la instalación: escritorio y 390. Un mes sin movimientos ni eventos muestra el indicador en flujo, venta, vendedores, ocupación y resultado. Un mes con eventos conserva la cifra, el desglose y las filas. «Registrar movimiento» abre Cobros. «Nuevo evento» abre Nueva reserva. El pendiente con saldo sigue en «A 7 días» y «A 30 días».

## Comisiones

En `main`, la lista muestra el nombre y el saldo, y el desglose agrupa asientos por evento. Un pago de comisión también escribe un asiento sin evento (importe negativo). Ese asiento entra en el saldo: la suma de todos los asientos es la regla de producto ([COM-RN-12](../funciones/comisiones.md)).

Hay cambios locales, sin commit y sin revisión anotada, que pintan el saldo en color primario y dejan de mostrar el grupo «Sin evento». No son una decisión de esta guía. Ocultar el asiento solo porque el pago ya está en «Pagos registrados» mezcla la presentación con el registro. Si más adelante se agrupa o se jerarquiza, el asiento sigue siendo consultable. El corte entre saldo ya exigible y saldo de eventos futuros no está decidido: el número grande sigue siendo el saldo completo.

**Verificación.** La de V6b está en el registro de esa entrega. La jerarquía pedida en la sesión del 2026-10-28 no tiene recorrido anotado.

## Configuración

Hay siete secciones. No usan el control deslizante: la subnavegación es el subrayado de `Tabs`, el activo en primario, y la fila se desplaza a la derecha si no cabe. Al bajar, la barra se queda pegada al borde superior del contenido. Tocar la sección activa no cambia de lugar.

El hub es una lista de tarjetas sueltas, con el nombre, la descripción y un chevron. Equipo es una tarjeta por persona: iniciales, nombre, salones y el rol. «Nuevo usuario» va en la misma fila que el título. La comisión y el teléfono se ven en la tarjeta (icono, etiqueta y valor) y se editan dentro de «Editar», junto con el rol, los salones y «Generar enlace de recuperación». Quien entra con la contraseña del alta elige otra antes de Inicio. Sin personas, la pantalla muestra el vacío ilustrado. Salones y Catálogo usan el mismo vacío cuando no hay filas.

Empresa, Políticas y Apariencia dejan el formulario como formulario, sobre `Surface`. Políticas, en escritorio, usa dos columnas como Empresa. Salones es una tarjeta por salón: iniciales, nombre, capacidad, cómo se renta, montaje, limpieza y anticipo. «Nuevo salón» va en la misma fila que el título. «Editar» es contorno y queda arriba a la derecha. «Archivar» está dentro de la hoja de edición, debajo de «Guardar»; los dos usan el ancho de la hoja. Catálogo es una tarjeta por paquete o servicio, con el precio a la derecha del nombre. «Nuevo paquete» es el botón primario y «Nuevo servicio» es contorno; los dos van juntos a la derecha, en una fila. «Editar» es contorno y «Archivar» es rojo. La introducción de Plantillas de WhatsApp lleva el logo de WhatsApp. Cada plantilla es una tarjeta cerrada: icono, título, destinatarios y la insignia «Habilitada» o «Deshabilitada». Se abre una a la vez, en el mismo lugar. Dentro están el texto, el selector «Insertar variable» (muestra el nombre, por ejemplo «Nombre de cliente», e inserta el marcador), la vista previa, los destinatarios, el interruptor y «Cancelar» / «Guardar».

Nada de esto cambia permisos, campos ni lo que se guarda.

## Asistente de arranque

Vive en `src/app/(onboarding)/empezar`, fuera del shell: sin barra superior, sin menú lateral y sin barra inferior. Un paso por URL (`/empezar/empresa`, `/salon`, `/politicas`, `/catalogo`, `/equipo`, `/listo`); `/empezar` solo redirige al primer obligatorio pendiente. Las reglas de producto están en [CFG-RN-23 a CFG-RN-33](../funciones/configuracion.md#reglas) y la lista final en [REP-RN-11](../funciones/panel-y-reportes.md#reglas).

El marco es común (`WizardFrame`): cabecera con el icono de la app, «Paso N de M», la barra segmentada (`<ol aria-label="Avance">`, un segmento por paso del plan, con el nombre del paso y «(hecho)» o «(actual)» para lector de pantalla), el icono del paso en un recuadro tenue del primario, el título y una frase. La barra pinta los segmentos hasta el paso actual por su posición, no por el avance guardado. En el teléfono ocupa toda la pantalla; desde `md` es una tarjeta centrada (`max-w-4xl`) con borde y sombra sobre el fondo, con tres manchas difusas del primario que solo decoran.

El pie (`WizardFooter`) va dentro del `<form>` del paso. En el teléfono queda fijo al borde inferior, con el margen del área segura, y el contenido deja `pb-32` para que el último campo se alcance con el desplazamiento. Desde `md` deja de ser fijo: queda dentro de la tarjeta, separado por una línea y pegado abajo. «Atrás» es un enlace de contorno a la izquierda (no existe en el primer paso); a la derecha va el botón principal («Continuar», «Guardar» si el paso se abrió desde Inicio, o «Ir a Inicio» en Listo) y, en Catálogo y Equipo, «Hacerlo después» como botón fantasma. En Equipo el pie no envía el formulario: es un enlace que dice «Hacerlo después» o «Continuar» según haya usuarios, y el alta tiene su propio botón de contorno punteado, «Agregar usuario».

Cada formulario usa las primitivas de campo (`Field`, `controlClass`), muestra el error en el campo y cancela el `reset` del formulario para que lo escrito no se borre al fallar. El paso Salón no pide «Montaje y limpieza» en día completo; si el salón ya se renta por horario o por turnos, va en un `<details>` plegado. Políticas, en escritorio, pone los campos a la izquierda y el anticipo en una superficie aparte a la derecha. Un paso fuera del plan usa la página `not-found` del grupo: «No encontramos esta página.» y «Ir a Inicio».

La franja de Inicio (`OnboardingStrip`) es una tarjeta con un botón de ancho completo (`aria-expanded`, mínimo 56 px de alto) que pliega y despliega la lista en el mismo lugar; el estado es local y no se guarda. La lista (`OnboardingChecklist`) es la misma en la franja y en Listo: un renglón de 64 px por ítem con marca de color más la palabra «Hecho», «Pendiente» o «Tras apartar», y un botón de contorno de ancho fijo para el pendiente.

**Verificación.** Las capturas a 390 y 1280 de cada paso y de la franja (carga, error, vacío y contenido extenso) son la Task 16 del plan de V8 y aún no están anotadas en `docs/status.md`. El recorrido a 390×844 y con teclado lo corre `tests/e2e/onboarding/ca11-onboarding.spec.ts`.

## Mensajes

La barra no es el control segmentado: es una fila de subrayado, como Configuración. Si no cabe, se desplaza a la derecha sin bajar de línea, y al bajar la página se queda pegada arriba. El orden es Pendientes, Aceptados, Fallidos, Cancelados, Inciertos y, al final, Enviados. Cada nombre lleva el conteo de esa pestaña, por ejemplo «Pendientes (3)». Enviados no se quita: la pantalla sigue teniendo las seis pestañas.

## Contradicciones

No se resuelven cambiando cálculos ni permisos. La fuente de autoridad va en cada fila. El código no se modificó al escribir esto.

| Tema                | Qué dice cada fuente                                                                                                                                                                                                                                         | Autoridad                                                                                                                                                                               |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cuerpo de texto     | El spec §7.1 pide 16 px. `AppShell` usa 15 px (`0.9375rem`) por debajo de `md` y 16 px desde ahí.                                                                                                                                                            | El spec. El desfase queda en el código hasta una tarea de interfaz.                                                                                                                     |
| Color de acento     | D-25 y `DEFAULT_PRIMARY` (`#366EDD`, el azul del logo actual) definen un primario por instalación. Cada instalación puede guardar otro; el guardado manda.                                                                                                   | D-25. Una guía no puede llamar «azul» al acento del producto: el acento es el primario que tenga guardada la instalación.                                                               |
| Asiento sin evento  | COM-RN-12: el saldo incluye todos los asientos, también el pago. El desglose en `main` muestra el grupo «Sin evento». Un cambio local lo quita de la lista. Esta revisión pide no borrar una representación contable solo para evitar una repetición visual. | El catálogo y el spec, para el saldo y para que el asiento exista. La presentación local no está verificada ni adoptada aquí.                                                           |
| Segmento activo     | El patrón de `SegmentedControl` es abrir la vista de ese segmento. Calendario, en `main`, pasa `toggle` y el activo cambia a la otra vista.                                                                                                                  | El patrón general es el de [patrones](ui-patterns.md#segmentedcontrol-y-tabs). La excepción implementada es solo Calendario, arriba. No se extiende y no se revierte en este documento. |
| Hoy en la pastilla  | El patrón conserva Anterior, Siguiente y Hoy como tres controles. Cobros → Por día, en `main`, reemplaza una flecha por Hoy.                                                                                                                                 | El patrón general está en [patrones](ui-patterns.md#navegación-en-el-tiempo). La sustitución queda descrita solo en Cobros.                                                             |
| Tope de cinco filas | No es un token ni una regla de lista. Cobros → Movimientos lo usa dentro de un día.                                                                                                                                                                          | Decisión de Cobros, no del sistema.                                                                                                                                                     |
