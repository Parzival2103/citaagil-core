# Cambios de Cita Ágil

Una sección por versión, la más nueva arriba. Regla del número (diseño V9 §1):
PARCHE = arreglos sin migración · MENOR = funciones nuevas o cualquier migración · MAYOR = la actualización pide un paso manual del operador.

## 1.2.0 — 2026-11-19

### Para el cliente

- Salón de **Día completo**: la reserva ocupa el día exacto (00:00 a 00:00) y ya no suma montaje ni limpieza; dos eventos en días seguidos no chocan. **Por horario** sigue sumándolos. Solo aplica a reservas nuevas o reprogramadas: lo que ya estaba guardado conserva su tramo hasta que se reprograme.
- Configuración → Salones: una nota avisa que «Montaje (min antes)» y «Limpieza (min después)» solo cuentan en «Por horario». Los minutos guardados no se borran.
- Asistente: el paso del salón ya no pide «Montaje y limpieza» en día completo; el salón nuevo queda con 0.
- Una reserva nueva ya no se registra sobre una fecha tomada: desde el calendario o desde la ficha del cliente, si el salón ya tiene en esa fecha una reserva (Borrador, Cotizado, Apartado, Confirmado o Realizado) o un bloqueo, avisa «<Salón> ya está ocupado el <fecha>. Elige otra fecha.» y conserva lo escrito. También aplica en salones «Por horario» y «Por turnos». Antes se podían anotar varios interesados en la misma fecha. Cambiar la «Fecha de interés» de un borrador o una cotización en «Datos» sigue la misma regla.
- Ficha del cliente: «Editar» ya no reemplaza los datos ni mueve la barra de abajo en el celular. El formulario se abre en una ventana: sube desde abajo en el celular y sale al centro en la computadora. Al guardar, la ventana se cierra y avisa «Cliente actualizado.»; si el teléfono ya es de otro cliente, sigue abierta para que decidas.
- Reportes: «Exportar CSV» y «Exportar movimientos» ya no dejan la app instalada en el iPhone atrapada en la vista de descarga. Ahora abren la hoja de compartir con el archivo (para guardarlo en Archivos) y Reportes sigue en pantalla; si algo falla, el motivo aparece junto al botón.

### Para el operador

- Este cambio no trae migración ni variables nuevas. El worker completa los eventos de día completo a la medianoche local, sin limpieza.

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
