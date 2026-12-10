# Cambios de Cita Ágil

Una sección por versión, la más nueva arriba. Regla del número (diseño V9 §1):
PARCHE = arreglos sin migración · MENOR = funciones nuevas o cualquier migración · MAYOR = la actualización pide un paso manual del operador.

## 1.3.0 — 2026-12-09

### Para el cliente

**Eventos**

- En un evento Realizado, la pestaña Datos tiene «Comentarios posteriores» para anotar cómo salió. Los escriben el Propietario y el Administrador; el vendedor del evento los lee. Cada uno queda con autor y fecha, y no se edita ni se borra.

**Garantía de daños** (Plus y Max)

- Recíbela sola o junto con un abono, sin que cuente como cobrado. En Pagos ves si está en revisión, en custodia, devuelta o retenida.
- El Propietario y el Administrador la devuelven completa o retienen una parte con motivo. Inicio avisa las que falta devolver.
- Entra y sale de caja; lo retenido aparece en el resultado del mes y en Reportes. Un apartado con garantía no vence solo.

**Documentos**

- En un evento con paquete, las líneas de «Importe libre» ahora salen en los extras del contrato (y del estado de cuenta, si su plantilla los muestra), no en el total del paquete. Sin paquete no cambia nada. Los documentos ya emitidos se quedan como estaban: para corregir uno, emite una versión nueva.

**Página pública**

- «Arma tu cotización»: quien visita la página pública de tu salón elige un paquete y, si quiere, servicios con cantidad, y ve un subtotal estimado al instante. «Cotizar por WhatsApp» abre el chat con la selección y el subtotal ya escritos. No se guarda nada del visitante ni de lo que cotiza. El bloque va debajo de las tarjetas de paquetes y solo aparece si marcaste algo como público.
- «Cotizar evento aquí»: en el resultado de «Consulta tu fecha», debajo de «Apartar por WhatsApp» (y junto a cada fecha sugerida si la fecha está ocupada), un botón lleva esa fecha a «Arma tu cotización». Ahí aparece como «Fecha:» con «Quitar», y el mensaje de «Cotizar por WhatsApp» arranca «… para el <fecha>» (con el salón si tienes más de uno). La fecha solo vive en la pantalla del visitante; recargar la borra.
- Tú decides qué se muestra: en Configuración → Catálogo, cada paquete y servicio tiene el interruptor «Mostrar en la página pública», apagado de fábrica. Al actualizar, nada se publica solo. Archivar un ítem lo saca de la página.
- Si el contenido trae `"vitrina": true`, «Arma tu cotización» usa los paquetes y servicios escritos en ese archivo y no el catálogo (hasta 24 de cada uno). Sin esa marca, ese bloque se ignora y sigue igual.
- El subtotal es estimado: sin impuestos, descuentos ni anticipo; el salón confirma el precio y la fecha. Las tarjetas de paquetes con «Desde» no cambian.
- Portada más limpia en el celular: queda la etiqueta, el título y «Cotizar por WhatsApp»; la línea de color, el subtítulo y «Consultar fecha» ya no se ven en pantallas angostas (siguen en la página para Google). Las flechas y el contador del carrusel se cambian por indicadores compactos abajo, un punto por foto y la actual como una línea corta, que también se pulsan para ir a esa foto. En tableta y escritorio todo sigue igual.
- «Consulta tu fecha»: con más de un salón, el resultado dice cuál; si la consulta falla o no hay fechas libres cerca, ofrece «Escríbenos por WhatsApp»; y cada tarjeta de salón (solo con más de un salón) tiene «Ver disponibilidad», que elige ese salón, sube a la consulta y deja el cursor en la fecha.

**Comisiones**

- En un evento cancelado, «Ajustar comisión» ya no deja sumar: esa comisión nunca se podría pagar. Restar sigue permitido.

**Cobros**

- Cobros → Movimientos e Inicio ahora muestran lo que generaron los eventos del mes: lo cobrado de esos eventos, sus gastos y la comisión generada, con el resultado del mes (en el plan Max; en Plus, solo lo cobrado). Un anticipo de un evento de otro mes ya no infla el mes: se ve aparte, en «Dinero de otros meses (liquidez)». La caja real sigue en Cobros → Por día.
- Movimientos muestra los 5 movimientos más recientes del mes, del más nuevo al más viejo, y «Ver todos» abre el resto agrupado por día. Cada abono y gasto dice la fecha de su evento.
- En Reportes, «Flujo del periodo» se llama «Flujo de caja», y «Resultado operativo» incluye el «Resultado del mes».
- En Cobros → Por día, el encabezado de cada día sale solo con la primera letra en mayúscula («Jueves 26 de noviembre de 2026»).

**Inicio**

- Las tarjetas de cifras ya no se cortan con importes grandes (de 100 mil en adelante) en el celular: la cifra va en su propia fila y las tarjetas de una misma fila miden lo mismo.

**Evento**

- El aviso «Ocupa el salón:» ya no sale en un salón de día completo. En un salón por horario dice el horario del evento, por ejemplo «sábado 28 de noviembre de 4 pm a 11 pm», o «… de 8 pm a 2 am del siguiente día» si pasa de la medianoche; ya no suma el montaje ni la limpieza.
- Cuando el plazo del apartado ya se cumplió, la cabecera deja de decir «Apartado vence:» con una fecha pasada y queda solo el aviso de vencido.

**Reservas**

- «Nueva reserva» tiene dos botones, en el calendario y en la ficha del cliente: «Guardar y continuar» abre directo el evento, y «Guardar borrador» abre una ventana al centro con «Guardado como borrador», «La fecha no está apartada.» y el botón «Completar». La cruz de la ventana (también Esc o tocar fuera) la cierra y vuelve al calendario con ese día como «Pendiente». Ya no sale el aviso que se iba solo ni la hoja aparte con «Completar».

### Para el operador

- La plantilla de ejemplo del contrato ahora resta el descuento en el renglón «Total», para que la suma cuadre. Las plantillas ya publicadas no cambian: edita la de cada instalación y publícala.
- **Hay 4 migraciones, por eso es una versión MENOR:** `catalogo_publico` agrega `is_public` (falso por omisión) a `packages` y `services`, `event_comments` crea la tabla de comentarios de eventos realizados, y `damage_guarantees` y `cash_movements_guarantees` agregan las tablas de la garantía de daños y sus movimientos de caja. Corren solas al actualizar y son aditivas. Sin variables nuevas. Cambiaron scripts del servidor: hay que correr `subir-ops.sh`.
- Plan Starter: no tiene catálogo, así que la página no muestra la cotización, salvo que el contenido traiga `"vitrina": true`.
- **Consola:** tarjeta «Vitrinas de prueba» para publicar varias páginas públicas en subdominios, sin base de datos ni acceso del equipo. Cada una tiene su tarjeta para volver a publicar el JSON o dar de baja solo ese subdominio. La plantilla que se descarga ya trae `"vitrina": true` y los campos de ejemplo. Hay que subir los scripts con `subir-ops.sh` y publicar una imagen que incluya este cambio: la imagen anterior ignora `vitrina` y `cotizacion`, así que volver a subir el JSON no muestra el cotizador.

## 1.2.0 — 2026-11-21

### Para el cliente

**WhatsApp y avisos**

- WhatsApp por instalación: cada salón manda sus avisos desde su propio número. Hay dos proveedores, Lebytek y Green API; el operador da de alta la instancia en la consola. El Propietario ve en Configuración → WhatsApp si el número está conectado y, si no, escanea el QR con su teléfono. Con el número conectado, la pantalla muestra «WhatsApp conectado» y accesos a «Editar plantillas» y «Ver mensajes enviados». La pantalla no muestra qué proveedor se usa.
- Avisos al grupo de WhatsApp: cuando alguien registra algo, llega un aviso corto a un grupo que el operador configura. Son cuatro: **evento registrado** (al crearse el borrador), **abono registrado** (si ese abono deja el evento en Confirmado, el mismo aviso lo dice), **gasto registrado** y **cambio de detalles de un evento** (fecha, salón, paquete y precio, asistentes y cancelación, con el antes y el después). El texto es fijo y no se apaga por tipo; las notas internas, el tipo y el contacto no avisan. Aplica solo si el plan incluye avisos de WhatsApp. Los avisos de citas no cambian. Mensajes → «Avisos del grupo» muestra lo enviado, solo para leer.
- Al anular un abono sale el aviso «Abono anulado».
- Los avisos de cita al personal se leen en líneas con iconos: la fecha sin año, la hora en 12 h (am/pm) y el teléfono con formato. Los textos que ya habías editado se conservan; solo cambian los que seguían siendo los de fábrica.
- Con Green API, antes de enviar se comprueba si el número existe con `52` o con `521`, para que el aviso llegue de verdad.

**Documentos**

- Contrato, recibo y estado de cuenta pueden llevar el texto propio de tu salón: cláusulas, WiFi, depósito de garantía, contenido de cada paquete, tabulador de daños, historial de abonos, firmas y pie de página en cada hoja. Lo prepara y lo publica el operador desde la consola; lo ya emitido no cambia, solo lo que se emita después.
- En los recibos sustituidos, los botones son los mismos que en el vigente. «Nueva versión» pide el motivo en una ventana flotante, con aviso al guardar; en el contrato vigente, Compartir, Descargar y Nueva versión quedan alineados con el texto.

**Reservas, calendario y clientes**

- Una reserva nueva ya no se registra sobre una fecha tomada. Desde el calendario, la ficha del cliente o la captura rápida, si el salón ya tiene en esa fecha una reserva (Borrador, Cotizado, Apartado, Confirmado o Realizado) o un bloqueo, avisa «<Salón> ya está ocupado el <fecha>. Elige otra fecha.» y conserva lo escrito. También aplica en salones «Por horario» y «Por turnos». Antes se podían anotar varios interesados en la misma fecha. Cambiar la «Fecha de interés» de un borrador o una cotización en «Datos» sigue la misma regla.
- Salón de **Día completo**: la reserva ocupa el día exacto (00:00 a 00:00) y ya no suma montaje ni limpieza; dos eventos en días seguidos no chocan. **Por horario** sigue sumándolos. Solo aplica a reservas nuevas o reprogramadas: lo que ya estaba guardado conserva su tramo hasta que se reprograme. Configuración → Salones lo explica con una nota y no borra los minutos guardados; el asistente ya no pide «Montaje y limpieza» en día completo.
- Etapas del cliente: ya no existe «Seguimiento». Registrar un abono deja al cliente en **Ganado**; cancelar un evento lo deja en **Perdido**, salvo que tenga otro evento vivo con un abono. Al actualizar se recalcula la etapa de todos los clientes a partir de sus eventos y abonos. Colores: Contactado amarillo, Cotizado el color principal, Ganado verde, Perdido rojo.
- Ficha del cliente: «Editar» ya no reemplaza los datos ni mueve la barra de abajo en el celular. El formulario se abre en una ventana: sube desde abajo en el celular y la tableta, y sale al centro en la computadora. Al guardar, la ventana se cierra y avisa «Cliente actualizado.»; si el teléfono ya es de otro cliente, sigue abierta para que decidas.

**Pantallas**

- Evento: las pestañas Datos, Precio, Documentos, Pagos, Historial y Acciones tienen jerarquía visual nueva, y la pestaña activa se resalta. El Historial muestra lo más reciente primero.
- Comisiones: el detalle del vendedor ya no se desborda en el celular y se ordena por evento; el asiento de devengo se llama «Comisión generada».
- Inicio: el encabezado se reacomoda según el ancho. En la computadora la fecha ocupa dos de las cuatro columnas de los KPI y los botones quedan a su altura.
- Calendario: un día con una sola reserva abre esa reserva; la Agenda vacía dice «Sin eventos en los próximos 60 días».
- Reportes: «Exportar CSV» y «Exportar movimientos» ya no dejan la app instalada en el iPhone atrapada en la vista de descarga. Abren la hoja de compartir con el archivo (para guardarlo en Archivos) y Reportes sigue en pantalla; si algo falla, el motivo aparece junto al botón.

### Para el operador

- **Hay migraciones (4), por eso es una versión MENOR.** Todas corren solas al actualizar: `etapas_cliente` (recalcula la etapa de todos los clientes y quita «Seguimiento»), `plantillas_data` (columna `data` de las plantillas), `avisos_formato` (cambia solo los textos de fábrica de los avisos de cita) y `system_notifications` (tabla de los avisos al grupo).
- **Variables nuevas, todas opcionales:** `WHATSAPP_PROVIDER` acepta `greenapi`; con ese proveedor hacen falta `GREENAPI_API_URL`, `GREENAPI_ID_INSTANCE` y `GREENAPI_API_TOKEN`. `WHATSAPP_GROUP_ID` (el id del grupo, termina en `@g.us`) activa los avisos al grupo. Sin ellas todo sigue como hoy; en `rehearsal` el proveedor sigue forzado a `fake`.
- **Consola:** nueva sección WhatsApp por instalación (proveedor, instancia y token), acción «Grupo de avisos» con «Enviar prueba», y sección «Documentos y plantillas» (descarga la plantilla actual, sube texto y `datos.json`, PDF de prueba y publicar). Hay que subir los scripts con `subir-ops.sh`: `whatsapp-remote.sh`, `grupo-prueba-remote.sh`, `plantillas-remote.sh` y la consola. Ver `docs/tecnica/operacion.md`.
- Green API no tiene clave de idempotencia: un envío de resultado desconocido no se reintenta solo, queda «Incierto» en Mensajes para conciliar a mano. Lebytek sigue como hoy. Los grupos solo funcionan con Green API.
- Un salón de día completo ya no suma montaje ni limpieza al guardarse; el worker completa esos eventos a la medianoche local.
- CI: corre solo en pull request y salta lo que no aplica según los archivos cambiados (un PR chico ya no corre toda la serie); la imagen de `main` ya no espera a la CI. `ops-smoke` solo en ubuntu-24.04. La comparación de versiones `main-<sha>` usa la fecha de la imagen.
- Dependencias: Next y `eslint-config-next` 16.4.6.

## 1.1.3 — 2026-11-15

### Para el cliente

- Calendario: **Apartado** en rojo y **Pendiente** en amarillo, más vivos y fáciles de distinguir. Las citas aparecen en el mes como Pendiente. Tocar un día con un solo evento o una sola cita abre ese registro directo; con varios, sigue la lista para elegir.
- Evento: la pestaña activa (Datos, Pagos, Acciones…) se resalta. Anular un abono o una devolución sale en una ventana al centro. «Devolver de este abono» sale desde abajo en el celular y como ventana flotante sobre el botón en la computadora.
- Precio del evento: el motivo ya no es un campo fijo. Solo se pide al quitar una línea, o al bajar el precio en Starter, en una ventana pequeña.
- Inicio: tarjetas con colores más vivos. Con un solo salón, el título es el nombre del salón, con menos margen arriba.
- Barra de arriba en el celular: muestra el nombre de quien entró, con la empresa debajo. El menú de cuenta trae «Vista pública», que abre la página pública en otra pestaña cuando hay una publicada.

### Para el operador

- La consola y el healthcheck corren el CLI dentro del `web` de uno en uno por instalación y con `node` directo, sin pnpm. Tres CLI a la vez pasaban el tope de 768 MB y el kernel reiniciaba el `web` (502). Hay que subir los scripts con `subir-ops.sh`.
- CI: `ops-smoke` solo corre cuando cambia algo de operación (o con la etiqueta `ops`), y `ci-upgrade` compila la imagen una sola vez.
- Sin migración ni variables nuevas.

## 1.1.2 — 2026-11-14

### Para el cliente

- Calendario: los puntos y la leyenda pasan de cinco tipos a tres: **Apartado** en rojo (eventos confirmados y realizados), **Pendiente** en amarillo (borradores, cotizaciones y apartados sin confirmar) y **Bloqueo** en negro.
- Cancelar, reprogramar y marcar realizado un evento muestran un aviso al centro por unos segundos: «Evento cancelado», «Evento reprogramado» y «Evento marcado como realizado».
- En el celular, la barra de navegación de abajo deja 20px de holgura con el borde cuando el teléfono no reserva ese espacio.

### Para el operador

- Sin cambios: no hay migración, ni variables nuevas, ni scripts que subir.

## 1.1.1 — 2026-11-13

### Para el cliente

- Los avisos y las preguntas de confirmación («¿Archivar…?», «¿Quitar…?») ahora salen en una ventana al centro de la pantalla, con el fondo atenuado; el aviso se desvanece solo y la pregunta espera tu respuesta.
- Calendario: en el celular, «Nueva reserva» baja a otra fila en lugar de recortarse, y el botón «Hoy» solo aparece cuando estás viendo otro mes.

### Para el operador

- La consola simula y publica la página pública desde la ficha: carpeta `/root/landing-work/<cliente>/`, plantilla descargable, subida de `contenido.json` y fotos, **Simular** y **Publicar** (dry-run en revisión; código 3 permite Ejecutar). Apagar sigue por `landing.sh` / CLI. Hay que subir los scripts con `subir-ops.sh` (`landing-work-remote.sh` y consola). Ver `docs/tecnica/operacion.md` → «Página pública de un cliente».
- La consola tiene estilos propios, con los colores de la app, en lugar de HTML plano; sigue sin JavaScript. Su política de contenido ahora permite estilos en la página (`style-src 'unsafe-inline'`).
- La ficha de un cliente nuevo nace con el plan elegido en el alta, su precio fijo (starter 700, plus 1400, max 2100), la prueba hasta hoy + 31 días y el día de cobro de esa fecha (tope 28). El cobro vencido (`pagadoHasta`) ya no se muestra ni genera avisos.

## 1.1.0 — 2026-11-12

### Para el cliente

- Una instalación puede mostrar una página pública en su dirección principal, con la marca del salón: fotos, espacios, paquetes con precio «desde», amenidades, ubicación y botones de WhatsApp, y una consulta de «¿está libre esta fecha?» que sugiere fechas cercanas sin revelar qué hay en las ocupadas. La carga el operador; mientras no haya contenido publicado, la dirección principal sigue llevando a la entrada.
- Los clientes traídos de un sistema anterior pueden no tener teléfono: se muestran como «Sin teléfono» en la lista, la ficha, las citas y los duplicados.

### Para el operador

- La consola reintenta un trabajo fallido con los mismos datos («Reintentar con los mismos datos»), vuelve al formulario lleno si la simulación del alta no pasa («Corregir los datos») y genera otro enlace del Propietario si el primero ya se vio («Generar otro enlace»).
- La consola da de baja una instalación («Dar de baja», salvo staging): simulación, confirmación escribiendo el nombre del cliente, respaldo final, y borra sitio, contenedores, carpeta y vigía. Nuevo `baja-remote.sh` (hay que subirlo con `subir-ops.sh`). No borra los respaldos del hosting. La ficha queda marcada con la fecha de baja y deja de dar avisos de prueba y cobro.
- Importador del sistema anterior (D-30): `scripts/import/importar.sh` sube los CSV canónicos, corre la simulación (`--dry-run`) o la carga (`--apply`, con respaldo previo) en el VPS y deja un reporte sin datos personales; solo en una instalación sin datos capturados a mano. Receta `villanov` para convertir su volcado SQL a CSV. Ver `docs/tecnica/operacion.md` → «Importar datos de un sistema anterior».
- Los avisos de WhatsApp ya no mandan OK al recuperarse: llegan las fallas, con la instalación y su dominio (`[Cita Ágil · prueba · vns.citaagil.com] FALLA: …`), y un solo resumen diario. Las altas nuevas no avisan de respaldos en sus primeras 26 h. Hay que subir `vigia.php` al hosting (además de `subir-ops.sh`).
- Página pública (D-31): `scripts/ops/landing.sh <instalación> <carpeta> (--dry-run|--apply|--unpublish) --operator <nombre>` sube la carpeta con `contenido.json` y las fotos, simula o publica en el VPS y la borra al terminar; `pnpm cli landing status` dice si está publicada. Para que «Apartar por WhatsApp» lleve la fecha, el `mensajeWhatsapp` debe incluir `[ para el {fecha}]`. Hay que subir los scripts (`subir-ops.sh`). Ver `docs/tecnica/operacion.md` → «Página pública de un cliente».

### Migraciones

- `20261111161655_import_records`: tabla `import_records` (sin paso manual).
- `20261112041056_landing`: tabla `landing` (sin paso manual).

## 1.0.0 — 2026-11-08

### Para el operador

- Primera versión publicada en `ghcr.io`. Instalar con `scripts/ops/install.sh`.
- Staging entra en el ensayo mensual de restauración y sus avisos dicen `staging`. Tras actualizar los scripts con `subir-ops.sh`, borra en el VPS los estados viejos: `rm /var/lib/citaagil/estado/staging-citaagil.*`.
- `pnpm cli stats --json`: conteos para la consola del operador.
- **Topes por contenedor en el compose:** memoria, CPU y procesos en `db`, `web` y `worker`, y `restart: unless-stopped` también en la base. `upgrade-remote.sh` no copia el compose: a staging se le copia a mano, en una ventana (ver `docs/tecnica/operacion.md`, Compose).
- **Respaldos solo para root:** los scripts del servidor corren con `umask 077`, e `install.sh` deja la carpeta de la instalación y `backups/` en 700. Lo que ya existía en staging se corrige a mano (`chmod -R go-rwx`).
- **Tope de cuerpo en el vhost:** el alta pone 2 MB en el sitio y 26 MB solo en `/api/payment-proofs`, y comprueba que 3 MB en `/api/auth` reciben 413. A un sitio que ya existía se le aplica con `asegurar_limites <dominio>`.
- El alta espera unos segundos (`NGINX_ESPERA`, 5 por defecto) después de crear el sitio, emitir el certificado o cambiar el vhost, antes de comprobarlos: nginx tarda en tomar la configuración nueva y una comprobación inmediata fallaba sin motivo. `subir-ops.sh` ya no sube archivos `._*` de macOS.
- `install.sh` espera a que la base esté sana antes de migrar. En un volumen nuevo, la migración podía llegar antes que Postgres y fallar con `P1001`; el alta lo reportaba como «falló a medias».

### Cambios

- Todo lo entregado hasta V9 (ver `docs/status.md`).
- Cabeceras de seguridad: HSTS, una CSP base y `Permissions-Policy`; sin `X-Powered-By`.
- Inicio de sesión: el límite por IP usa la IP real que pone nginx, y un correo se bloquea 15 minutos tras 10 intentos fallidos. La pantalla dice cuándo volver a intentar.
- Comprobantes: imágenes de hasta 50 megapíxeles, como mucho dos compactándose a la vez y 20 subidas cada 10 minutos por persona.
- `docker stop` llega a Node: la imagen arranca con `tini` y `scripts/docker/entrypoint.sh` ejecuta `pnpm start` y `pnpm worker` sin la envoltura de pnpm, que no reenviaba SIGTERM. El worker se apaga ordenado (§10 P-20) y el paso «worker en pausa» de la ventana tarda segundos, no 60. El arreglo vive en la imagen: no cambia `docker-compose.yml` ni pide paso manual. La primera actualización hacia esta versión todavía espera los 60 s, porque el worker que se detiene es el de la imagen anterior.

### Migraciones

- `20261103193000_restore_cancel_reason`: amplía el CHECK de `cancel_reason` con `RESTORED` para que `post-restore` pueda cancelar así.
