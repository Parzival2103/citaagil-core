# Casos de QA: página pública

> Estado: En construcción (página pública; cotización rápida, 1.3.0) · Revisado: 2026-11-24 contra `aa1c5c6` · Fuente: spec D-31, R-18, CA-29, PUB-RN-02, PUB-RN-16 a PUB-RN-19; catálogo de [página pública](../../funciones/pagina-publica.md); [página pública (técnica)](../../tecnica/pagina-publica.md) y [operación](../../tecnica/operacion.md#página-pública-de-un-cliente); [permisos](../permisos.md)

No ejecutar hasta que la página pública esté en `main`: la entrega está En construcción y lo escrito puede cambiar. El caso recorre lo que hace el operador desde la terminal y lo que ve un visitante sin sesión. Los datos son **ficticios** (las fotos son imágenes lisas generadas por el código y los textos son los del ejemplo de `tests/fixtures/landing/contenido.json`); no cargues contenido real de ningún cliente. Prepara el entorno con [Preparación](../preparacion.md): hacen falta «Salón Jardín Demo» (día completo) y «Salón Terraza Demo» (por horario). Esta es una prueba **local**, sin `scripts/ops/landing.sh` (que solo corre contra un servidor): se usa el mismo comando de la terminal que ese script ejecuta en el servidor.

### QA-PUB-01 — Cargar la página de ejemplo y consultar fechas

| Campo        | Valor                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Cubre        | [PUB-RN-01](../../funciones/pagina-publica.md#reglas) · [PUB-RN-03](../../funciones/pagina-publica.md#reglas) · [PUB-RN-04](../../funciones/pagina-publica.md#reglas) · [PUB-RN-05](../../funciones/pagina-publica.md#reglas) · [PUB-RN-06](../../funciones/pagina-publica.md#reglas) · [PUB-RN-08](../../funciones/pagina-publica.md#reglas) · [PUB-RN-09](../../funciones/pagina-publica.md#reglas) · [PUB-RN-10](../../funciones/pagina-publica.md#reglas) · [PUB-RN-11](../../funciones/pagina-publica.md#reglas) · CA-29 |
| Rol          | Operador (terminal) para los pasos 2, 3 y 11; Propietario para el paso 5; Visitante (sin sesión) para el resto                                                                                                                                                                                                                                                                                                                                                                                                                |
| Dispositivo  | Ambos (móvil 390×844 y escritorio ≥1280)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Automatizado | parcial: `tests/e2e/landing.spec.ts` (390 y 1280: día ocupado, día libre, enlaces de WhatsApp, mapa y `/` sin contenido), `tests/unit/landing-cotizar-aqui.test.ts`, `tests/unit/landing-ver-disponibilidad.test.ts`, `tests/db/public-availability.test.ts`, `tests/db/landing-load.test.ts`; la revisión visual y el caso «hay eventos ese día» no están automatizados                                                                                                                                                      |

**Precondición:** una instalación local con los datos de Preparación y la app corriendo (`pnpm dev`, puerto 3000). La página está **apagada** (nunca se cargó, o se apagó con `landing unpublish`). Elige tres sábados futuros, a entre 2 y 5 semanas de hoy: `<S1>` (lo ocuparás en el Jardín), `<S2>` (parcial en la Terraza) y `<S3>` (libre en ambos). Anota también el día siguiente a `<S1>`, `<D1>`. La empresa necesita teléfono, o el contenido debe traer `whatsapp` (el paso 1 lo agrega). Necesitas Node y las dependencias del repositorio (`pnpm install`).

**Pasos:**

1. Genera la carpeta de ejemplo, con tres fotos lisas y un WhatsApp ficticio, y sin `mensajeWhatsapp` (así se usa el mensaje por defecto):

   ```bash
   node --import tsx -e "import('./tests/e2e/landing-setup.ts').then(async m => console.log(await m.prepararCarpetaLanding()))"
   ```

   Imprime la ruta; llámala `<carpeta>`. Abre `<carpeta>/contenido.json` y cambia el arreglo `salones` por estos dos, sin tocar nada más:

   ```json
   "salones": [
     { "nombre": "Salón Jardín Demo", "descripcion": "Jardín amplio con pista y terraza." },
     { "nombre": "Salón Terraza Demo", "descripcion": "Terraza techada para eventos por horario." }
   ]
   ```

2. Sin haber cargado nada, abre `http://localhost:3000/` en una ventana privada, sin sesión. Después abre `http://localhost:3000/api/disponibilidad?fecha=<S3>`.
3. Simula (no escribe) y carga:

   ```bash
   pnpm cli landing load --dir <carpeta> --dry-run --operator qa
   echo $?
   pnpm cli landing load --dir <carpeta> --apply --operator qa
   pnpm cli landing status
   ```

4. Como Propietario, en «Calendario» prepara los días: en `<S1>`, toca el día, «Bloquear esta fecha», elige «Salón Jardín Demo», «Motivo» `Fumigación` y «Bloquear fecha». En `<S2>`, bloquea en «Salón Terraza Demo» de `18:00` a `22:00` con «Motivo» `Pintura`. Cierra sesión (o sigue en una ventana privada para lo demás).
5. En la ventana privada abre `http://localhost:3000/` a 1280 px de ancho. Recorre la página de arriba abajo: cabecera, portada, consulta, espacios, paquetes, amenidades, reservas, galería, ubicación, cierre y pie. Toca una foto de la galería, usa las flechas y cierra con Esc. Toca «Ver disponibilidad» en la tarjeta de «Salón Terraza Demo» y sigue con el paso 6.
6. En la consulta, elige «Salón Jardín Demo» y `<S1>`; toca «Consultar». Después elige `<S3>` y vuelve a consultar. Después elige `<D1>`.
7. Elige «Salón Terraza Demo» y `<S2>`; toca «Consultar». Después `<S3>`.
8. En cada respuesta con «Apartar por WhatsApp», mira el enlace sin abrirlo (mantén el puntero encima o copia la dirección) y mira también «Cotizar por WhatsApp» y «Cotizar este paquete».
9. Repite los pasos 5 a 7 en un teléfono de 390×844 (o con la ventana a ese ancho). Revisa también el botón flotante de WhatsApp y que el formulario de consulta no se desborde.
10. Intenta una fecha de ayer (escribiéndola, si tu navegador lo permite) y una a más de 18 meses; abre en el navegador la misma dirección de consulta que ves en la pestaña «Red» de sus herramientas de desarrollo (cuando consultas en el paso 6), con `fecha=2020-01-01`. Para el límite, espera un minuto sin consultar, copia esa dirección como `<consulta>` y repítela 21 veces seguidas en menos de un minuto: `for i in $(seq 21); do curl -s -o /dev/null -w "%{http_code} " "<consulta>"; done`
11. Apaga la página y comprueba:

    ```bash
    pnpm cli landing unpublish --operator qa
    pnpm cli landing status
    ```

    Abre `http://localhost:3000/` sin sesión, `http://localhost:3000/api/disponibilidad?fecha=<S3>` y una foto de la página (la dirección que el navegador usaba en el paso 5).

**Resultado esperado:**

- Paso 2: con la página apagada, `/` te deja en la pantalla de entrada (`/login`); la consulta responde «No encontrado» con estado 404.
- Paso 3: el `--dry-run` imprime el reporte con dos salones (capacidades 150 y 80, y su regla de anticipo, por ejemplo `20 %`), 3 fotos, 2 paquetes, 3 amenidades y tus dos renglones de reservas; termina con código `0` (`echo $?`) y todavía no cambia nada: `landing status` dice `"publicado":false` si es la primera carga. El `--apply` imprime el mismo reporte; `landing status` ahora dice `"publicado":true`, `"fotos":3`, `"salones":2`.
- Paso 5: se ve la página con el nombre y el logo de la empresa y su color de marca (no el azul de Cita Ágil, si la empresa tiene otro color). Cabecera con enlaces y «Acceso del equipo»; portada con el título, la etiqueta, «Cotizar por WhatsApp» y «Consultar fecha»; el carrusel tiene «Foto anterior», «Foto siguiente» y contador; dos tarjetas de salón («Hasta 150 personas» y «Hasta 80 personas»); dos paquetes con «Desde $15,000.00» y «Desde $28,000.50»; la galería abre la foto en grande, las flechas la cambian y Esc la cierra. Cada tarjeta de salón trae «Ver disponibilidad» (en una página de un solo salón no). Al tocarlo en «Salón Terraza Demo», la página sube a «Consulta tu fecha», el selector queda en «Salón Terraza Demo», el foco está en el campo de fecha y no aparece ninguna respuesta; a 390 px el botón se toca sin esfuerzo (al menos 44 px). El mapa carga al llegar a la sección Ubicación. Nada pide datos personales y no aparece ninguna ventana de cookies de la página.
- Paso 6: `<S1>` en el Jardín dice «Ocupada» con ícono y texto, la fecha en largo y «Fechas libres cercanas» con hasta 5 fechas, solo viernes, sábados o domingos, ninguna anterior a hoy, ninguna igual a `<S1>`, ordenadas de la más cercana a la más lejana (a igual distancia, primero la anterior), cada una con «Apartar por WhatsApp». No dice por qué está ocupada ni muestra «Fumigación». `<S3>` dice «Disponible» con «Apartar por WhatsApp» y sin sugerencias. `<D1>` dice «Disponible», aunque el Jardín haya sido bloqueado el día anterior. La respuesta dice el salón consultado («Salón Jardín Demo» / «Salón Terraza Demo») en una línea aparte del estado.
- Paso 7: `<S2>` en la Terraza dice «Hay eventos ese día · Pregunta por otro horario.», sin horarios y sin el motivo «Pintura»; `<S3>` dice «Disponible». La respuesta dice el salón consultado («Salón Jardín Demo» / «Salón Terraza Demo») en una línea aparte del estado.
- Paso 8: los enlaces son `https://wa.me/52…?text=…` con el número de ejemplo. El texto de «Apartar por WhatsApp», decodificado, trae la fecha en largo y el nombre del salón consultado (por ejemplo «Hola, me gustaría información sobre Salón Jardín Demo para el sábado 14 de noviembre de 2026.»). «Cotizar por WhatsApp» manda un mensaje general sin fecha ni salón. «Cotizar este paquete» trae el nombre del paquete. Ningún enlace trae corchetes ni llaves.
- Paso 9: a 390 px no hay desplazamiento horizontal ni texto cortado; la respuesta de la consulta y su botón no se encimen; todos los botones se tocan sin esfuerzo (al menos 44 px); el botón flotante de WhatsApp está a la vista y se aparta mientras se ven la consulta, «Arma tu cotización» y el pie.
- Paso 10: la fecha pasada o lejana da «Elige una fecha entre hoy y el <fecha larga>» (400); la consulta 21 en el minuto responde `429` (y las 20 anteriores `200`), con el mensaje «Hiciste muchas consultas; intenta en un momento» en la página. Pasado un minuto, vuelve a responder. En el 429 y en un fallo de red la página ofrece «Escríbenos por WhatsApp» (mensaje general, sin fecha ni salón); en el 400 de fecha fuera de rango no.
- Paso 11: `landing status` dice `"publicado":false`. `/` te lleva a `/login`; la consulta responde 404; la foto responde 404 aunque el archivo siga en disco. Cargar de nuevo con `--apply` la vuelve a publicar.

**Negativos:**

- Con `mensajeWhatsapp` puesto en el contenido pero sin marcadores (por ejemplo `Hola, quiero cotizar.`), el botón «Apartar por WhatsApp» manda ese mismo texto, sin la fecha. Con `Hola[ para el {fecha}][ en {salon}].` sí lleva fecha y salón.
- Con un salón inexistente en `salones`, `landing load` termina con código 1 y dice «El salón «…» no existe o está archivado», sin cambiar nada. Igual con un `contenido.json` con otra `version`, una foto que no existe (dice cuál) o una imagen HEIC.
- Sin `--operator`, termina con código 1 y «Falta --operator». Sin `--dry-run` ni `--apply`, o con los dos, imprime el uso y termina con código 1.
- Si archivas «Salón Terraza Demo» (si la aplicación te deja), recarga la página: solo se ve «Salón Jardín Demo» y la consulta ya no pide salón. Si archivas los dos, `/` lleva a la pantalla de entrada.
- Si una fecha ocupada no tiene fechas libres cercanas, el texto «No encontramos fechas libres cercanas; escríbenos y lo vemos juntos» trae el botón «Escríbenos por WhatsApp». Con una página de un solo salón no hay «Ver disponibilidad» ni el nombre del salón en la respuesta.
- Ningún Propietario, Administrador ni Vendedor puede cargar o apagar la página: no existe en ninguna pantalla (ver [permisos](../permisos.md)).

### QA-PUB-02 — Marcar paquetes y armar una cotización

| Campo        | Valor                                                                                                                                                                                                                                                                                                                                             |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                                                                                                                                                                              |
| Cubre        | [PUB-RN-16](../../funciones/pagina-publica.md#reglas) · [PUB-RN-17](../../funciones/pagina-publica.md#reglas) · [PUB-RN-18](../../funciones/pagina-publica.md#reglas) · [PUB-RN-19](../../funciones/pagina-publica.md#reglas) · [CFG-RN-22](../../funciones/configuracion.md#reglas)                                                              |
| Rol          | Propietario para los pasos 2 y 3; Visitante (sin sesión) para el resto                                                                                                                                                                                                                                                                            |
| Dispositivo  | Ambos (móvil 390×844 y escritorio ≥1280)                                                                                                                                                                                                                                                                                                          |
| Automatizado | parcial: `tests/e2e/cotizacion-publica.spec.ts` (390 y 1280), `tests/db/catalog-public.test.ts`, `tests/db/landing-catalogo-publico.test.ts`, `tests/unit/landing-cotizacion.test.ts`, `tests/unit/landing-cotizador.test.ts`; la revisión visual con los colores del salón, el contenido extenso y la lectura con teclado no están automatizadas |

**Precondición:** una instalación local Plus o Max con la página publicada como en [QA-PUB-01](#qa-pub-01--cargar-la-página-de-ejemplo-y-consultar-fechas) y, en Configuración → Catálogo, estos ítems con interruptor apagado: paquetes «Paquete básico» ($15,000.00), «Paquete plus» ($25,000.00) y «Paquete oculto» ($9,000.00); servicios «Mesa de dulces» ($1,800.00) y «Servicio oculto» ($500.00). La empresa tiene teléfono o el contenido trae `whatsapp`.

**Pasos:**

1. Sin sesión, abre `http://localhost:3000/` y busca «Arma tu cotización».
2. Como Propietario, en Configuración → Catálogo enciende «Mostrar en la página pública» en «Paquete básico», «Paquete plus» y «Mesa de dulces».
3. Revisa el aviso, el texto «Sí» junto al interruptor y que «Paquete oculto» y «Servicio oculto» siguen en «No». Recarga la pantalla.
4. Sin sesión, abre `/` y baja a «Arma tu cotización». Todavía no elijas nada.
5. Elige «Paquete básico». Después suma 2 de «Mesa de dulces» con el botón «+».
6. Sube la cantidad de «Mesa de dulces» a 99 con «+» y comprueba que el botón se apaga; baja a 0 con «−» y comprueba que el servicio deja de contar.
7. Con 2 mesas de dulces, toca «Enviar mi cotización por WhatsApp» y mira la dirección del enlace sin abrirlo (o ábrelo y lee el texto).
8. Toca «Empezar de nuevo». Elige otra vez un paquete y recarga la página.
9. Como Propietario, apaga «Paquete básico» y «Paquete plus» y recarga `/`. Después enciende «Paquete plus», archívalo y recarga `/`.
10. Repite los pasos 4 a 8 a 390×844 y a 1280 px.

**Resultado esperado:**

- Paso 1: sin nada marcado, la página no tiene «Arma tu cotización» ni ningún mensaje de vacío.
- Paso 2 y 3: aviso al centro «Se muestra en la página pública»; el interruptor queda en «Sí» solo después del aviso; los dos ítems ocultos siguen en «No».
- Paso 4: el bloque aparece debajo de las tarjetas de paquetes con «Paquete básico» y «Paquete plus» (con su precio) y no con «Paquete oculto»; no hay subtotal, ni servicios, ni botón de WhatsApp, y el texto dice «Elige un paquete para ver tu subtotal.». La leyenda «Cálculo estimado; el salón confirma el precio y la fecha. Consultar no aparta la fecha.» está a la vista.
- Paso 5: el subtotal dice $15,000.00 y, con 2 mesas de dulces, $18,600.00; aparecen los servicios marcados («Mesa de dulces») y no «Servicio oculto»; el botón «Enviar mi cotización por WhatsApp» existe.
- Paso 6: la cantidad no pasa de 99 ni baja de 0; con 99 el subtotal es $193,200.00 ($178,200.00 de mesas más $15,000.00 del paquete) y no se rompe el formato; con 0 el servicio sale del resumen.
- Paso 7: el enlace es `https://wa.me/52…?text=…` y el texto, decodificado, dice «Hola, quiero cotizar con <empresa>:», «• Paquete básico — $15,000.00», «• 2 × Mesa de dulces — $3,600.00», «Subtotal estimado: $18,600.00» y «¿Me confirman disponibilidad y el precio final?».
- Paso 8: «Empezar de nuevo» deja el bloque en blanco, y tras recargar tampoco queda nada elegido.
- Paso 9: sin paquetes encendidos el bloque desaparece; un paquete archivado no aparece aunque conserve la marca.
- Paso 10: a 390 px no hay desplazamiento horizontal, los botones se tocan sin esfuerzo (≥ 44 px) y el bloque usa los colores del salón.

**Negativos:**

- En la pestaña «Red» de las herramientas de desarrollo no sale ninguna petición al elegir paquete, cambiar cantidades o reiniciar.
- El HTML de `/` (ver código fuente) no contiene los nombres «Paquete oculto» ni «Servicio oculto».
- Con un servidor Starter, el bloque no aparece aunque haya ítems marcados en la base.
- El Administrador y el Vendedor no ven «Catálogo» en Configuración ([CFG-RN-01](../../funciones/configuracion.md#reglas)).

### QA-PUB-03 — Llevar la fecha consultada a la cotización

| Campo        | Valor                                                                                                                                                                                                                                                                                                                                             |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                                                                                                                                                                              |
| Cubre        | [PUB-RN-02](../../funciones/pagina-publica.md#reglas) · [PUB-RN-17](../../funciones/pagina-publica.md#reglas) · [PUB-RN-18](../../funciones/pagina-publica.md#reglas) · [PUB-RN-19](../../funciones/pagina-publica.md#reglas)                                                                                                                     |
| Rol          | Visitante (sin sesión)                                                                                                                                                                                                                                                                                                                            |
| Dispositivo  | Ambos (móvil 390×844 y escritorio ≥1280)                                                                                                                                                                                                                                                                                                          |
| Automatizado | parcial: `tests/e2e/cotizacion-publica.spec.ts` (390 y 1280, «reducir movimiento» y sin cotización; «barra de cotización y WhatsApp flotante»; «Cotizar» en el menú de anclas), `tests/unit/landing-cotizacion.test.ts`, `tests/unit/landing-cotizar-aqui.test.ts`; la lectura con lector de pantalla y los nombres largos no están automatizados |

**Precondición:** la de [QA-PUB-02](#qa-pub-02--marcar-paquetes-y-armar-una-cotización) con «Paquete básico», «Paquete plus» y «Mesa de dulces» encendidos, y un día ocupado en el salón (el de [QA-PUB-01](#qa-pub-01--cargar-la-página-de-ejemplo-y-consultar-fechas)). Si quieres probar el salón en el mensaje, una instalación con dos salones visibles.

**Pasos:**

1. Sin sesión, abre `/`, elige en «Consulta tu fecha» un día libre y toca «Consultar». Mira los botones del resultado.
2. Toca «Cotizar evento aquí». Observa a dónde baja la página y dónde queda el foco (con el teclado, pulsa Tab: debe seguir desde el título del bloque).
3. Mira el cuadro «Tu cotización» sin elegir paquete.
4. Elige «Paquete básico» y mira la dirección del enlace «Enviar mi cotización por WhatsApp» sin abrirlo.
5. Toca «Empezar de nuevo». Después consulta un día ocupado y toca «Cotizar evento aquí» en una de las fechas sugeridas.
6. Toca «Quitar» en el cuadro «Tu cotización» y vuelve a mirar el enlace de WhatsApp tras elegir un paquete.
7. Pon «reducir movimiento» en el sistema y repite los pasos 1 y 2.
8. Vuelve a consultar y a pulsar «Cotizar evento aquí» y recarga la página.
9. Como Propietario, apaga todos los paquetes públicos; sin sesión, recarga `/` y consulta una fecha libre.
10. Repite los pasos 1 a 6 a 390×844 y a 1280 px.
11. Con un paquete elegido, baja por la lista de servicios hasta el resumen y sigue bajando; luego abre el menú de la cabecera.

**Resultado esperado:**

- Paso 1: «Disponible» con «Apartar por WhatsApp» y, debajo, «Cotizar evento aquí» (alto ≥ 44 px). En un día ocupado, cada fecha sugerida trae sus dos botones sin salirse de la tarjeta. «Hay eventos ese día» no trae el botón nuevo.
- Paso 2: la página baja con suavidad hasta «Arma tu cotización», el título queda con foco y la dirección de la página no cambia.
- Paso 3: dice «Fecha: <día en largo>» (y el salón, solo si hay más de uno), con el botón «Quitar»; sigue diciendo «Elige un paquete para ver tu subtotal.».
- Paso 4: el texto decodificado empieza «Hola, quiero cotizar con <empresa> para el <día en largo>:» (con «en <salón>» si hay más de un salón) y sigue igual: «• Paquete básico — $15,000.00», subtotal y la pregunta final.
- Paso 5: «Empezar de nuevo» deja el paquete en blanco pero conserva la fecha; al tocar la sugerida, la fecha nueva reemplaza a la anterior.
- Paso 6: «Quitar» borra la línea y el mensaje vuelve a «Hola, quiero cotizar con <empresa>:».
- Paso 7: el salto es inmediato, sin animación, y el foco llega igual.
- Paso 8: tras recargar no queda fecha en el cuadro.
- Paso 9: sin paquetes públicos no hay «Arma tu cotización» ni «Cotizar evento aquí»; «Apartar por WhatsApp» sigue.
- Paso 10: sin desplazamiento horizontal; los botones no quedan bajo el botón flotante de WhatsApp (que no se ve en esa sección).
- Paso 11: con un paquete elegido y bajando por la lista de servicios, la barra inferior muestra «Tu subtotal» y «Enviar mi cotización por WhatsApp»; al llegar al resumen «Tu cotización» la barra se esconde; a 1280 px no hay barra. En la cabecera hay un enlace «Cotizar» que baja a «Arma tu cotización».

**Negativos:**

- En la pestaña «Red» no sale ninguna petición al tocar «Cotizar evento aquí» ni «Quitar»; en «Aplicación» no hay cookies de la página ni datos en el almacenamiento local.
- Con un nombre de salón o de paquete muy largo, el texto se parte y no se sale de la pantalla.

### QA-PUB-04 — Portada limpia en el celular, con indicadores de foto

| Campo        | Valor                                                                                                                                                                                    |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | normal                                                                                                                                                                                   |
| Cubre        | [PUB-RN-02](../../funciones/pagina-publica.md#reglas)                                                                                                                                    |
| Rol          | Visitante (sin sesión)                                                                                                                                                                   |
| Dispositivo  | Ambos (móvil 390×844 y escritorio ≥1280)                                                                                                                                                 |
| Automatizado | parcial: `tests/e2e/landing.spec.ts` (portada a 390, 768 y 1280 px: qué se oculta, indicadores y zona táctil); la revisión visual con título largo, una sola foto y ocho fotos es manual |

**Precondición:** la de [QA-PUB-01](#qa-pub-01--cargar-la-página-de-ejemplo-y-consultar-fechas), con dos o más fotos en el carrusel. Para los negativos, una carga con una sola foto y otra con un título de 80 caracteres y una etiqueta larga.

**Pasos:**

1. Sin sesión, abre `/` a 390×844 y mira la portada sin tocar nada.
2. Toca el segundo indicador de abajo y, después, el primero.
3. Desliza la foto con el dedo y mira qué indicador queda marcado.
4. Abre `/` a 1280 px de ancho y mira la portada.
5. Pon «reducir movimiento» en el sistema, vuelve a 390×844 y toca otro indicador.

**Resultado esperado:**

- Paso 1: se ven la etiqueta azul, el título y «Cotizar por WhatsApp»; no se ven la línea de color, el subtítulo ni «Consultar fecha», y tampoco flechas ni contador. Abajo, centrados, hay un indicador por foto: un punto por cada una y la actual como una línea corta. Nada tapa el título y los indicadores no chocan con el botón flotante de WhatsApp ni con el borde inferior.
- Paso 2: la portada va a esa foto y el indicador marcado cambia; cada indicador se pulsa con facilidad (zona de 44 px).
- Paso 3: el indicador marcado sigue a la foto que se ve.
- Paso 4: la portada es la de siempre: línea, subtítulo, «Cotizar por WhatsApp» y «Consultar fecha», con flechas y contador «n / total», sin indicadores.
- Paso 5: el indicador cambia de forma sin animación.

**Negativos:**

- Con una sola foto no hay indicadores, flechas ni contador.
- Con un título de 80 caracteres y una etiqueta larga, el texto se parte y no se sale de la pantalla ni queda bajo los indicadores.
- En el código fuente de la página (`Ver código fuente`) el subtítulo sigue estando, aunque no se vea en el celular.
