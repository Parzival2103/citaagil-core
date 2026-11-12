# Casos de QA: página pública

> Estado: En construcción (página pública) · Revisado: 2026-11-12 contra `b5f67f7` · Fuente: spec D-31, R-18, CA-29; catálogo de [página pública](../../funciones/pagina-publica.md); [página pública (técnica)](../../tecnica/pagina-publica.md) y [operación](../../tecnica/operacion.md#página-pública-de-un-cliente); [permisos](../permisos.md)

No ejecutar hasta que la página pública esté en `main`: la entrega está En construcción y lo escrito puede cambiar. El caso recorre lo que hace el operador desde la terminal y lo que ve un visitante sin sesión. Los datos son **ficticios** (las fotos son imágenes lisas generadas por el código y los textos son los del ejemplo de `tests/fixtures/landing/contenido.json`); no cargues contenido real de ningún cliente. Prepara el entorno con [Preparación](../preparacion.md): hacen falta «Salón Jardín Demo» (día completo) y «Salón Terraza Demo» (por horario). Esta es una prueba **local**, sin `scripts/ops/landing.sh` (que solo corre contra un servidor): se usa el mismo comando de la terminal que ese script ejecuta en el servidor.

### QA-PUB-01 — Cargar la página de ejemplo y consultar fechas

| Campo        | Valor                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Cubre        | [PUB-RN-01](../../funciones/pagina-publica.md#reglas) · [PUB-RN-03](../../funciones/pagina-publica.md#reglas) · [PUB-RN-04](../../funciones/pagina-publica.md#reglas) · [PUB-RN-05](../../funciones/pagina-publica.md#reglas) · [PUB-RN-06](../../funciones/pagina-publica.md#reglas) · [PUB-RN-08](../../funciones/pagina-publica.md#reglas) · [PUB-RN-09](../../funciones/pagina-publica.md#reglas) · [PUB-RN-10](../../funciones/pagina-publica.md#reglas) · [PUB-RN-11](../../funciones/pagina-publica.md#reglas) · CA-29 |
| Rol          | Operador (terminal) para los pasos 2, 3 y 11; Propietario para el paso 5; Visitante (sin sesión) para el resto                                                                                                                                                                                                                                                                                                                                                                                                                |
| Dispositivo  | Ambos (móvil 390×844 y escritorio ≥1280)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Automatizado | parcial: `tests/e2e/landing.spec.ts` (390 y 1280: día ocupado, día libre, enlaces de WhatsApp, mapa y `/` sin contenido), `tests/db/public-availability.test.ts`, `tests/db/landing-load.test.ts`; la revisión visual y el caso «hay eventos ese día» no están automatizados                                                                                                                                                                                                                                                  |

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
5. En la ventana privada abre `http://localhost:3000/` a 1280 px de ancho. Recorre la página de arriba abajo: cabecera, portada, consulta, espacios, paquetes, amenidades, reservas, galería, ubicación, cierre y pie. Toca una foto de la galería, usa las flechas y cierra con Esc.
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
- Paso 5: se ve la página con el nombre y el logo de la empresa y su color de marca (no el azul de Cita Ágil, si la empresa tiene otro color). Cabecera con enlaces y «Acceso del equipo»; portada con el título, la etiqueta, «Cotizar por WhatsApp» y «Consultar fecha»; el carrusel tiene «Foto anterior», «Foto siguiente» y contador; dos tarjetas de salón («Hasta 150 personas» y «Hasta 80 personas»); dos paquetes con «Desde $15,000.00» y «Desde $28,000.50»; la galería abre la foto en grande, las flechas la cambian y Esc la cierra. El mapa carga al llegar a la sección Ubicación. Nada pide datos personales y no aparece ninguna ventana de cookies de la página.
- Paso 6: `<S1>` en el Jardín dice «Ocupada» con ícono y texto, la fecha en largo y «Fechas libres cercanas» con hasta 5 fechas, solo viernes, sábados o domingos, ninguna anterior a hoy, ninguna igual a `<S1>`, ordenadas de la más cercana a la más lejana (a igual distancia, primero la anterior), cada una con «Apartar por WhatsApp». No dice por qué está ocupada ni muestra «Fumigación». `<S3>` dice «Disponible» con «Apartar por WhatsApp» y sin sugerencias. `<D1>` dice «Disponible», aunque el Jardín haya sido bloqueado el día anterior.
- Paso 7: `<S2>` en la Terraza dice «Hay eventos ese día · Pregunta por otro horario.», sin horarios y sin el motivo «Pintura»; `<S3>` dice «Disponible».
- Paso 8: los enlaces son `https://wa.me/52…?text=…` con el número de ejemplo. El texto de «Apartar por WhatsApp», decodificado, trae la fecha en largo y el nombre del salón consultado (por ejemplo «Hola, me gustaría información sobre Salón Jardín Demo para el sábado 14 de noviembre de 2026.»). «Cotizar por WhatsApp» manda un mensaje general sin fecha ni salón. «Cotizar este paquete» trae el nombre del paquete. Ningún enlace trae corchetes ni llaves.
- Paso 9: a 390 px no hay desplazamiento horizontal ni texto cortado; la respuesta de la consulta y su botón no se encimen; todos los botones se tocan sin esfuerzo (al menos 44 px); el botón flotante de WhatsApp está a la vista y se aparta mientras se ven la consulta y el pie.
- Paso 10: la fecha pasada o lejana da «Elige una fecha entre hoy y el <fecha larga>» (400); la consulta 21 en el minuto responde `429` (y las 20 anteriores `200`), con el mensaje «Hiciste muchas consultas; intenta en un momento» en la página. Pasado un minuto, vuelve a responder.
- Paso 11: `landing status` dice `"publicado":false`. `/` te lleva a `/login`; la consulta responde 404; la foto responde 404 aunque el archivo siga en disco. Cargar de nuevo con `--apply` la vuelve a publicar.

**Negativos:**

- Con `mensajeWhatsapp` puesto en el contenido pero sin marcadores (por ejemplo `Hola, quiero cotizar.`), el botón «Apartar por WhatsApp» manda ese mismo texto, sin la fecha. Con `Hola[ para el {fecha}][ en {salon}].` sí lleva fecha y salón.
- Con un salón inexistente en `salones`, `landing load` termina con código 1 y dice «El salón «…» no existe o está archivado», sin cambiar nada. Igual con un `contenido.json` con otra `version`, una foto que no existe (dice cuál) o una imagen HEIC.
- Sin `--operator`, termina con código 1 y «Falta --operator». Sin `--dry-run` ni `--apply`, o con los dos, imprime el uso y termina con código 1.
- Si archivas «Salón Terraza Demo» (si la aplicación te deja), recarga la página: solo se ve «Salón Jardín Demo» y la consulta ya no pide salón. Si archivas los dos, `/` lleva a la pantalla de entrada.
- Ningún Propietario, Administrador ni Vendedor puede cargar o apagar la página: no existe en ninguna pantalla (ver [permisos](../permisos.md)).
