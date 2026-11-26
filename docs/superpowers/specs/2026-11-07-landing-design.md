# Página pública de cada instalación (landing) — diseño

> **For agentic workers:** este documento fija la página pública que cada instalación muestra en `/` a quien no tiene sesión: presentación del salón, consulta de disponibilidad por fecha con sugerencias, paquetes, amenidades, ubicación y contacto por WhatsApp. El usuario lo aprobó por secciones el 2026-11-07 en una sesión de brainstorming. Plan: `docs/superpowers/plans/2026-11-07-landing-implementation.md`. Se ejecuta **después de publicar la 1.0.0**, en una rama que sale de `main` actualizado. Los parches al spec de producto de la §9 los aplica el coordinador.

**Goal:** que el dominio de cada cliente muestre una página pública con el estilo de citaagil.com y la marca del salón: carrusel de fotos, consulta de una fecha (disponible o no, con fechas libres sugeridas), espacios, paquetes con precio «desde», amenidades, reglas de reserva, galería, mapa y botones de WhatsApp con el mensaje ya escrito. Sin landing publicado, `/` sigue llevando al login.

**Architecture:** el contenido es una fila `landing` en la base (JSON validado con Zod), y las fotos van en `FILES_DIR/landing/`, recodificadas a WebP. En esta entrega lo carga el operador con `pnpm cli landing load`. Más adelante lo editará el Propietario en la app, escribiendo en el mismo lugar. `/` es un Server Component que lee lo publicado. `GET /api/disponibilidad` responde fecha por fecha con límite por IP, apoyado en una consulta de `scheduling` que solo dice qué días están ocupados y en una función pura de sugerencias. Es la primera lectura sin sesión de la app, acotada por D-31.

**Tech Stack:** el de V0–V9. Next 16.4.2 (App Router, Cache Components), Prisma 7.10.0 exacto, Zod, `sharp` (ya en el repo), `src/lib/time`, `src/lib/calendar-format`, `deriveBrand` (`src/lib/theme`), Playwright. Sin dependencias npm nuevas.

**Spec de producto:** `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md`. Este diseño pide los parches de la §9, que el usuario aprobó junto con el diseño.

**Referencias:** los módulos salen de villanovenasur.com (revisado el 2026-11-07: carrusel, «Disponibilidad de tu fecha en tiempo real» con sugerencias de fin de semana, paquetes por número de personas, amenidades, reservas y pagos, galería, ubicación, cierre). El estilo sale de citaagil.com (hero oscuro con degradado, titular grande, botones redondeados, tarjetas claras). No se copia el estilo de Villa.

## Decisiones (usuario, 2026-11-07)

| Pregunta | Respuesta |
|---|---|
| ¿Quién arma el contenido? | **El operador por ahora; después, el Propietario desde la app.** El diseño deja el contenido donde el editor futuro escribirá. |
| ¿En qué planes? | **Todos** (Starter, Plus, Max). |
| ¿Qué revela la consulta? | **Fecha por fecha:** disponible o no y fechas libres sugeridas. Nunca la lista de ocupadas, el porqué, el cliente ni el estado. Límite por IP. |
| ¿Cómo contacta el visitante? | **Solo WhatsApp**, con el mensaje ya escrito. La app no guarda nada del visitante. |
| ¿Varios salones? | **Una página por empresa** con una tarjeta por salón; la consulta pide el salón solo si hay más de uno. |
| ¿Paquetes y precios? | **Del contenido**, como texto libre con precio «desde»; no del catálogo. |
| ¿Mapa? | Google Maps incrustado (carga diferida) y botón «Cómo llegar», sin clave de API. |
| ¿Enfoque? | **Contenido en la base y fotos en la carpeta de archivos**, cargados por el CLI (no archivos leídos al servir, no sitio estático aparte). |

## 1. Rutas, piezas y la excepción pública

### 1.1 Rutas

| Ruta | Con landing publicado | Sin landing publicado |
|---|---|---|
| `/` | Landing, sin sesión | `redirect('/inicio')`, como hoy (el proxy lleva a `/login`) |
| `GET /api/disponibilidad?salon=<id>&fecha=AAAA-MM-DD` | JSON (§3) | 404 |
| `GET /api/publico/fotos/<nombre>` | La foto WebP | 404 |
| `/login`, `/inicio` y el resto de la app | Sin cambios | Sin cambios |

- La cabecera del landing tiene un enlace discreto «Acceso del equipo» a `/login`. Si el navegador tiene la cookie de sesión, dice «Ir a mi panel» y lleva a `/inicio`. Solo se mira si la cookie existe, no se valida la sesión: la página es la misma para todos.
- La PWA sigue con `start_url: '/inicio'`. El layout raíz enlaza el manifiesto y registra `sw.js` en todas las rutas, `/` incluida, así que el navegador puede ofrecerle al visitante «Instalar Cita Ágil». Se acepta: `sw.js` no guarda páginas ni datos (su `fetch` no responde nada) y la app instalada abre en `/inicio`, que sin sesión lleva a `/login`. Quitar el manifiesto solo en `/` exigiría sacar la página del layout raíz, y eso queda para el editor del Propietario si hiciera falta.
- `src/proxy.ts` no cambia: `/` y las dos rutas públicas no están en `SESSION_PATHS`.

### 1.2 Piezas

| Pieza | Ruta | Responsabilidad |
|---|---|---|
| Tabla `landing` | una migración | Una fila (`id = 1`): `content` (JSON), `schemaVersion`, `publishedAt` (nulo = no publicado), `updatedAt` |
| Módulo `landing` | `src/modules/landing/{schemas,queries,service}.ts` | Esquema Zod del contenido; `getPublished()` sin ctx; `publish`/`unpublish` con actor y auditoría |
| Fotos | `src/modules/landing/photos.ts` | Recodificar con `sharp` a WebP 800 y 1600 px sin metadatos, nombrar por hash, escribir y borrar en `FILES_DIR/landing/` |
| Días ocupados | `src/modules/scheduling/queries.ts` | `publicDayStates(venueId, from, to)`: estado de cada día del rango sin datos del evento |
| Sugerencias | `src/modules/scheduling/domain/sugerencias.ts` | Función pura: día pedido + estados + reglas → respuesta |
| Caso de uso | `src/usecases/public-availability.ts` | Landing publicado + salón visible + validación + límite → respuesta |
| Página | `src/app/page.tsx` y `src/app/(publico)/landing/*` | Secciones como componentes de servidor; consulta y carrusel como islas de cliente |
| Rutas públicas | `src/app/api/disponibilidad/route.ts`, `src/app/api/publico/fotos/[nombre]/route.ts` | Respuestas públicas |
| Límite por IP | `src/lib/limits.ts` | Ventanas por minuto y por día con clave `x-real-ip` (la cabecera que ya usa el login) |
| CLI | `src/cli/commands/landing.ts` | `landing load --dir <carpeta> [--dry-run]`, `landing unpublish`, `landing status` |
| Envoltura | `scripts/ops/landing.sh` (Mac) y `scripts/ops/landing-remote.sh` (VPS) | Subir la carpeta, correr el comando y borrar la carpeta temporal |
| SEO | `src/app/robots.ts`, metadatos en `src/app/page.tsx` | Indexar `/`; bloquear `/api` y la app |

### 1.3 La excepción de lectura pública

Hasta hoy toda lectura pasa por `requireCtx()` → `queries.ts` (§6.4). El landing y sus dos rutas son la primera lectura sin sesión, y quedan acotadas así:

- No reciben `ctx`. Solo leen: (a) el contenido publicado y sus fotos; (b) de cada salón listado en el contenido, su `id`, nombre, capacidad y modo de ocupación; (c) de la empresa, nombre, logo, color, menú, teléfono, correo y dirección; (d) el estado de un día por salón (§3.1).
- Ninguna respuesta pública contiene clientes, eventos, importes, usuarios, estados de evento ni conteos. Una prueba recorre las respuestas públicas y falla si aparece una clave fuera de la lista permitida.
- Se registra como **D-31** en el spec (§9).

**Carga.** Actor `systemCtx('cli:landing', operador)` con una acción nueva `system.landing`. Cada publicación o despublicación escribe un `AuditLog` (`landing.publish` / `landing.unpublish`) con la versión del esquema, el número de fotos y su hash, y los salones visibles. No guarda textos largos.

## 2. La página y el contenido

### 2.1 Secciones

En este orden. Una sección sin contenido no se pinta (salvo cabecera, hero, consulta y pie).

| # | Sección | Qué muestra | Origen |
|---|---|---|---|
| 1 | Cabecera | Logo y nombre; anclas a Espacios, Paquetes, Cotizar (con catálogo público) y Ubicación; «Acceso del equipo» / «Ir a mi panel» | Empresa |
| 2 | Hero con carrusel | Fotos a pantalla ancha con velo oscuro en degradado; título, subtítulo y etiqueta de ubicación; «Cotizar por WhatsApp» (primario) y «Consultar fecha» (contorno, ancla a la consulta) | Contenido |
| 3 | Consulta de disponibilidad | Salón (si hay más de uno) y fecha → respuesta y sugerencias con «Apartar por WhatsApp» (§3) | Contenido + API |
| 4 | Espacios | Tarjeta por salón visible: foto, nombre, «Hasta N personas» (capacidad del salón; sin cifra si es 0), descripción y, con más de un salón, «Ver disponibilidad» (elige ese salón en la consulta) | Contenido + salón |
| 5 | Paquetes | Tarjetas: título, «Desde $10,000», detalle, lista de lo que incluye, «Cotizar este paquete»; nota general y extras | Contenido |
| 6 | Amenidades | Lista con palomita y texto; nota | Contenido |
| 7 | Reservas y pagos | Viñetas de texto libre | Contenido |
| 8 | Galería | Cuadrícula; tocar una foto la abre en grande con anterior/siguiente y cierre con Esc | Contenido |
| 9 | Ubicación | Texto, mapa incrustado y «Cómo llegar» | Contenido |
| 10 | Cierre | Título, texto y «Cotizar por WhatsApp» | Contenido |
| 11 | Pie | Nombre, teléfono, correo, dirección y «Hecho con Cita Ágil» (enlace a citaagil.com) | Empresa |

En el celular hay un botón flotante de WhatsApp siempre visible, que no tapa la consulta, «Arma tu cotización» ni el pie.

### 2.2 Formato de `contenido.json` (versión 1)

```json
{
  "version": 1,
  "titulo": "Tu evento único con nosotros",
  "subtitulo": "Salón y jardín para todo tipo de eventos",
  "etiqueta": "Tijuana · Cerca de Plaza Carrousel",
  "whatsapp": "6645847853",
  "mensajeWhatsapp": "Hola, me gustaría información[ para el {fecha}][ en {salon}].",
  "carrusel": [{ "archivo": "fotos/jardin.jpg", "alt": "Jardín con mesas montadas" }],
  "salones": [{ "nombre": "Villa Novena", "descripcion": "Jardín con alberca", "foto": "fotos/alberca.jpg" }],
  "disponibilidad": { "dias": ["vie", "sab", "dom"], "sugerencias": 5, "semanas": 4 },
  "paquetes": {
    "nota": "Más de 10 personas extra: $150 por persona.",
    "items": [
      { "titulo": "50 personas", "desde": "10000", "detalle": "+$1,500 en fin de semana", "incluye": ["Mesas y sillas"] }
    ],
    "extras": "Carrito de shots, mesa de postres, decoración."
  },
  "amenidades": { "items": ["Alberca y chapoteadero", "Estacionamiento"], "nota": "Se permiten alimentos externos." },
  "reservas": ["Anticipo: $1,000 por servicio.", "Liquidación 14 días antes."],
  "galeria": [{ "archivo": "fotos/noche.jpg", "alt": "Jardín iluminado de noche" }],
  "ubicacion": { "texto": "A 4 cuadras de Plaza Carrousel.", "consulta": "Villa Novena Sur, Tijuana" },
  "cierre": { "titulo": "¿Listo para tu evento?", "texto": "Horarios: 12 a 8 PM o 4 PM a 12 AM." },
  "descripcion": "Salón y jardín en Tijuana para fiestas de hasta 100 personas."
}
```

**Reglas del contenido:**

| Campo | Regla |
|---|---|
| `version` | `1`. Otra versión → carga rechazada |
| `titulo` | Obligatorio, 3–80 caracteres |
| `subtitulo`, `etiqueta` | Opcionales; ≤ 160 y ≤ 60 |
| `whatsapp` | Teléfono de México normalizado con `tryNormalizeMxPhone`. Si falta, se toma `Company.phone`; si tampoco hay uno válido → carga rechazada |
| `mensajeWhatsapp` | Opcional, ≤ 300. Marcadores `{fecha}`, `{salon}`, `{paquete}`. Un tramo entre corchetes `[ … ]` se quita entero si alguno de sus marcadores no tiene valor. Por defecto: «Hola, me gustaría información[ sobre {salon}][ para el {fecha}][ del paquete {paquete}].» |
| `carrusel` | 1–8 fotos |
| `galeria` | 0–24 fotos |
| `salones` | 1 o más. `nombre` = nombre exacto de un salón **no archivado**; `descripcion` ≤ 200; `foto` opcional. El orden del arreglo es el de la página |
| `disponibilidad` | Opcional. `dias` ⊆ {lun…dom} (por defecto vie, sab, dom); `sugerencias` 1–10 (5); `semanas` 1–8 (4) |
| `paquetes.items` | 0–12. `titulo` ≤ 60; `desde` en pesos (`parseMoney`, guardado en centavos como cadena; opcional); `detalle` ≤ 120; `incluye` ≤ 12 renglones de ≤ 80 |
| `amenidades.items` | 0–24 renglones de ≤ 80 |
| `reservas` | 0–10 renglones de ≤ 160 |
| `ubicacion.consulta` | Dirección o `lat,lng`, ≤ 200. Mapa: `https://www.google.com/maps?q=<consulta>&output=embed`; «Cómo llegar»: `https://www.google.com/maps/search/?api=1&query=<consulta>` |
| `descripcion` | ≤ 160; meta descripción |
| Toda foto | `archivo` relativo a la carpeta, sin `..`; `alt` obligatorio, 3–120 |

El esquema Zod vive en `src/modules/landing/schemas.ts`. El editor futuro del Propietario usará el mismo.

### 2.3 Fotos

- Entran JPEG, PNG o WebP, decididos por el contenido del archivo y no por la extensión, de hasta 10 MB cada uno. HEIC no entra.
- Se recodifican con `sharp` a WebP sin metadatos (EXIF y GPS fuera) en dos anchos: 800 y 1600 px, sin agrandar las pequeñas.
- El nombre es `<16 hex del SHA-256 del original>-<ancho>.webp`. Una misma foto usada dos veces se guarda una vez.
- El contenido guardado reemplaza cada `archivo` por su `id` (los 16 hex). La página arma `srcset` con los dos anchos.
- Una foto ilegible, demasiado grande o de otro formato rechaza la carga entera, con el nombre del archivo.
- Tras publicar, se borran de `FILES_DIR/landing/` las fotos que ya no usa el contenido nuevo. Son archivos operativos, no históricos (I-10).

### 2.4 Estilo

- Sigue a citaagil.com:
  - el hero con velo oscuro en degradado sobre la foto y un titular grande con un acento;
  - botones redondeados, el primario relleno y el secundario con contorno;
  - secciones claras con tarjetas y espacios generosos;
  - preguntas y textos con buena jerarquía.
- El color sale de `Company.primaryColor` vía `deriveBrand`, con tokens semánticos y sin hex en componentes (D-25). Cada salón se ve con su marca, no con el azul de Cita Ágil.
- Accesibilidad:
  - el contraste lo comprueba `deriveBrand`;
  - todo lo táctil mide 44 px o más;
  - los estados llevan texto además de color;
  - el carrusel tiene botones anterior y siguiente etiquetados y no avanza solo si el sistema pide reducir el movimiento (`prefers-reduced-motion`);
  - todo se usa con teclado.
- Español; las fechas, con `formatLongDate` (`src/lib/calendar-format.ts`).

## 3. Consulta de disponibilidad

### 3.1 Estado de un día

Por salón, en `Company.timeZone`. No se usa «¿algo toca este día?», porque `Occupancy.period` incluye montaje y limpieza: un evento de día completo con 2 h de limpieza tocaría el día siguiente. En salones de día completo la regla sigue la de Ocupación de §8.5 (por `eventDate`); en salones por horario, el periodo:

| Modo del salón | `ocupado` | `parcial` | `disponible` |
|---|---|---|---|
| `FULL_DAY` o `SHIFTS` | Hay un evento `HOLD`, `CONFIRMED` o `COMPLETED` del salón con `eventDate` = ese día, o un `ADMIN_BLOCK` cuyo periodo toca ese día local | — | Nada de lo anterior. La limpieza de un evento del día anterior **no** ocupa |
| `TIME_RANGE` | Los periodos de eventos (`HOLD`/`CONFIRMED`/`COMPLETED`) y bloqueos cubren el día local completo | Cubren solo parte del día. Se responde «Hay eventos ese día; pregunta por otro horario» | Ningún periodo toca el día |

En `TIME_RANGE` se usan los periodos tal como están, con montaje y limpieza, porque ahí el horario sí importa. Un evento que termina a la 1:00 deja el día siguiente en `parcial`, y la respuesta solo invita a preguntar.

`QUOTED`, `DRAFT`, `EXPIRED` y `CANCELLED` no ocupan (I-02). `HOLD` vencido con abono sí ocupa (D-14), porque su ocupación sigue.

`schedulingQueries.publicDayStates(venueId, from, to)` devuelve un `Map<LocalDate, 'ocupado' | 'parcial'>` (lo que no está es `disponible`) sin ctx y solo con esos estados. Hace a lo más dos consultas por rango: eventos por `eventDate` y ocupaciones por periodo. El cálculo del estado a partir de esas filas es una función pura (`estadosDelDia` en `scheduling/domain/sugerencias.ts`).

### 3.2 Sugerencias

Función pura `sugerir({ fecha, hoy, estados, dias, cantidad, semanas })`:

- Si `fecha` está `disponible` → `{ estado: 'disponible', sugerencias: [] }`.
- Si no:
  - se toman los candidatos: días entre `fecha − 7·semanas` y `fecha + 7·semanas`, desde `hoy` inclusive, distintos de `fecha`, cuyo día de la semana está en `dias` y cuyo estado es `disponible`;
  - se ordenan por distancia absoluta a `fecha` y, a igual distancia, primero el anterior;
  - se toman `cantidad`.
- Sin candidatos → sugerencias vacías, y la página dice «No encontramos fechas libres cercanas; escríbenos y lo vemos juntos».

### 3.3 API

`GET /api/disponibilidad?salon=<venueId>&fecha=AAAA-MM-DD`

```json
{ "fecha": "2026-11-14", "estado": "ocupado", "sugerencias": ["2026-11-13", "2026-11-15", "2026-11-08", "2026-11-20", "2026-11-21"] }
```

| Caso | Respuesta |
|---|---|
| Sin landing publicado, o `salon` que no está en `salones` del contenido (o archivado) | 404 `{ "mensaje": "No encontrado" }` |
| `fecha` ilegible, anterior a hoy o posterior a hoy + 18 meses | 400 `{ "mensaje": "Elige una fecha entre hoy y <fecha larga>" }` |
| Más de 20 consultas por minuto o 200 por día desde la misma IP (`x-real-ip`) | 429 con `Retry-After` y `{ "mensaje": "Hiciste muchas consultas; intenta en un momento" }`. Una consulta rechazada no suma al límite que la rechazó (una que pasa el de minuto y choca con el diario sí cuenta en el de minuto) |
| Normal | 200 con `fecha`, `estado` y `sugerencias`; nada más |

- `Cache-Control: no-store`.
- Una sola lectura por consulta: el rango de `fecha ± 7·semanas` de ese salón.
- Los límites viven en memoria (un solo proceso `web` por instalación, como los de `src/lib/limits.ts`). Sin `x-real-ip` (desarrollo), la clave es `local`.
- Solo `GET`. Durante el mantenimiento (`isMaintenance`) la consulta sigue, porque es lectura.

### 3.4 En la página

- El selector de fecha no deja elegir días pasados ni más de 18 meses adelante. El de salón aparece solo con más de un salón visible. La tarjeta de cada salón («Ver disponibilidad») lo preselecciona, sube a la consulta y deja el foco en la fecha, solo en memoria.
- La respuesta dice «Disponible», «Ocupada» o «Hay eventos ese día», con ícono y texto. Muestra la fecha en largo y, si aplica, las sugerencias, cada una con «Apartar por WhatsApp». Con más de un salón, dice el salón consultado.
- Mientras consulta, el botón queda bloqueado con «Consultando…». Si falla la red, dice «No pudimos consultar; intenta de nuevo», sin inventar una respuesta, y ofrece «Escríbenos por WhatsApp» (mensaje general, sin fecha ni salón; también en «No encontramos fechas libres cercanas»), salvo en el 400 de fecha fuera de rango.
- Debajo, en letra pequeña: «La disponibilidad se confirma con el salón; consultar no aparta la fecha».

### 3.5 Enlaces de WhatsApp

`https://wa.me/52<10 dígitos>?text=<mensaje codificado>`, con `{fecha}` en largo, `{salon}` con el nombre y `{paquete}` con el título:

| Botón | Marcadores llenos |
|---|---|
| «Cotizar por WhatsApp» (hero, cierre, flotante) | ninguno |
| «Apartar por WhatsApp» (respuesta disponible o sugerencia) | `{fecha}`, `{salon}` |
| «Cotizar este paquete» | `{paquete}` (y `{salon}` si hay uno solo) |

Un tramo entre corchetes con un marcador sin valor se quita entero; un marcador suelto sin valor se quita solo. Los corchetes nunca llegan al mensaje. La función que arma el enlace es pura y se prueba sin base.

## 4. Rendimiento y SEO

- **Render.** Server Components sin caché de página: la página lee una fila y los datos de la empresa, y un `landing load` corre en otro proceso (`docker compose run`), así que una caché en memoria de `web` no se enteraría. Con `cacheComponents: true`, la lectura va dentro de `<Suspense>` o se marca dinámica, según `node_modules/next/dist/docs/`.
- **Fotos.**
  - `srcset` con 800 y 1600 px, `sizes` según la sección y `width`/`height` fijos para no mover la página al cargar.
  - La primera foto del carrusel carga con `fetchpriority="high"` y las demás con `loading="lazy"`.
  - La ruta de fotos responde con `Cache-Control: public, max-age=31536000, immutable`, porque el nombre lleva el hash.
- **Mapa:** `iframe` con `loading="lazy"` y `referrerpolicy="no-referrer-when-downgrade"`.
- **Carrusel.** CSS `scroll-snap` y una isla de cliente pequeña con los botones y el avance automático (8 s, solo sin `prefers-reduced-motion`, en pausa al pasar el puntero o al enfocar). Sin bibliotecas.
- **SEO:**
  - `<title>` = «<nombre de la empresa> · <titulo>»; `description` = `descripcion`.
  - Open Graph con la primera foto del carrusel (1600) y datos estructurados JSON-LD `EventVenue` (nombre, dirección, teléfono, URL).
  - `src/app/robots.ts`: `allow: '/'` y `disallow` de `/api`, `/inicio`, `/configuracion`, `/empezar` y las demás rutas de la app.
  - Sin `sitemap` por ahora: es una sola página.

## 5. Seguridad y privacidad

- El landing no pone cookies, no lleva analítica y no guarda nada del visitante. El límite por IP vive solo en memoria y no se registra en bitácora.
- La ruta de fotos solo acepta `^[a-f0-9]{16}-(800|1600)\.webp$` y lee solo dentro de `FILES_DIR/landing/`; cualquier otra cosa da 404.
- **CSP.** No cambia: hoy no restringe `iframe` ni imágenes de terceros. Una prueba E2E comprueba que el mapa carga con las cabeceras actuales. Si después la CSP agrega `frame-src`, debe incluir `https://www.google.com`.
- **Google Maps.** El mapa incrustado carga recursos y cookies de Google cuando el visitante llega a esa sección (`loading="lazy"`). Queda dicho en `docs/funciones/` para que el salón lo sepa.
- **Contenido.** Lo escribe el operador y React lo escapa al pintarlo; no se acepta HTML ni Markdown.
- **Datos de negocio.** Ninguna respuesta pública lleva datos de negocio fuera de la lista de §1.3. Lo cubre una prueba.

## 6. Carga del contenido

### 6.1 Flujo

1. **En la Mac.** El operador arma una carpeta con `contenido.json` y `fotos/`. Puede ser parte de la ficha del cliente, fuera del repo.
2. **Simular.** `bash scripts/ops/landing.sh <instalacion> <carpeta> --dry-run --operator <nombre>`:
   - sube la carpeta por `scp` a `/root/landing/<instalacion>/<corrida>/` (0700);
   - corre en el VPS `scripts/ops/landing-remote.sh`, que da la carpeta al usuario del contenedor (`node`; sigue en 0700), toma el candado de operaciones de la instalación (`.ops.lock`, el de `upgrade`, `backup` y `restore`) y ejecuta `docker compose --profile prod run --rm --no-deps -T -e OPERATOR=<nombre> -v <carpeta>:/landing:ro web sh -c 'pnpm -s cli landing load --dir /landing --dry-run'`;
   - borra la carpeta temporal al terminar, salga bien o mal (`trap`).

   El servicio `web` ya monta el volumen `files`, así que el contenedor de `run` escribe las fotos donde `web` las lee.
3. **Publicar.** El mismo comando con `--apply`. La página cambia en la siguiente visita.
4. **Apagar.** `landing-remote.sh <instalacion> --unpublish --operator <nombre>` → `cli landing unpublish`. `/` vuelve a llevar al login y las fotos se conservan.
5. **Ver el estado.** `cli landing status` imprime JSON con `publicado`, `actualizado`, `fotos` y `salones` (conteos). La consola del operador (D-29, r18) muestra ese estado cuando la instalación lo soporta, y además simula/publica desde `/root/landing-work/<cliente>/` (diseño `2026-11-12-consola-landing-design.md`); Apagar sigue por CLI.

### 6.2 `landing load`

1. Leer `contenido.json` y validarlo con Zod.
2. Comprobar que cada salón existe y no está archivado, y que hay un WhatsApp válido.
3. Leer, validar y recodificar cada foto en memoria. Todo esto pasa antes de escribir nada; un error detiene la carga con el campo o el archivo exacto.
4. **Reporte.**
   - Salones visibles y su capacidad.
   - Número de fotos, de paquetes y de amenidades.
   - Junto a `reservas`, la regla de anticipo real de cada salón (`depositRuleFor`), para que el operador vea si el texto contradice a la app.
   - Avisos:
     - un salón con capacidad 0;
     - `disponibilidad.dias` vacío;
     - un paquete sin `desde`.
5. Con `--dry-run`, termina ahí.
6. Con `--apply`:
   1. Escribe las fotos nuevas en `FILES_DIR/landing/`. Las que ya existen por hash no se reescriben.
   2. En una transacción: guarda el contenido y `publishedAt = now`, más el `AuditLog`.
   3. Después del commit, borra las fotos que no usa el contenido nuevo.

   Si la transacción falla, las fotos nuevas que no usa nadie se borran en la siguiente carga.
7. Códigos de salida: 0 bien, 3 bien con avisos, 1 error.

## 7. Pruebas

**Sin base (`pnpm test`):**

- Esquema del contenido: límites, `version`, rutas con `..`, `alt` obligatorio, `desde` a centavos.
- `sugerir`: disponible; ocupado con sugerencias por cercanía; empate hacia el anterior; solo días permitidos; nunca antes de hoy; sin candidatos.
- Estados del día a partir de filas: limpieza que pasa al día siguiente **no** ocupa; `TIME_RANGE` parcial y completo; bloqueo en `FULL_DAY`.
- Enlace de WhatsApp: marcadores, codificación y marcador vacío.
- Nombre de foto y validación de la ruta.

**Con base (`pnpm test:db`):**

- `publicDayStates` contra eventos y bloqueos reales (`HOLD`, `CONFIRMED`, `COMPLETED`, vencido con abono, `CANCELLED`, `QUOTED`).
- `publicAvailability`:
  - 404 sin publicar y con un salón oculto o archivado;
  - 400 con fecha pasada o a más de 18 meses;
  - 429 al pasar el límite;
  - la respuesta solo tiene `fecha`, `estado` y `sugerencias`.
- `landing load`:
  - `--dry-run` no escribe nada;
  - `--apply` guarda, publica y audita;
  - las fotos salen en WebP, sin EXIF (comprobado con `sharp().metadata()`) y en los dos anchos;
  - una segunda carga borra las fotos sin uso;
  - un salón inexistente, una foto rota o la falta de WhatsApp rechazan sin escribir.
- `landing unpublish` deja `/` llevando al login.
- Ruta de fotos: 200 con el nombre correcto, 404 con `../`, con otro formato o sin publicar.

**Extremo a extremo (`pnpm test:e2e`):**

- Con contenido cargado, `/` muestra el hero, la consulta, los paquetes y el mapa.
- Una fecha ocupada (sembrada) muestra «Ocupada» y sugerencias, cada una con un enlace `wa.me` que lleva la fecha.
- Una fecha libre dice «Disponible».
- Sin contenido, `/` lleva a `/login`.
- A 390 y 1280.

**Revisión renderizada (D-25):** a 390 y 1280, con contenido largo (12 paquetes, 24 amenidades, textos al tope), sin galería ni paquetes, con un salón y con tres, con un salón por horario, y con un color de marca claro y uno oscuro.

## 8. Documentación

| Carpeta | Contenido |
|---|---|
| `docs/funciones/pagina-publica.md` (nueva) | Qué muestra, cómo responde la consulta, qué no revela, WhatsApp, Google Maps |
| `docs/tecnica/pagina-publica.md` (nueva) | Formato de `contenido.json`, fotos, la excepción de lectura pública, rutas |
| `docs/tecnica/operacion.md` | Cargar, actualizar y apagar el landing de un cliente |
| `docs/qa/casos/` | Caso: cargar el landing de ejemplo y consultar fechas libre, ocupada y parcial |
| `docs/producto/modulos.md` | «Página pública» en todos los planes, **con el texto aprobado por el usuario** (playbook) |
| `docs/README.md` y los README de carpeta | Enlaces |

## 9. Parches al spec de producto (aprobados con este diseño)

Los aplica el coordinador como la siguiente revisión libre (r17, o la que siga si el importador aplica antes la suya):

1. **§1.3:** decisión nueva **D-31 Página pública por instalación.** «Cada instalación puede publicar en `/` una página para sus clientes con su marca: fotos, espacios, paquetes con precio "desde", amenidades, reglas de reserva, ubicación y contacto por WhatsApp, y una consulta de disponibilidad fecha por fecha con sugerencias. Es la única lectura sin sesión de la app: no revela clientes, eventos, importes ni la lista de fechas ocupadas, y limita las consultas por IP. El contenido lo carga el operador con `pnpm cli landing load` y vive en la base; las fotos, en la carpeta de archivos. En todos los planes. Motivo: que el salón tenga su página y responda "¿tienen libre el sábado?" sin depender de un chat (diseño `2026-11-07-landing-design.md`).» Y su fila en `docs/decisions.md`.
2. **§2.2:** precisar que «portales de clientes» (con cuenta) sigue fuera; la página pública de D-31 no tiene cuentas.
3. **§4.4:** agregar `system.landing` a la lista cerrada de acciones de sistema.
4. **§5.1:** entidad compartida `Landing` (una fila: contenido, versión, `publishedAt`).
5. **§5.2 (I-10):** las fotos del landing son operativas; el `AuditLog` de cada publicación es histórico.
6. **§6.4:** «Excepción D-31: la página pública y `GET /api/disponibilidad` leen sin `ctx` solo el contenido publicado, los salones que este lista y el estado ocupado, parcial o disponible de un día».
7. **§7.2:** la página pública en `/` y el enlace «Acceso del equipo».
8. **§9.1 y §9.2:** requisito **R-18** «Página pública sin fuga de datos de negocio y consulta de disponibilidad limitada» → **CA-29** (abajo).

**CA-29 Página pública (D-31).**

- Sin contenido publicado, `/` lleva a `/login` y `GET /api/disponibilidad` da 404.
- Con contenido cargado por `cli landing load --apply`:
  - `/` muestra la página sin sesión;
  - una fecha con un evento `CONFIRMED` en un salón de día completo responde `ocupado` con hasta 5 sugerencias de los días configurados, ordenadas por cercanía y nunca anteriores a hoy;
  - el día siguiente a ese evento, aunque su limpieza lo toque, responde `disponible`;
  - un día con solo una cotización responde `disponible`;
  - una fecha pasada responde 400;
  - la consulta 21 de una IP dentro de un minuto responde 429.
- Ninguna respuesta pública contiene claves fuera de la lista permitida.
- Las fotos se sirven en WebP sin metadatos.

## 10. Fuera de alcance

- El editor del Propietario dentro de la app («Página pública» en Configuración). Es la siguiente entrega de este tema y usará el mismo esquema y la misma fila.
- Formulario de contacto o captura de prospectos.
- Una página por salón, varios idiomas, dominios distintos para landing y app.
- Paquetes tomados del catálogo.
- Calendario público con días tachados (la consulta es fecha por fecha).
- Analítica de visitas.
- Apagar la página pública desde la consola (simular/publicar sí están; D-29 r18).
- Reservar o pagar en línea (§2.3).

## 11. Riesgos

| Riesgo | Mitigación |
|---|---|
| El texto de `reservas` o los precios «desde» contradicen la configuración de la app | El reporte de `landing load` muestra la regla real junto al texto; el editor futuro podrá derivar textos de la configuración |
| Un competidor sondea la ocupación día por día | Límite por IP (20/min y 200/día) y respuestas sin detalle; con muchas IPs se puede, pero la información es la misma que daría el salón por WhatsApp |
| Un evento `TIME_RANGE` largo deja el día en `parcial` aunque no quepa nada útil | Se responde «pregunta por otro horario»; el salón decide por WhatsApp |
| La página tarda con fotos grandes | Recodificación a 800/1600 WebP, carga diferida y caché inmutable |
| La lectura sin sesión se extiende a otras pantallas por imitación | D-31 la acota a estas tres rutas y una prueba de claves permitidas la vigila |

## Relación con otras entregas

| Entrega | Relación |
|---|---|
| 1.0.0 | Se hace después de publicarla. Una migración: MENOR. Si el importador sale antes, esta es la 1.2.0; si no, la 1.1.0. |
| Importador (D-30) | Independientes; no tocan los mismos archivos salvo `src/lib/authz.ts` (una acción cada uno) y `src/cli/index.ts`. |
| V8 onboarding | El landing no forma parte de «Primeros pasos» en esta entrega. |
| D-24 planes | Disponible en todos los planes; no consulta `currentPlan()`. |
| D-29 consola | No cambia. |
