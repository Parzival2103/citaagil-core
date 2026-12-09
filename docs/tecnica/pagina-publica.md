# Página pública (técnica)

Cómo está hecha la página pública de cada instalación (D-31): la tabla `landing`, el formato de `contenido.json`, las fotos, las rutas, la excepción de lectura sin sesión y los límites por IP. Las reglas del producto están en [Página pública](../funciones/pagina-publica.md); cómo se carga en un servidor está en [Página pública de un cliente](operacion.md#página-pública-de-un-cliente). El diseño completo es [`2026-11-07-landing-design.md`](../superpowers/specs/2026-11-07-landing-design.md).

Revisado: 2026-11-23 contra `dbb35c2` (página pública, En construcción; cotización rápida, 1.3.0).

## Dónde vive cada pieza

| Pieza                                                                                                                                                                            | Ruta                                                                                                                 | ¿En la imagen? |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | -------------- |
| Tabla `landing` (una fila, `id = 1`) y su migración `20261112041056_landing`                                                                                                     | `prisma/schema.prisma`, `prisma/migrations/`                                                                         | Sí             |
| Módulo `landing`: esquemas Zod (`schemas.ts`), lectura pública (`queries.ts`), publicar y apagar (`service.ts`), fotos (`photos.ts`), enlaces de WhatsApp (`domain/whatsapp.ts`) | `src/modules/landing/`                                                                                               | Sí             |
| Estado de cada día y sugerencias: `publicDayStates` en `scheduling/queries.ts`; funciones puras `estadosDelDia` y `sugerir`                                                      | `src/modules/scheduling/`                                                                                            | Sí             |
| Cotización rápida: lógica pura (`cotizar`, `mensajeCotizacion`, `enlaceCotizacion`), lectura `getPublicCatalog` y el bloque «Arma tu cotización»                                 | `src/modules/landing/domain/cotizacion.ts`, `src/modules/landing/queries.ts`, `src/components/landing/cotizador.tsx` | Sí             |
| Casos de uso: consulta pública y carga del contenido                                                                                                                             | `src/usecases/public-availability.ts`, `src/usecases/landing-load.ts`                                                | Sí             |
| Rutas públicas                                                                                                                                                                   | `src/app/api/disponibilidad/route.ts`, `src/app/api/publico/fotos/[nombre]/route.ts`                                 | Sí             |
| Página, metadatos y `robots`                                                                                                                                                     | `src/app/page.tsx`, `src/app/robots.ts`, `src/components/landing/`                                                   | Sí             |
| Límite por IP (`ipKey`, `createUserRateLimit`)                                                                                                                                   | `src/lib/limits.ts`                                                                                                  | Sí             |
| Comando `landing load`, `landing unpublish` y `landing status`                                                                                                                   | `src/cli/commands/landing.ts`, `src/cli/index.ts`                                                                    | Sí             |
| Envoltura de la Mac y del servidor                                                                                                                                               | `scripts/ops/landing.sh`, `scripts/ops/landing-remote.sh`                                                            | No             |

Las reglas de capas de [Arquitectura](arquitectura.md) siguen valiendo: `src/modules/landing` no importa el `service.ts` de otro módulo, y `public-availability` y `landing-load` son los únicos que juntan `landing`, `scheduling` y `settings`. La acción `system.landing` está en la lista de acciones de sistema de `src/lib/authz.ts`; ningún rol de usuario la tiene.

## La tabla `landing`

Una sola fila (`id = 1`, como `company` y `settings`):

| Columna          | Qué guarda                                                                                                  |
| ---------------- | ----------------------------------------------------------------------------------------------------------- |
| `schema_version` | Versión del formato del contenido (hoy `1`)                                                                 |
| `content`        | JSON ya validado y con las fotos reemplazadas por su `id` (ver más abajo); lo lee `landingStoredSchema`     |
| `published_at`   | Nulo = apagada; con valor = publicada. Apagar solo pone esto en nulo: el contenido y las fotos se conservan |
| `updated_at`     | Última escritura                                                                                            |

Si el contenido guardado no pasa el esquema al leerlo, `getPublished()` lo registra en el log (solo el número de problemas) y la página se comporta como apagada.

## Formato de `contenido.json` (versión 1)

El operador arma una carpeta con `contenido.json` y un subdirectorio `fotos/`. Las rutas de las fotos son relativas a esa carpeta. El esquema es `landingInputSchema` (`src/modules/landing/schemas.ts`); el editor futuro del Propietario usará el mismo. La consola descarga `scripts/ops/consola/plantilla-landing-contenido.json`: textos genéricos, `"vitrina": true` y `cotizacion` ya rellenados. `tests/fixtures/landing/contenido.json` sigue siendo el ejemplo de una instalación real, sin esa marca.

```json
{
  "version": 1,
  "titulo": "Tu evento único con nosotros",
  "subtitulo": "Salón y jardín para todo tipo de eventos",
  "etiqueta": "Ciudad · Cerca de un punto conocido",
  "whatsapp": "6640000000",
  "mensajeWhatsapp": "Hola, me gustaría información[ para el {fecha}][ en {salon}].",
  "carrusel": [{ "archivo": "fotos/jardin.jpg", "alt": "Jardín con mesas montadas" }],
  "salones": [
    {
      "nombre": "Salón Jardín",
      "descripcion": "Jardín con alberca",
      "foto": { "archivo": "fotos/alberca.jpg", "alt": "Alberca del jardín" }
    }
  ],
  "disponibilidad": { "dias": ["vie", "sab", "dom"], "sugerencias": 5, "semanas": 4 },
  "paquetes": {
    "nota": "Más de 10 personas extra: $150 por persona.",
    "items": [
      {
        "titulo": "50 personas",
        "desde": "10000",
        "detalle": "+$1,500 en fin de semana",
        "incluye": ["Mesas y sillas"]
      }
    ],
    "extras": "Carrito de shots, mesa de postres, decoración."
  },
  "amenidades": {
    "items": ["Alberca", "Estacionamiento"],
    "nota": "Se permiten alimentos externos."
  },
  "reservas": ["Anticipo: $1,000 por servicio.", "Liquidación 14 días antes."],
  "galeria": [{ "archivo": "fotos/noche.jpg", "alt": "Jardín iluminado de noche" }],
  "ubicacion": { "texto": "A 4 cuadras del centro.", "consulta": "Calle Ejemplo 123, Ciudad" },
  "cierre": { "titulo": "¿Listo para tu evento?", "texto": "Horarios: 12 a 8 PM o 4 PM a 12 AM." },
  "descripcion": "Salón y jardín para fiestas de hasta 100 personas."
}
```

Los números de teléfono y direcciones de arriba son inventados. Un campo que no está en la tabla no existe (Zod lo ignora al leer; no lo uses).

| Campo                   | Regla                                                                                                                                                                                                                                                                                 |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `version`               | Obligatorio, exactamente `1`. Otro valor rechaza la carga                                                                                                                                                                                                                             |
| `titulo`                | Obligatorio, 3 a 80 caracteres                                                                                                                                                                                                                                                        |
| `subtitulo`, `etiqueta` | Opcionales; hasta 160 y hasta 60                                                                                                                                                                                                                                                      |
| `whatsapp`              | Teléfono de México (`tryNormalizeMxPhone`). Si falta, se usa el teléfono de la empresa; si tampoco hay uno válido, la carga se rechaza. Se guarda de 10 dígitos                                                                                                                       |
| `mensajeWhatsapp`       | Opcional, hasta 300. Marcadores `{fecha}`, `{salon}` y `{paquete}`. Un tramo entre corchetes `[ … ]` se quita entero si alguno de sus marcadores no tiene valor en ese botón. Por omisión: «Hola, me gustaría información[ sobre {salon}][ para el {fecha}][ del paquete {paquete}].» |
| `carrusel`              | De 1 a 8 fotos                                                                                                                                                                                                                                                                        |
| `galeria`               | De 0 a 24 fotos                                                                                                                                                                                                                                                                       |
| `salones`               | Uno o más. `nombre` es el nombre exacto de un salón **no archivado**; `descripcion` hasta 200; `foto` opcional (`{ archivo, alt }`). El orden del arreglo es el de la página                                                                                                          |
| `disponibilidad`        | Opcional. `dias` es un subconjunto de `dom`, `lun`, `mar`, `mie`, `jue`, `vie`, `sab` (por omisión `vie`, `sab`, `dom`); `sugerencias` de 1 a 10 (5); `semanas` de 1 a 8 (4)                                                                                                          |
| `paquetes`              | `items` de 0 a 12: `titulo` hasta 60; `desde` en pesos (`parseMoney`, se guarda como cadena de centavos; opcional); `detalle` hasta 120; `incluye` hasta 12 renglones de hasta 80. `nota` y `extras` hasta 300                                                                        |
| `amenidades`            | `items` de 0 a 24 renglones de hasta 80; `nota` hasta 300                                                                                                                                                                                                                             |
| `reservas`              | De 0 a 10 renglones de hasta 160                                                                                                                                                                                                                                                      |
| `ubicacion`             | Opcional. `consulta` (3 a 200) es una dirección o `lat,lng`; `texto` hasta 300. El mapa es `https://www.google.com/maps?q=<consulta>&output=embed` y «Cómo llegar» es `https://www.google.com/maps/search/?api=1&query=<consulta>`; no lleva clave de API                             |
| `cierre`                | Opcional. `titulo` (1 a 80) y `texto` hasta 300                                                                                                                                                                                                                                       |
| `descripcion`           | Opcional, hasta 160; es la meta descripción                                                                                                                                                                                                                                           |
| Toda foto               | `archivo` relativo a la carpeta, sin `/` inicial ni `..`, con extensión `jpg`, `jpeg`, `png` o `webp`; `alt` obligatorio de 3 a 120 caracteres                                                                                                                                        |

No se acepta HTML ni Markdown: React escapa el texto al pintarlo.

### Qué se guarda en `content`

`landing load` convierte la entrada en `landingStoredSchema`: cada `archivo` pasa a ser `{ id, alt, ancho, alto }` (el `id` son 16 caracteres hexadecimales), los salones pasan a ser `{ venueId, descripcion, foto }` (el nombre se resuelve a su identificador al cargar; el nombre vivo se lee de `venues` al mostrarla) y `whatsapp` queda normalizado a 10 dígitos. Cambiar el nombre de un salón se refleja solo; archivarlo lo saca de la página.

`vitrina` es opcional y por omisión `false`. Con `true`, «Arma tu cotización» no lee el catálogo: usa `cotizacion.paquetes` y `cotizacion.servicios` del mismo JSON (`nombre` y `precio` en pesos, como `desde`). Hace falta al menos un paquete y caben hasta 24 paquetes y 24 servicios. El precio se guarda en centavos y cada ítem recibe un id `p-1`, `s-1`, … Sin la marca, ese bloque se ignora (ni siquiera se valida) y la página sigue leyendo el catálogo público. Un contenido ya publicado sin estas claves se lee como `vitrina: false`.

## Fotos

- Entran JPEG, PNG o WebP, decididos por el contenido del archivo y no por la extensión, de hasta 10 MB cada uno y hasta 50 megapíxeles. HEIC no entra.
- `sharp` las recodifica a WebP (calidad 80), aplicando la orientación y sin metadatos (ubicación y datos de cámara fuera), en dos anchos, 800 y 1600 px, sin agrandar las pequeñas. Se procesan como mucho dos a la vez.
- El nombre del archivo es `<16 hex del SHA-256 del original>-<ancho>.webp`, en `FILES_DIR/landing/`. Una misma foto usada dos veces se guarda una vez y una foto que ya existe por hash no se reescribe. La escritura es atómica (archivo temporal, `fsync` y renombrar).
- Una foto inexistente, ilegible, demasiado grande o de otro formato rechaza la carga completa, con el nombre del archivo, antes de escribir nada.
- Tras publicar, se borran de `FILES_DIR/landing/` las fotos que el contenido nuevo ya no usa. Son archivos de trabajo, no históricos (I-10). Si la transacción falla, las fotos nuevas que no usa nadie se limpian en la siguiente carga.
- El `srcset` de la página usa los dos anchos; la primera foto del carrusel carga con prioridad alta y las demás de forma diferida.

## Rutas

| Ruta                                                  | Con contenido publicado                                            | Sin contenido publicado                                               |
| ----------------------------------------------------- | ------------------------------------------------------------------ | --------------------------------------------------------------------- |
| `/`                                                   | La página, sin sesión                                              | Responde 200 y el navegador termina en `/inicio` y de ahí en `/login` |
| `GET /api/disponibilidad?salon=<id>&fecha=AAAA-MM-DD` | JSON con `fecha`, `estado` y `sugerencias`                         | 404 `{ "mensaje": "No encontrado" }`                                  |
| `GET /api/publico/fotos/<nombre>`                     | La foto WebP, `Cache-Control: public, max-age=31536000, immutable` | 404                                                                   |
| `/login`, `/inicio` y el resto de la aplicación       | Sin cambios                                                        | Sin cambios                                                           |

`src/proxy.ts` no cambia: `/`, `/robots.txt` y las dos rutas públicas no están en las rutas que exigen sesión.

**Desviación respecto al diseño.** El diseño decía que, sin contenido, `/` respondería con una redirección 307. Con Cache Components, el `redirect('/inicio')` de la página dinámica ocurre cuando la respuesta ya se está transmitiendo: llega como 200 y es el navegador el que redirige (igual que `/calendario` sin sesión). La redirección va solo en la carga RSC de la página (`NEXT_REDIRECT`, comprobado con `curl` contra `next start`: el HTML no trae `<meta http-equiv="refresh">`), así que un cliente sin JavaScript se queda en una página vacía y no llega al login. Mantener el 307 exigiría que el proxy consultara la base. Queda así.

**Las fotos.** La ruta solo acepta nombres que cumplen `^[a-f0-9]{16}-(800|1600)\.webp$` y lee solo dentro de `FILES_DIR/landing/`; cualquier otra cosa da 404. Sirve **cualquier** foto con nombre válido que exista en esa carpeta mientras haya algo publicado, no solo las del contenido actual: no hay una lista de fotos autorizadas (el nombre es un hash de 64 bits y las fotos son las que ya van en la página). Apagada la página, las fotos dan 404 aunque sigan en disco.

### `GET /api/disponibilidad`

| Caso                                                                                                                                                   | Respuesta                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| Más de 20 consultas por minuto o 200 por día desde la misma IP, **antes de cualquier otra comprobación** (con la página apagada también puede dar 429) | 429 con `Retry-After` y `{ "mensaje": "Hiciste muchas consultas; intenta en un momento" }`            |
| Sin página publicada, o `salon` que no está en el contenido (o archivado)                                                                              | 404 `{ "mensaje": "No encontrado" }`                                                                  |
| `fecha` ilegible, anterior a hoy o posterior a hoy + 548 días (unos 18 meses)                                                                          | 400 `{ "mensaje": "Elige una fecha entre hoy y el <fecha larga>" }`                                   |
| Normal                                                                                                                                                 | 200 `{ "fecha", "estado": "disponible" \| "ocupado" \| "parcial", "sugerencias": ["AAAA-MM-DD", …] }` |

- `Cache-Control: no-store`. Solo `GET`. Durante el mantenimiento (`isMaintenance`) la consulta sigue, porque es lectura.
- «Hoy» se calcula en la zona horaria de la empresa (`src/lib/time`). Una sola lectura de la base por consulta para el salón: el rango de `fecha ± 7·semanas`.
- **Límite por IP.** Dos ventanas en memoria (`createUserRateLimit`): 20 por minuto y 200 por día, con la clave de la cabecera `x-real-ip` que pone nginx (la misma que usa el inicio de sesión); sin ella (desarrollo) la clave es `local`. Cada consulta suma primero a la ventana del minuto y después a la del día; una rechazada por el minuto no suma al día. Los límites no se guardan ni se registran, así que reiniciar `web` los reinicia (hay un solo proceso `web` por instalación).
- **`publicDayStates`** (`scheduling/queries.ts`) devuelve, sin `ctx`, solo el estado de cada día del rango, sin datos del evento. Hace a lo más dos consultas (eventos por fecha y ocupaciones por periodo) y la regla de qué cuenta como ocupado vive en la función pura `estadosDelDia`: ver [PUB-RN-04](../funciones/pagina-publica.md#reglas). `sugerir` (también pura) arma las sugerencias: [PUB-RN-05](../funciones/pagina-publica.md#reglas).

## La excepción de lectura pública

Hasta aquí toda lectura de la aplicación pasa por `requireCtx()` → `queries.ts`. La página y sus dos rutas son la **única** lectura sin sesión (D-31, spec §6.4), y quedan acotadas así:

- No reciben `ctx`. `landingQueries.getPublished()` solo lee: (a) el contenido publicado; (b) de cada salón listado en el contenido, `id`, nombre, capacidad y modo de ocupación; (c) de la empresa, nombre, logo, teléfono, correo y dirección, y la zona horaria y el color (los lee el diseño de la aplicación); (d) el estado de un día por salón; (e) con el área de catálogo encendida, el `id`, el nombre y el precio de los paquetes y servicios marcados como públicos y no archivados (`getPublicCatalog()`).
- **Lista permitida de claves.** La respuesta de `/api/disponibilidad` solo puede llevar `fecha`, `estado` y `sugerencias` (`CLAVES_PUBLICAS_DISPONIBILIDAD` en `public-availability.ts`). Una prueba de base de datos comprueba que la respuesta 200 lleve exactamente esas claves; las respuestas de error (400, 404 y 429) llevan solo `mensaje`, y lo mismo por la ruta HTTP. Una prueba E2E (`tests/e2e/landing.spec.ts`) siembra un cliente y un evento con nombre, teléfono e ids únicos y comprueba que no aparecen en el HTML de `/`, en su carga RSC (`RSC: 1`) ni en `/api/disponibilidad`. Al navegador de la página llegan, además, `id` y nombre de cada salón, las fechas de hoy y del tope, el WhatsApp y la plantilla del mensaje, y el catálogo público (`id`, nombre y precio en centavos como cadena).
- Ninguna respuesta pública contiene clientes, eventos, importes, usuarios, estados de evento ni conteos.
- No hay cookies, analítica ni registro de visitantes. La página solo mira si existe la cookie de sesión (no la valida) para cambiar un enlace de la cabecera.
- Al tratarse de una lectura sin ctx, el límite por IP y la lista de claves son los únicos controles. Quien cambie estas rutas debe correr `pnpm test:db -- tests/db/public-availability.test.ts`.

**Escritura.** La carga usa `systemCtx('cli:landing', <operador>)` con la acción `system.landing`. Cada publicación o apagado escribe un `AuditLog` (`landing.publish` con la versión, los identificadores de las fotos y los salones visibles; `landing.unpublish`) con el autor `cli:landing (<operador>)`. No guarda los textos.

## La portada y el carrusel

- `src/components/landing/hero-carrusel.tsx` (cliente) pinta la pista con `scroll-snap` y los controles; `landing-page.tsx` arma el texto encima. Por debajo de `sm` (640 px) la línea de acento, el subtítulo y «Consultar fecha» llevan `max-sm:hidden`: se ocultan con CSS y siguen en el HTML para los buscadores; «Cotizar por WhatsApp» se queda.
- Los controles son dos conjuntos con la misma lógica (`ir`): flechas y contador «n / total» desde `sm` (`max-sm:hidden`), y por debajo de `sm` los indicadores, un `button` por foto con `aria-label="Foto n de total"` y `aria-current="true"` en la actual. El botón mide 44 px de alto y ancho como mínimo y lo visible es un punto de 8 px (la actual, una pastilla de 24 px), con anillo oscuro para el contraste sobre el velo; la transición se apaga con `prefers-reduced-motion`. Con una sola foto no se pintan ni indicadores ni flechas. El avance cada 8 s y la pausa con puntero o foco no cambian.
- El velo (`src/components/landing/velo.ts`) cuida que el texto blanco llegue a 4.5:1 (D-25, CA-26) sobre la foto más clara posible. Por debajo de `sm` es un degradado vertical de ancho completo (60 % a 80 % de negro); desde `sm` es una elipse anclada abajo a la izquierda, con 60 % de negro bajo el texto y 12 % en el resto, para que la foto se vea. Flechas y contador llevan su propio fondo `bg-black/60`. `velo.test.ts` comprueba el mínimo; el contraste real se mide a mano con fotos claras a 390, 768 y 1280 px.

## La cotización rápida

Reglas del producto: [PUB-RN-16 a PUB-RN-19](../funciones/pagina-publica.md#reglas). Diseño: [`2026-11-23-cotizacion-publica-design.md`](../superpowers/specs/2026-11-23-cotizacion-publica-design.md).

- **Datos.** `Package.isPublic` y `Service.isPublic` (`is_public`, falso por omisión; migración `20261123120000_catalogo_publico`). Solo `catalogService.setPackagePublic` y `setServicePublic` los cambian, con `catalog.manage`, el área `catalog` y una entrada de `AuditLog` (`package.publish`, `package.unpublish`, `service.publish`, `service.unpublish`); poner el mismo valor no escribe nada.
- **Lectura.** `landingQueries.getPublicCatalog()` no recibe `ctx`. Devuelve `null` sin el área de catálogo (Starter) o sin paquetes públicos; si no, `{ paquetes, servicios }` con `{ id, nombre, precio }` (precio en centavos como cadena), solo `isPublic = true` y `archivedAt = null`, por nombre. La llama `src/app/page.tsx` junto con la página publicada.
- **Cálculo.** `src/modules/landing/domain/cotizacion.ts` es puro: `cotizar` suma en `bigint` y devuelve `null` sin paquete; `mensajeCotizacion` y `enlaceCotizacion` arman el texto y el enlace (`enlaceWhatsapp`). No usa la plantilla del operador.
- **Pantalla.** `Cotizador` es un componente de cliente: la selección vive en `useState`; no hay `fetch`, cookies ni `localStorage`. Se monta en `LandingPage` justo después de `Paquetes`, y cuenta en el alternado de bandas.
- **Fecha compartida en memoria.** `src/components/landing/cotizacion-fecha.tsx` es un proveedor de cliente (`FechaCotizacionProvider`, contexto con `fecha`, `elegir` y `quitar`) que `LandingPage` pone alrededor de `Consulta`, `Espacios`, `Paquetes` y `Cotizador` solo cuando hay catálogo público (dentro del proveedor del salón, que siempre está); el resto de la página sigue siendo de servidor. `ResultadoConsulta` (en `consulta.tsx`) lee el contexto con `useFechaCotizacion()`: sin proveedor devuelve `null` y no pinta «Cotizar evento aquí». `elegir` guarda `{ fecha, salon }` en `useState` (el salón solo si `salones.length > 1`) y mueve la vista: `scrollIntoView` a `#cotizacion` (suave salvo `prefers-reduced-motion`) y `focus({ preventScroll: true })` al título `#cotizacion-titulo` (`tabIndex={-1}` por `Encabezado enfocable`). Sin `fetch`, cookies, `localStorage` ni cambio de URL. `Cotizador` pinta «Fecha:» y «Quitar» (aunque no haya paquete) y pasa la fecha a `enlaceCotizacion(…, ref)` / `mensajeCotizacion(…, ref)`, que usa `formatLongDate` y agrega «en <salón>» solo si viene. «Empezar de nuevo» no toca la fecha. No cambia `/api/disponibilidad`, la base ni los permisos.
- **Salón pedido desde una tarjeta.** `cotizacion-fecha.tsx` también exporta `SalonConsultaProvider` y `useSalonConsulta()` (contexto con `pedido: { id, n }` y `elegirSalon(id)`; `n` crece en cada pulsación para que pedir otra vez el mismo salón vuelva a subir). `LandingPage` lo pone siempre alrededor de la consulta, los espacios, los paquetes y la cotización, con o sin catálogo; su `null` fuera del proveedor solo apaga «Ver disponibilidad». El botón (`ver-disponibilidad.tsx`, de cliente) aparece solo con más de un salón y es lo único de `Espacios` que corre en el navegador. `Consulta` adopta el pedido al renderizar (salón elegido, respuesta vigente descartada) y un efecto llama a `irALaConsulta()`: `scrollIntoView` a `#consulta` (suave salvo `prefers-reduced-motion`) y `focus({ preventScroll: true })` al campo `#consulta-fecha`. Sin `fetch`, cookies, `localStorage` ni cambio de URL.
- **Salida por WhatsApp en la consulta.** `consulta.tsx` exporta `EnlaceEscribenos` (enlace a `enlaceWhatsapp(whatsapp, mensajeWhatsapp(plantilla, {}))`, sin fecha ni salón) y `AvisoError` (el aviso `role="alert"` más el enlace, salvo cuando la API respondió 400). `ResultadoConsulta` usa el mismo enlace en «No encontramos fechas libres cercanas» y pinta `salonNombre` en un `<p>` propio solo con más de un salón. No cambia `/api/disponibilidad`, la base ni los permisos.
- **Marca en la pantalla del Propietario.** `public-toggle.tsx` (interruptor `role="switch"`) llama a `setCatalogItemPublicAction`; el estado que se pinta es el que confirma el servidor al recargar la lista.

## SEO y navegador

- `<title>` es «<nombre de la empresa> · <título>» y `description` es `descripcion` (o `subtitulo` si falta). Open Graph con la primera foto del carrusel a 1600 px y datos estructurados `EventVenue`. Canónica en `/`.
- `src/app/robots.ts` permite `/` y prohíbe `/api/` y las rutas de la aplicación. No hay `sitemap`.
- La PWA sigue con `start_url: '/inicio'`; el layout raíz enlaza el manifiesto y registra `sw.js` también en `/`, así que el visitante puede ver «Instalar Cita Ágil». `sw.js` no guarda páginas ni datos y la aplicación instalada abre en `/inicio`, que sin sesión lleva a `/login`.
- La CSP no cambia: hoy no restringe `iframe` ni imágenes de terceros. Si algún día agrega `frame-src`, debe incluir `https://www.google.com` o el mapa deja de cargar. El E2E lo comprueba con las cabeceras actuales.
- Sin caché de página: la lectura se hace en cada visita (la carga corre en otro proceso y una caché en memoria de `web` no se enteraría).

## El reporte de la carga

`landing load` imprime un JSON en la salida estándar y un código de salida. Con `--dry-run` valida y prepara todo (incluidas las fotos en memoria) sin escribir; con `--apply` escribe las fotos, publica en una transacción con su bitácora y poda las fotos sobrantes.

| Campo                    | Contenido                                                                                                                                                                                                        |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `modo`                   | `dry-run` o `apply`                                                                                                                                                                                              |
| `salones`                | Por salón: nombre, capacidad y la regla de anticipo real (`20 %` o `$1,000.00`), para compararla con el texto de `reservas`                                                                                      |
| `fotos`                  | Fotos distintas (una repetida cuenta una vez)                                                                                                                                                                    |
| `paquetes`, `amenidades` | Cuántos hay                                                                                                                                                                                                      |
| `reservas`               | Los renglones tal cual, junto a `salones[].anticipo`                                                                                                                                                             |
| `avisos`                 | Un salón con capacidad 0 (la página no mostrará cupo); `disponibilidad.dias` vacío (no habrá sugerencias); un paquete sin `desde`; un `mensajeWhatsapp` sin `{fecha}` (el botón no llevaría la fecha consultada) |

**Códigos de salida.** 0: bien. 3: bien, con avisos. 1: error (contenido inválido con el campo exacto, salón inexistente o archivado, WhatsApp inválido, foto inválida, falta `--operator`). Los errores se detectan antes de escribir cualquier cosa. El orden de las validaciones es: lectura del JSON, esquema, salones, WhatsApp, fotos.

## Comando y scripts

| Comando                                                                          | Qué hace                                                                                                                                                                                                                                                                         |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm cli landing load --dir <carpeta> (--dry-run\|--apply) --operator <nombre>` | Simula o publica el contenido de la carpeta                                                                                                                                                                                                                                      |
| `pnpm cli landing unpublish --operator <nombre>`                                 | Apaga la página; conserva el contenido y las fotos                                                                                                                                                                                                                               |
| `pnpm cli landing status`                                                        | Imprime `{ publicado, actualizado, fotos, salones }` (`publicado` sí o no; `actualizado` es la fecha y hora de la última escritura; `fotos` es carrusel más galería, sin las de los salones y contando las repetidas; `salones`, el número de salones; no necesita `--operator`) |

Detalle de scripts, candado y cómo correrlos en un servidor: [operación](operacion.md#página-pública-de-un-cliente). La consola del operador (D-29 r18) simula y publica desde `/root/landing-work/<cliente>/`; Apagar sigue por CLI / `landing.sh`.

## Pruebas que lo cubren

- Unidad: `tests/unit/landing-schemas.test.ts`, `tests/unit/landing-whatsapp.test.ts`, `tests/unit/sugerencias.test.ts`, `tests/unit/landing-foto.test.ts`, `tests/unit/limits.test.ts`, `tests/unit/authz.test.ts`, `tests/unit/landing-cotizacion.test.ts`, `tests/unit/landing-cotizador.test.ts`.
- Base de datos: `tests/db/landing-module.test.ts`, `tests/db/landing-load.test.ts`, `tests/db/public-availability.test.ts` (estados de día, sugerencias, límites, claves de la respuesta 200, ruta de fotos), `tests/db/catalog-public-column.test.ts`, `tests/db/catalog-public.test.ts`, `tests/db/catalog-public-action.test.ts`, `tests/db/landing-catalogo-publico.test.ts`.
- E2E: `tests/e2e/landing.spec.ts` (incluye la portada en móvil: qué se oculta y los indicadores, a 390, 768 y 1280 px), `tests/e2e/cotizacion-publica.spec.ts`, en 390 y 1280 px.
- Scripts: `scripts/ops/tests/landing-remote.test.sh`.
- La revisión renderizada (D-25) es manual: [QA-PUB-01](../qa/casos/pagina-publica.md#qa-pub-01--cargar-la-página-de-ejemplo-y-consultar-fechas).
