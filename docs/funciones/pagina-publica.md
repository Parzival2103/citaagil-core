# Página pública

> Estado: En construcción (página pública, sin versión asignada; sale en la 1.1.0 junto con el importador) · Revisado: 2026-11-12 contra `b5f67f7` · Fuente: spec D-31, R-18, CA-29, §4.4, §5.1, I-10, §7.2; [diseño de la página pública](../superpowers/specs/2026-11-07-landing-design.md) §1 a §6

## Qué resuelve

Cada instalación puede tener una página pública en su dirección principal (`/`) para quien todavía no es cliente: el visitante ve el salón con sus fotos, sus espacios, sus paquetes con precio «desde», las amenidades, las reglas de reserva y la ubicación. Puede preguntar si una fecha está libre y, si no lo está, ver otras fechas cercanas que sí. Para cotizar o apartar escribe por WhatsApp, con el mensaje ya redactado. Así el salón contesta «¿tienen libre el sábado?» sin depender de un chat.

La página usa los colores y el logo del salón, no los de Cita Ágil. Existe en todos los planes (D-31).

Hoy no es una pantalla de la aplicación: el contenido lo arma y lo carga el operador desde la terminal. Más adelante el Propietario podrá editarlo desde la aplicación; esa pantalla todavía no existe.

## Quién puede hacerlo

| Acción                                                  | Propietario | Administrador | Vendedor | Operador (terminal) | Visitante (sin sesión) |
| ------------------------------------------------------- | ----------- | ------------- | -------- | ------------------- | ---------------------- |
| Cargar, actualizar o apagar la página                   | No          | No            | No       | Sí                  | No                     |
| Ver la página, consultar fechas y escribir por WhatsApp | Sí          | Sí            | Sí       | Sí                  | Sí                     |
| Ver cuándo se publicó y cuántas fotos y salones tiene   | No          | No            | No       | Sí                  | No                     |

La carga usa un actor de sistema (`cli:landing`) con una sola acción propia, `system.landing`, que ningún rol de la aplicación tiene. La consola del operador no la lanza (D-29 no la cubre). Detalle: [permisos](../qa/permisos.md).

## Estados y cambios de estado

La página no tiene estados propios más que «publicada» o «apagada». Lo que cambia es la respuesta de la consulta, que describe una fecha de un salón:

| Respuesta de la consulta | Qué dice la página                                 | Cuándo ocurre                                                                                                                |
| ------------------------ | -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Disponible               | «Disponible»                                       | Nada ocupa ese día en ese salón                                                                                              |
| Ocupada                  | «Ocupada», y fechas libres sugeridas               | Hay un evento apartado, confirmado o realizado ese día, o un bloqueo del salón                                               |
| Hay eventos ese día      | «Hay eventos ese día · Pregunta por otro horario.» | Solo en salones que se reservan por horas, cuando algo ocupa una parte del día pero no todo. En los otros salones no aparece |

Los eventos cotizados, borradores, vencidos o cancelados no ocupan la fecha, igual que en el [calendario](calendario-y-disponibilidad.md).

## Reglas

- **PUB-RN-01** Cuándo aparece. Con contenido publicado, `/` muestra la página sin pedir sesión. Sin contenido publicado, `/` lleva a la pantalla de entrada como antes, y la consulta y las fotos responden «No encontrado». Apagar la página no borra el contenido ni las fotos: se vuelve a publicar con una carga. Fuente: D-31, CA-29, diseño §1.1.
- **PUB-RN-02** Qué muestra, en este orden. Cabecera, portada con carrusel de fotos, consulta de fecha, espacios, paquetes, amenidades, reservas y pagos, galería, ubicación, cierre y pie. Una sección sin contenido no se pinta (salvo cabecera, portada, consulta y pie). En el celular hay un botón flotante de WhatsApp que se aparta mientras la consulta o el pie están a la vista. Fuente: diseño §2.1.
- **PUB-RN-03** Qué revela la consulta y qué no. Solo dice si la fecha que el visitante pidió, en el salón que eligió, está disponible, ocupada o con eventos en parte del día, y hasta unas pocas fechas libres cercanas. Nunca da la lista de fechas ocupadas, el motivo, el cliente, el evento, su estado, importes, usuarios ni conteos. Un visitante que consulta muchas fechas puede reconstruir el calendario poco a poco; por eso hay un límite (PUB-RN-06) y por eso solo se aceptan los días de hoy a 18 meses. Fuente: D-31, diseño §1.3, §3.
- **PUB-RN-04** Qué cuenta como ocupado. En un salón de día completo o por turnos, un evento apartado, confirmado o realizado con esa fecha, o un bloqueo del salón que toque ese día. La limpieza o el montaje de un evento del día anterior no ocupan el día siguiente. En un salón por horas se usa el horario completo de cada evento y bloqueo, con su montaje y limpieza: si cubren todo el día, está ocupado; si cubren una parte, «hay eventos ese día». Un apartado vencido que ya tiene abono sigue ocupando (D-14). Fuente: diseño §3.1, I-02.
- **PUB-RN-05** Fechas sugeridas. Si la fecha pedida no está disponible, se sugieren hasta cinco fechas libres (el salón puede pedir entre una y diez) dentro de cuatro semanas antes y después (entre una y ocho), nunca anteriores a hoy y solo en los días de la semana que el salón eligió (por omisión viernes, sábado y domingo). Van de la más cercana a la más lejana; a igual distancia, primero la anterior. Si no hay ninguna, la página dice «No encontramos fechas libres cercanas; escríbenos y lo vemos juntos». Si la fecha está disponible, no se sugiere nada. Fuente: diseño §3.2.
- **PUB-RN-06** Límites. La fecha debe estar entre hoy y 18 meses adelante, y la página no deja elegir otra; si llegara una fecha fuera de rango, la respuesta pide elegir entre hoy y la fecha límite. Cada dirección de red puede hacer hasta 20 consultas por minuto y 200 por día; pasado el límite, la página pide intentar en un momento. Los límites viven en memoria del servidor y no se registran. Fuente: diseño §3.3.
- **PUB-RN-07** Consultar no aparta. La página lo dice en letra pequeña: «La disponibilidad se confirma con el salón; consultar no aparta la fecha». Apartar solo ocurre cuando el salón responde el WhatsApp y captura el apartado en la aplicación. Fuente: diseño §3.4.
- **PUB-RN-08** Contacto solo por WhatsApp. «Cotizar por WhatsApp» (portada, cierre y botón flotante) abre el mensaje general. «Apartar por WhatsApp» (en una fecha disponible o en cada sugerencia) lleva la fecha en largo y el salón. «Cotizar este paquete» lleva el paquete, y el salón si solo hay uno. La app no guarda nada del visitante: ni su nombre, ni su número, ni lo que consultó. Quien arma el contenido debe saber que el mensaje se escribe con una plantilla: para que «Apartar por WhatsApp» lleve la fecha, la plantilla tiene que incluir `[ para el {fecha}]` (y `{salon}` si se quiere el salón); si la plantilla se omite, se usa el mensaje por defecto, que ya los lleva. Un tramo entre corchetes se quita completo cuando alguno de sus datos no existe en ese botón, y los corchetes nunca llegan al mensaje. Fuente: diseño §3.5.
- **PUB-RN-09** Google Maps. La sección de ubicación incrusta un mapa de Google cuando el visitante llega a esa parte de la página. Al cargarlo, Google puede poner sus propias cookies y recibir la visita; la página no las controla. El botón «Cómo llegar» abre Google Maps. Es la única conexión con un tercero y el salón debe saberlo. Fuente: diseño §5.
- **PUB-RN-10** Sin rastreo. La página no pone cookies propias, no lleva analítica ni guarda el paso de los visitantes. Lo único que mira del navegador es si ya hay una sesión abierta, para cambiar el enlace «Acceso del equipo» por «Ir a mi panel»; no valida esa sesión y la página es la misma para todos. Fuente: diseño §1.1, §5.
- **PUB-RN-11** Qué salones salen. Solo los que el contenido lista y que no están archivados. Si los salones listados se archivan todos, la página deja de mostrarse como si no estuviera publicada. Una página de varios salones muestra una tarjeta por salón, y la consulta pide el salón solo cuando hay más de uno. Fuente: diseño §1.3, §3.4.
- **PUB-RN-12** Fotos. Solo entran fotos JPEG, PNG o WebP de hasta 10 MB; se recodifican a dos tamaños, sin los datos escondidos de la cámara (ubicación incluida). Una foto ilegible, demasiado grande o de otro formato (por ejemplo HEIC de iPhone) rechaza toda la carga y dice cuál es. Al publicar, las fotos que el contenido ya no usa se borran: son archivos de trabajo, no históricos (I-10). Fuente: diseño §2.3.
- **PUB-RN-13** Marca y datos de la empresa. El color, el logo, el nombre, el teléfono, el correo y la dirección salen de la configuración de la empresa; los textos, paquetes y fotos salen del contenido. El texto del contenido se muestra tal cual: no acepta formato ni enlaces. Los precios de los paquetes son «Desde» y los escribe el operador, no salen del catálogo de la aplicación. Fuente: diseño §2.2, §2.4.
- **PUB-RN-14** Aparece en buscadores. La página se puede encontrar en Google; la aplicación (entrada, calendario, clientes, etc.) y la consulta quedan fuera. Fuente: diseño §4.
- **PUB-RN-15** Lo que dice el contenido sobre reservas y pagos lo escribe el operador y puede contradecir la configuración real del salón. Al cargar, el reporte del operador pone al lado de esos textos la regla de anticipo que de verdad tiene cada salón, para que los compare. Fuente: diseño §6.2.

## Límites actuales

- **Sin pantalla de edición.** Cambiar cualquier texto, foto o paquete es una nueva carga del operador. El Propietario todavía no puede editarla.
- **Sin formulario ni reservas en línea.** El visitante solo consulta y escribe por WhatsApp; la app no registra consultas ni prospectos.
- **Solo español y una sola página por instalación.** No hay páginas por salón con dirección propia.
- **Sin recordar al visitante, sin analítica y sin sitemap.**
- **La consulta es aproximada por diseño.** Un salón por horas dice solo «hay eventos ese día» sin dar horarios.
- **Los límites por dirección viven en memoria:** reiniciar el servidor los reinicia.
- **No sale en la consola del operador.** Si algún día saliera, sería una ampliación de D-29 que el usuario tendría que aprobar.

## Dónde se ve

- `/` (sin sesión): la página, y solo si está publicada. Si no, el navegador termina en la pantalla de entrada.
- Pie y cabecera: «Acceso del equipo» o «Ir a mi panel».
- La consulta de la página (`GET /api/disponibilidad`) y las fotos (`/api/publico/fotos/…`): [técnica](../tecnica/pagina-publica.md#rutas).
- El resultado de cargar o simular es el reporte del operador, no una pantalla: [técnica](../tecnica/pagina-publica.md#el-reporte-de-la-carga).

## Referencias

- Spec del producto: D-31, R-18, CA-29, §4.4, §5.1, I-10, §6.4, §7.2.
- [Diseño de la página pública](../superpowers/specs/2026-11-07-landing-design.md) y su [plan de implementación](../superpowers/plans/2026-11-07-landing-implementation.md).
- Cómo está hecho: [Página pública (técnica)](../tecnica/pagina-publica.md). Cómo se opera: [Página pública de un cliente](../tecnica/operacion.md#página-pública-de-un-cliente).
- Casos de QA: [QA-PUB-01](../qa/casos/pagina-publica.md#qa-pub-01--cargar-la-página-de-ejemplo-y-consultar-fechas).
