# Consola: página pública (landing) — diseño

> **For agentic workers:** ampliación de D-29. El operador arma y publica la página pública de una instalación desde la consola, sin `landing.sh` desde la Mac. Aprobado en chat el 2026-11-12 (carpeta de trabajo en el VPS, plantilla = fixture, Simular + Publicar sin Apagar, Publicar solo tras dry-run en revisión). Spec de producto: `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` §1.3 (D-29, D-31) y §10. Consola base: `docs/superpowers/specs/2026-11-06-consola-operador-design.md`. Landing: `docs/superpowers/specs/2026-11-07-landing-design.md` §6. Plan: `docs/superpowers/plans/2026-11-12-consola-landing-implementation.md`.

**Goal:** que, en la ficha de cada instalación, el operador descargue la plantilla de `contenido.json`, suba el JSON y las fotos a una carpeta de trabajo en el VPS, simule la carga y publique — reutilizando `landing-remote.sh`, sin Apagar en la UI.

**Architecture:** la consola mantiene `/root/landing-work/<cliente>/` (`contenido.json` + `fotos/`). Simular y Publicar **copian** esa carpeta a una corrida nueva bajo `/root/landing/<cliente>/<corrida>/` y lanzan `landing-remote.sh` (dry-run o apply) como trabajo de consola. `landing-remote` sigue borrando solo la corrida al terminar; la carpeta de trabajo permanece. No se reimplementa la validación Zod ni el CLI: manda el script y `pnpm cli landing load`.

## Decisiones (usuario, 2026-11-12)

| Pregunta | Respuesta |
|---|---|
| ¿Dónde vive el contenido antes de publicar? | Carpeta de trabajo en el **VPS**: `/root/landing-work/<cliente>/`. |
| ¿Plantilla? | El fixture `tests/fixtures/landing/contenido.json`; en el VPS se sirve una copia desplegada con ops (ver §2). |
| ¿Acciones en UI? | Solo **Simular** y **Publicar**. Sin Apagar (sigue por CLI/`landing.sh` / `landing-remote`). |
| ¿Publicar? | Pantalla de revisión con dry-run obligatorio; solo si OK, **Ejecutar** → apply. |
| ¿Simular? | Directo (trabajo de consola dry-run); no habilita por sí solo el Ejecutar de Publicar. |
| ¿Fotos en UI? | Listar nombres y reemplazar al subir el mismo nombre. Sin borrar en esta entrega. |

## 1. Forma

- Sigue siendo el mismo programa Node sin dependencias (`scripts/ops/consola.*`), sin JavaScript en el navegador, mismo token + Origin/Host (diseño de consola §6).
- **Primera vez con multipart:** los formularios de subida usan `enctype="multipart/form-data"`. El servidor parsea multipart a mano (sin librería npm); el token sigue en un campo del formulario; Origin y Host se exigen igual.
- La app del cliente **no cambia**. No hay rutas nuevas en Next ni acciones nuevas en `authz`.
- `landing.sh` desde la Mac **sigue válido**; esta entrega no lo depreca. La consola es el camino habitual cuando el operador ya está en el túnel.

## 2. Carpeta de trabajo y plantilla

### 2.1 Rutas

| Ruta | Rol |
|---|---|
| `/root/landing-work/<cliente>/` | Persistente. Modo `0700`, solo root. |
| `…/contenido.json` | Texto UTF-8. |
| `…/fotos/` | Archivos de foto (nombres saneados). |
| `/root/landing/<cliente>/<corrida>/` | Copia temporal para `landing-remote`; se borra al terminar (igual que hoy). |

`<cliente>` es la etiqueta de la instalación (misma regla que `validar_cliente` / lista de la consola). Nunca se toma un path del formulario: solo el nombre de cliente validado.

Al primer acceso a la sección (o al subir), si falta la carpeta se crea con `mkdir -p` y `fotos/`. **No** se escribe sola la plantilla en disco: el operador la descarga y la sube (o la edita fuera y la sube).

### 2.2 Plantilla descargable

`subir-ops.sh` solo lleva `scripts/ops` (y el compose): **no** lleva `tests/fixtures`. Por eso la consola sirve:

- Archivo en el repo: `scripts/ops/consola/plantilla-landing-contenido.json`
- Contenido **idéntico** a `tests/fixtures/landing/contenido.json`
- Prueba de ops: ambos archivos coinciden byte a byte (o por hash)

GET autenticado solo por el túnel (como el resto de la página): p. ej. `/landing/plantilla` → `Content-Disposition: attachment; filename="contenido.json"`.

### 2.3 Estado en pantalla

En la ficha de cada instalación (no staging obligatorio: todas las de la lista, staging incluido si está):

- Si hay `contenido.json`: sí/no; tamaño o fecha de modificación.
- Lista de nombres en `fotos/` (sin miniatura).
- Si la versión de la instalación trae `cli landing status`: `publicado`, `actualizado`, conteos (mismo patrón que `cli stats`: si falla o no existe, «—»).
- Botones: Descargar plantilla · Subir `contenido.json` · Subir fotos · Simular · Publicar.

## 3. Subidas

### 3.1 `contenido.json`

- Un solo archivo por POST; reemplaza el existente.
- Validación en consola: UTF-8, parseable como JSON, tamaño ≤ 1 MiB. No se exige el esquema Zod aquí.
- Si el parseo falla → 400 y no se escribe.

### 3.2 Fotos

- Uno o varios archivos en el mismo POST hacia `fotos/`.
- Nombre final = basename saneado: solo `[a-zA-Z0-9._-]`, longitud 1–120, sin empezar por `.`. Si el nombre original no cuadra, se rechaza ese archivo (400 con el nombre).
- Tope por archivo: **10 MiB** (mismo techo que landing §2.3). Tope del cuerpo multipart: **40 MiB**.
- Extensión sugerida `.jpg` / `.jpeg` / `.png` / `.webp`; la magia real la valida `landing load` al simular/aplicar. La consola no abre HEIC a propósito: si el nombre termina en `.heic`/`.heif`, rechaza.
- Mismo nombre → reemplaza. Sin botón borrar en esta entrega.
- Máximo **40** archivos en `fotos/` tras la subida (carrusel+galería del esquema caben; evita basura). Si al sumar se pasa, 400 sin escribir ninguno de ese POST.

### 3.3 Seguridad de path

- Toda escritura bajo `/root/landing-work/<cliente>/` resuelto con `path.resolve` y comprobación de prefijo.
- Sin symlinks controlados por el cliente: al copiar a la corrida se usa copia de archivos regulares (`cp -a` o equivalente Node que no siga symlinks fuera del árbol), o se rechaza si `fotos/` contiene un symlink.

## 4. Simular y Publicar

Reglas comunes de la consola (§3 del diseño base): un trabajo a la vez, bitácora en `/var/log/citaagil/consola/`, `OPERATOR=consola`, argumentos como arreglo a `spawn`, tope 30 min sin matar el proceso.

### 4.1 Preparar corrida

Antes de dry-run o apply:

1. Exigir que exista `/root/landing-work/<cliente>/contenido.json`.
2. `CORRIDA=$(date -u +%Y%m%dT%H%M%SZ)` (misma forma que `landing.sh`).
3. Crear `/root/landing/<cliente>/<corrida>/` en `0700` y copiar ahí el contenido de la carpeta de trabajo (json + `fotos/`).
4. Invocar:
   ```text
   landing-remote.sh <cliente> <corrida> <dry-run|apply> consola
   ```
5. El `trap` de `landing-remote` borra la corrida. La carpeta de trabajo **no** se toca.

### 4.2 Simular

- POST → lanza trabajo con un solo paso: `landing-remote` en `dry-run` (tras preparar corrida en el mismo proceso del trabajo, o un paso previo de copia + el remote).
- No pasa por pantalla de revisión.
- La bitácora / página del trabajo muestra la salida (reporte JSON del CLI).
- Códigos: los de `landing-remote` / `landing load` (0, 1, 2, 3 con avisos).

### 4.3 Publicar

1. POST «Publicar» → pantalla de **revisión**.
2. En revisión: se prepara corrida y se corre **dry-run síncrono** en la petición `/revisar` (mismo patrón que el alta) y se muestra la salida.
3. Si el dry-run sale distinto de 0 y 3: no hay botón Ejecutar; se muestra el error. Código **3** (avisos) sí permite Ejecutar: el operador ya vio los avisos.
4. «Ejecutar» vuelve a validar, prepara **otra** corrida nueva y lanza trabajo `apply`.
5. Sin confirmación escrita del nombre (no es destructivo como la baja).

### 4.4 Fuera de UI

- **Apagar** (`unpublish`): solo CLI. La consola no ofrece el botón.
- Reintentar un trabajo `landing-simular` / `landing-publicar` fallido: mismos datos (cliente); vuelve a copiar desde la carpeta de trabajo actual (no desde un snapshot viejo). Si se quiere el comportamiento de «reintentar», entra con el mecanismo ya existente de `<id>.datos.json` guardando `{ accion, cliente }`.

## 5. Acciones nuevas (tabla)

| Acción | Script | Revisión |
|---|---|---|
| `landing-simular` | copia work → corrida; `landing-remote.sh … dry-run consola` | No (directo) |
| `landing-publicar` | en revisión: dry-run; al Ejecutar: copia + `… apply consola` | Sí, dry-run obligatorio |

Etiquetas en UI: «Simular» y «Publicar». Acciones internas: exactamente `landing-simular` y `landing-publicar`.

## 6. Documentación y parche al spec

### 6.1 Parche al spec de producto (nueva revisión)

1. **D-29 (§1.3):** tras «baja…», agregar que también opera la **página pública** (simular y publicar) desde la carpeta de trabajo en el VPS vía `landing-remote.sh`; Apagar sigue fuera de la consola.
2. **§10, viñeta Consola:** agregar `landing-remote.sh` (dry-run/apply desde `/root/landing-work/<cliente>/`).
3. **Historial** + fila D-29 en `docs/decisions.md` al día.
4. **Diseño de consola** (`2026-11-06-…`): en «Fuera de alcance» o en la tabla de acciones, anotar este parche 3 (landing) y quitar la idea de que D-29 no cubre la carga.
5. **`docs/tecnica/operacion.md` y `pagina-publica.md`:** la consola **sí** lanza simular/publicar; Apagar y el flujo Mac con `landing.sh` siguen documentados.

### 6.2 Docs de área

Actualizar según playbook al cerrar la entrega: `docs/tecnica/operacion.md`, `docs/tecnica/pagina-publica.md`, y si aplica una línea en el diseño de landing §6.1 punto 5 («si la consola lo mostrara» → ya lo hace).

## 7. Pruebas

- Unitarias ops (`node --test` / `pnpm test:ops`):
  - saneo de nombres de foto (acepta / rechaza);
  - path no sale de `/root/landing-work/<cliente>`;
  - JSON inválido no se escribe;
  - plantilla en ops = fixture de tests;
  - armar pasos de `landing-simular` / `landing-publicar` (script + args);
  - servidor: multipart con token+Origin OK; sin token/Origin → 403; Publicar sin dry-run OK no ejecuta apply; un trabajo a la vez.
- Shell existente de `landing-remote` no se rompe (sigue borando solo la corrida).
- Puerta en VPS (con OK del usuario): subir plantilla editada + una foto de prueba en una instalación de ensayo, Simular, Publicar, ver `/` público; confirmar que Apagar no está en la UI.

## Criterios de aceptación

1. Desde la ficha, se descarga la plantilla y se sube `contenido.json` y fotos a `/root/landing-work/<cliente>/`.
2. Simular corre `landing-remote` dry-run sobre una **copia** en corrida y deja intacta la carpeta de trabajo.
3. Publicar exige revisión con dry-run; solo entonces Ejecutar hace apply.
4. No hay control de Apagar en la consola.
5. POST de subida o acción sin token/Origin/Host válido → 403; path traversal en nombres → 400.
6. `landing.sh` desde la Mac sigue funcionando sin cambios obligatorios.
7. Tras `subir-ops`, la plantilla está disponible en el VPS sin copiar `tests/` a mano.

## Fuera de alcance

- Apagar desde la consola.
- Borrar fotos desde la UI.
- Editor visual del JSON / WYSIWYG.
- Edición de landing por el Propietario en la app (sigue en el diseño de landing como futuro).
- Cambiar `landing-remote.sh` para apuntar directo a la carpeta de trabajo (se mantiene el modelo corrida + borrado).
- Multiusuario de consola, acceso desde internet.

## Relación con otras entregas

- **Requiere:** página pública en la imagen de la instalación (1.1.0 / D-31) y consola + `landing-remote.sh` desplegados con `subir-ops`.
- **No toca** schema Prisma ni la app.
- **Semver / release:** solo scripts de ops → se despliega con `subir-ops.sh`; no exige tag de app nueva si la instalación ya corre landing.
