# Consola: página pública (landing) — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: usa `superpowers:subagent-driven-development` (recomendado) o `superpowers:executing-plans` para ejecutar este plan tarea por tarea. Los pasos usan casillas (`- [ ]`). Lee primero `AGENTS.md`, el diseño y este plan.

**Goal:** Que el operador, desde la ficha de una instalación en la consola, descargue la plantilla de `contenido.json`, suba JSON y fotos a `/root/landing-work/<cliente>/`, simule y publique la página pública — sin Apagar en la UI.

**Architecture:**
- Carpeta de trabajo persistente en el VPS; al Simular/Publicar un script nuevo `landing-work-remote.sh` **copia** a una corrida y llama a `landing-remote.sh` (que sigue borrando solo la corrida).
- Multipart parseado a mano en la consola (sin npm). La app Next no cambia.
- Acciones `landing-simular` (trabajo directo dry-run) y `landing-publicar` (revisión con dry-run; Ejecutar = apply). Código de salida **3** (avisos) **sí** permite Ejecutar.

**Tech Stack:** Node ≥ 18 (`node:http`, `node:fs`, `node:test`); Bash + `lib/comun.sh`; sin dependencias npm nuevas; sin migración Prisma.

**Spec:** `docs/superpowers/specs/2026-11-12-consola-landing-design.md`. Consola base: `docs/superpowers/specs/2026-11-06-consola-operador-design.md`. Landing: `docs/superpowers/specs/2026-11-07-landing-design.md` §6. Producto: D-29 / D-31 en `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md`.

**Requisitos y criterios:** diseño §§1–7 y CA 1–7; amplía D-29 (r18); CA-24 (operación sin pasos manuales).

## Global Constraints

- **Predecesor:** `main` con página pública (D-31 / 1.1.0) y consola + `landing-remote.sh` desplegables con `subir-ops`.
- **Rama** desde `main` actualizado:

  ```bash
  git fetch origin && git worktree add .worktrees/consola-landing -b cursor/consola-landing origin/main
  ```

- **Sin cambios en la app** (Next, Prisma, `authz`). Solo `scripts/ops/` y docs.
- **Seguridad (consola §6):** todo `POST` con token + `Origin` propio; `Host` en lista cerrada; argumentos a `spawn` como arreglo; paths anclados a `cliente` validado (nunca del path del formulario); HTML escapado.
- **Multipart:** tope cuerpo **40 MiB**; foto ≤ **10 MiB**; JSON ≤ **1 MiB**; sin HEIC/HEIF por extensión; máx. **40** archivos en `fotos/`.
- **Español** en UI y bitácoras. Un commit por tarea: `feat|test|docs(consola|ops|spec): …`.
- **VPS / `subir-ops`:** solo con OK del usuario en el momento (Task 7).
- No tocar `../crmsalones` ni `../villanovenasur`.

## File Map

| Archivo | Cambio | Task |
|---|---|---|
| Spec producto, `docs/decisions.md`, diseño consola, diseño landing §6.1 | Parche r18 / D-29; anotar consola | 1 |
| `scripts/ops/consola/plantilla-landing-contenido.json` | Copia del fixture | 1 |
| `scripts/ops/consola-plantilla.test.mjs` | Hash plantilla = fixture | 1 |
| `scripts/ops/consola/landing-work.mjs` | Rutas, saneo, leer/escribir work, copiar a corrida | 2 |
| `scripts/ops/consola-landing-work.test.mjs` | Pruebas | 2 |
| `scripts/ops/consola/multipart.mjs` | Parseo multipart | 3 |
| `scripts/ops/consola/servidor.mjs`, `config.mjs` | Cuerpo urlencoded/multipart; rutas plantilla/subidas | 3 |
| `scripts/ops/consola-multipart.test.mjs`, `consola-servidor.test.mjs` | Pruebas | 3 |
| `scripts/ops/landing-work-remote.sh` | Copia work → corrida → `landing-remote` | 4 |
| `scripts/ops/tests/landing-work-remote.test.sh` | Suite shell | 4 |
| `scripts/ops/consola/acciones.mjs`, `paginas.mjs`, `metricas.mjs`, `servidor.mjs` | Acciones + UI + status | 5 |
| `docs/tecnica/operacion.md`, `pagina-publica.md`, master plan, CHANGELOG | Docs de área | 6 |
| VPS | `subir-ops` + puerta manual | 7 |

---

### Task 1: Parche al spec (r18) y plantilla en ops

**Requisitos:** diseño §2.2, §6.1; CA-7.

**Files:**
- Modify: `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` (D-29, §10, historial → **r18**)
- Modify: `docs/decisions.md` (fila D-29)
- Modify: `docs/superpowers/specs/2026-11-06-consola-operador-design.md` (tabla §3 + «Parche 3» + quitar carga de fuera de alcance si aplica)
- Modify: `docs/superpowers/specs/2026-11-07-landing-design.md` §6.1 punto 5 (la consola ya opera simular/publicar)
- Modify: `docs/superpowers/specs/2026-11-12-consola-landing-design.md` (enlace al plan como escrito)
- Create: `scripts/ops/consola/plantilla-landing-contenido.json`
- Create: `scripts/ops/consola-plantilla.test.mjs`

**Interfaces:**
- Produce: plantilla en `scripts/ops/consola/plantilla-landing-contenido.json` (bytes = fixture)

- [ ] **Step 1: Parche de producto (con el texto aprobado en el diseño §6.1)**

  En D-29 (§1.3), tras la baja, agregar que la consola también simula y publica la página pública desde `/root/landing-work/<cliente>/` vía `landing-remote.sh` (Apagar sigue fuera de la consola). En §10 viñeta Consola, agregar `landing-work-remote.sh` / carpeta de trabajo. Historial **r18** (2026-11-12). Actualizar `Estado:` a r18. Fila D-29 en `docs/decisions.md` al día.

- [ ] **Step 2: Diseño consola + landing**

  En el diseño de consola: fila en la tabla de acciones (Simular/Publicar landing); sección «Parche 3» apuntando a `2026-11-12-consola-landing-design.md`; criterios nuevos 13–15 alineados al diseño landing-consola CA 1–4. En landing-design §6.1.5: sustituir «si la consola lo mostrara algún día» por el flujo de consola (simular/publicar; Apagar por CLI).

- [ ] **Step 3: Plantilla**

  Copiar `tests/fixtures/landing/contenido.json` → `scripts/ops/consola/plantilla-landing-contenido.json` (mismo contenido).

- [ ] **Step 4: Prueba**

```js
// scripts/ops/consola-plantilla.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const aquí = dirname(fileURLToPath(import.meta.url))
const hash = (p) => createHash('sha256').update(readFileSync(p)).digest('hex')

test('plantilla ops = fixture landing', () => {
  const a = join(aquí, 'consola/plantilla-landing-contenido.json')
  const b = join(aquí, '../../tests/fixtures/landing/contenido.json')
  assert.equal(hash(a), hash(b))
})
```

- [ ] **Step 5:** `node --test scripts/ops/consola-plantilla.test.mjs` verde; `pnpm docs:check` verde.

- [ ] **Step 6:** commit `docs(spec): consola opera landing (D-29, r18)`.

---

### Task 2: `landing-work.mjs` (carpeta de trabajo)

**Requisitos:** diseño §2.1, §3; CA-1, CA-5 (path).

**Files:**
- Create: `scripts/ops/consola/landing-work.mjs`
- Create: `scripts/ops/consola-landing-work.test.mjs`
- Modify: `scripts/ops/consola/config.mjs` (`landingWork`, `landingRoot`)

**Interfaces:**
- Produce:
  - `export function nombreFotoSeguro(nombre): string | null`
  - `export function dirTrabajo(raizWork, cliente): string` — lanza si `errorCliente(cliente)`
  - `export function asegurarTrabajo(raizWork, cliente): { dir, fotos }`
  - `export function estadoTrabajo(raizWork, cliente): { tieneJson, jsonBytes?, jsonMtimeMs?, fotos: string[] }`
  - `export function escribirContenidoJson(raizWork, cliente, buf: Buffer): void` — parse JSON UTF-8, ≤ 1 MiB
  - `export function escribirFotos(raizWork, cliente, archivos: { nombre: string, cuerpo: Buffer }[]): void` — valida todo el lote primero; si uno falla, no escribe ninguno
  - `export function prepararCorrida({ raizWork, raizLanding, cliente, ahora = Date }): string` — devuelve `corrida` (`YYYYMMDDTHHMMSSZ`), crea dirs 0700, copia archivos regulares (rechaza symlink en origen)

- [ ] **Step 1: Pruebas primero** en `consola-landing-work.test.mjs` (tmp):

  1. `nombreFotoSeguro('a.jpg')` → `'a.jpg'`; `'../x.jpg'` → `null`; `.hidden` → `null`; `x.heic` → `null`; `foto 1.jpg` → `null`; 121 chars → `null`.
  2. `escribirContenidoJson` con `{ok:1}` deja el archivo; con `not-json` lanza; con buffer > 1 MiB lanza.
  3. `escribirFotos` reemplaza mismo nombre; rechaza si tras el lote habría > 40 fotos; rechaza archivo > 10 MiB.
  4. `prepararCorrida` deja `contenido.json` + `fotos/a.jpg` en `raizLanding/cliente/corrida/` y **no** borra el work; si `fotos/link` es symlink, lanza.
  5. Cliente inválido (`Staging`) lanza / no escribe fuera del tmp.

- [ ] **Step 2: Implementar** `landing-work.mjs` importando `errorCliente` desde `acciones.mjs`.

  `config.mjs` agrega:
  ```js
  landingWork: env.LANDING_WORK_ROOT ?? '/root/landing-work',
  landingRoot: env.LANDING_ROOT ?? '/root/landing',
  ```

- [ ] **Step 3:** `node --test scripts/ops/consola-landing-work.test.mjs` verde.

- [ ] **Step 4:** commit `feat(consola): carpeta de trabajo de landing`.

---

### Task 3: Multipart, plantilla GET y subidas

**Requisitos:** diseño §1, §2.2, §3; CA-1, CA-5.

**Files:**
- Create: `scripts/ops/consola/multipart.mjs`
- Create: `scripts/ops/consola-multipart.test.mjs`
- Modify: `scripts/ops/consola/servidor.mjs`
- Modify: `scripts/ops/consola-servidor.test.mjs`

**Interfaces:**
- Produce: `export function parseMultipart(buf: Buffer, boundary: string, { maxBytes }): { fields: Record<string,string>, files: { field, filename, data: Buffer }[] }`
- Consumes: `landing-work.*`, `cfg.landingWork`, token/Origin existentes

- [ ] **Step 1: Pruebas multipart**

  Construir a mano un body `multipart/form-data` con `token=…`, `cliente=c1`, un file `contenido` / `fotos`. Casos: parse OK; body > 40 MiB → error; boundary ausente → error.

- [ ] **Step 2: Implementar** `multipart.mjs` (sin npm). Solo partes `Content-Disposition: form-data`.

- [ ] **Step 3: `leerCuerpo` en servidor**

  - Si `content-type` es `application/x-www-form-urlencoded`: tope **64 KiB** (como hoy) → `URLSearchParams`.
  - Si es `multipart/form-data`: tope **40 MiB** → `parseMultipart`; devolver objeto con `.get(k)` para campos y `.files` arreglo (o estructura clara que `plano`/`handlers` usen).
  - Otro tipo → 415.

- [ ] **Step 4: Rutas**

  - `GET /landing/plantilla` → bytes de `join(cfg.ops, 'consola/plantilla-landing-contenido.json')` con `Content-Type: application/json` y `Content-Disposition: attachment; filename="contenido.json"`. Host permitido; sin token (túnel).
  - `POST /landing/:cliente/contenido` — multipart, campo archivo `contenido`; escribe JSON; 303 a `/`.
  - `POST /landing/:cliente/fotos` — uno o más archivos campo `fotos`; escribe; 303 a `/`.
  - Cliente de la URL debe pasar `errorCliente` y existir en `metricas.ultima().instalaciones` (o `dirDe`); no confiar solo en el path.

- [ ] **Step 5: Pruebas servidor** (dobles tmp `LANDING_WORK_ROOT`):

  - GET plantilla 200 y cuerpo = fixture.
  - POST contenido sin token / sin Origin → 403 y no escribe.
  - POST contenido OK → archivo en work; JSON inválido → 400.
  - POST fotos OK; nombre `../x.jpg` → 400.

- [ ] **Step 6:** `node --test scripts/ops/consola-multipart.test.mjs scripts/ops/consola-servidor.test.mjs` verde.

- [ ] **Step 7:** commit `feat(consola): subir contenido y fotos de landing`.

---

### Task 4: `landing-work-remote.sh`

**Requisitos:** diseño §4.1; CA-2, CA-6.

**Files:**
- Create: `scripts/ops/landing-work-remote.sh`
- Create: `scripts/ops/tests/landing-work-remote.test.sh`
- Modify: `scripts/ops/tests/run.sh` si hace falta registrar el test (si auto-descubre `*.test.sh`, no tocar)

**Interfaces:**
- Produce: `landing-work-remote.sh <cliente> <dry-run|apply> <operador>`
- Consumes: `LANDING_WORK_ROOT` (default `/root/landing-work`), `LANDING_ROOT`, `landing-remote.sh`, `dir_de` / `validar_cliente`

- [ ] **Step 1: Pruebas primero** (tmp como `CITAAGIL_ROOT` / `LANDING_*`, doble de `landing-remote.sh` que anota args y sale 0):

  1. Uso incompleto → 2.
  2. Cliente inválido → 2.
  3. Sin `contenido.json` en work → sale **1**, sin llamar al remote.
  4. Con work válido: crea corrida `YYYYMMDDTHHMMSSZ`, copia json+fotos, llama `landing-remote.sh <cliente> <corrida> dry-run <operador>`, work **sigue** intacto.
  5. Modo `apply` pasa `apply` al remote.
  6. Si el work tiene un symlink en `fotos/`, sale **1** y no llama al remote.

- [ ] **Step 2: Implementar** el script:

  ```bash
  # Uso: landing-work-remote.sh <instalacion> <dry-run|apply> <operador>
  # Copia /root/landing-work/<inst>/ a una corrida y ejecuta landing-remote.sh.
  ```

  Orden: validar args → `dir_de "$INST"` (debe existir la instalación) → exigir `$WORK/contenido.json` → `CORRIDA=$(date -u +%Y%m%dT%H%M%SZ)` → `install -d -m 700` → copiar con `cp -a` **después** de comprobar que no hay symlinks (`find … -type l`) → `exec` o llamar `"$OPS/landing-remote.sh" "$INST" "$CORRIDA" "$MODO" "$OPERADOR"`.

  Salida: propagar el código de `landing-remote` (0 / 1 / 2 / 3); **2** uso; **1** sin contenido, symlink o fallo al copiar.

- [ ] **Step 3:** `bash scripts/ops/tests/run.sh` verde (incluye el test nuevo); `shellcheck scripts/ops/landing-work-remote.sh`.

- [ ] **Step 4:** commit `feat(ops): landing-work-remote copia work y llama landing-remote`.

---

### Task 5: Acciones, UI, métrica `landing status`, revisión código 3

**Requisitos:** diseño §2.3, §4–5; CA-2, CA-3, CA-4.

**Files:**
- Modify: `scripts/ops/consola/acciones.mjs`
- Modify: `scripts/ops/consola/paginas.mjs`
- Modify: `scripts/ops/consola/servidor.mjs`
- Modify: `scripts/ops/consola/metricas.mjs` (+ fila)
- Modify: `scripts/ops/consola-acciones.test.mjs`, `consola-servidor.test.mjs` (y métricas si hay test)

**Interfaces:**
- Consumes: `landing-work-remote.sh`, `estadoTrabajo`, plantilla GET ya hecha
- Produce: acciones `landing-simular`, `landing-publicar`, `landing-publicar-simular` (solo interna vía `/revisar`)

- [ ] **Step 1: Pruebas acciones**

  - `armar('landing-simular', { cliente: 'c1' }, ctx)` → un paso `landing-work-remote.sh` args `['c1','dry-run','consola']`; cliente inexistente → error.
  - `armar('landing-publicar', …)` → args `apply`.
  - `significado` de `landing-work-remote.sh`: `0` → `lista`, `1` → `error de contenido o candado`, `2` → `uso`, `3` → `lista con avisos` (mismos códigos que `cli landing load`).

- [ ] **Step 2: Implementar `armar`**

  ```js
  if (accion === 'landing-simular' || accion === 'landing-publicar' || accion === 'landing-publicar-simular') {
    const cliente = campo(campos, 'cliente')
    if (!CLIENTE.test(cliente) || !dirDe(ctx, cliente)) return mal(`no existe la instalación «${cliente}»`)
    const modo =
      accion === 'landing-publicar' ? 'apply' : 'dry-run'
    return {
      ok: true,
      cliente,
      pasos: [{
        script: s('landing-work-remote.sh'),
        args: [cliente, modo, 'consola'],
        largo: true,
        secreto: false,
      }],
    }
  }
  ```

  `SIGNIFICADOS` para `landing-work-remote.sh` (y si el code lo propaga, mismos números que landing-remote: 0, 1, 2, 3).

- [ ] **Step 3: Servidor**

  - `revisar`: si `accion === 'landing-publicar'`, simular con `landing-publicar-simular` (igual que alta/baja).
  - `ejecutar`: **permitir** `landing-simular` (lanzar dry-run como trabajo). Seguir rechazando `alta-simular`, `baja-simular`, `landing-publicar-simular`.
  - `CAMPOS.landing-simular = ['cliente']`, `CAMPOS['landing-publicar'] = ['cliente']`.
  - Reintento: `REINTENTABLES` incluye `landing-publicar` (vía `/revisar`) y `landing-simular` (vía `/ejecutar` con los mismos ocultos — ajustar `paginas.trabajo` para que `landing-simular` no vaya a `/revisar`).

- [ ] **Step 4: `paginas.revision` — código 3**

  Hoy cualquier `simulacion.code !== 0` oculta Ejecutar. Cambiar a:

  ```js
  const simBloquea =
    simulacion &&
    !(
      simulacion.code === 0 ||
      (accion === 'landing-publicar' && simulacion.code === 3)
    )
  ```

  Si `landing-publicar` y `code === 3`, mostrar aviso («hay avisos; puedes publicar») **y** el botón Ejecutar.

  Prueba servidor: dry-run doble sale 3 → HTML tiene «Ejecutar»; sale 1 → no tiene «Ejecutar».

- [ ] **Step 5: UI en ficha** (`accionesDe` o bloque nuevo `landingDe`)

  Por instalación (incl. staging si está en la lista):

  - Estado work: `estadoTrabajo(cfg.landingWork, etiqueta)` — «contenido.json: sí/no», lista de fotos.
  - Estado publicado: de la fila de métricas `landing` si existe (`publicado`, `actualizado`); si no, «—».
  - Enlace/form GET no: enlace `<a href="/landing/plantilla">Descargar plantilla</a>`.
  - Form multipart subir contenido → `POST /landing/<cliente>/contenido` (`enctype="multipart/form-data"`, token, `input type=file name=contenido accept=.json,application/json`).
  - Form multipart fotos → `…/fotos`, `name=fotos` `multiple`.
  - Form Simular → `POST /ejecutar` `accion=landing-simular` `cliente=…` (disabled copy si `enCurso`).
  - Form Publicar → `POST /revisar` `accion=landing-publicar`.
  - **Sin** Apagar.
  - `NOMBRE_ACCION`: `landing-simular: 'Simular página pública'`, `landing-publicar: 'Publicar página pública'`.

- [ ] **Step 6: Métricas `landing status`**

  En `recolectar`, además de `check`/`stats`, una fuente:

  ```bash
  # pnpm -s cli landing status   (imprime JSON; sin --json)
  source "$1/lib/comun.sh"; cd "$2" && dc exec -T web sh -c 'pnpm -s cli landing status'
  ```

  Parsear JSON; si falla → `landing: { error: 'sin dato' }`. En `filaDe`, exponer `landing` resumido (`publicado`, `actualizado` o null). No tumbar la fila.

- [ ] **Step 7:** `node --test scripts/ops/*.test.mjs` verde; `pnpm lint` / prettier sobre `scripts/ops/consola` si el repo lo exige en ops.

- [ ] **Step 8:** commit `feat(consola): simular y publicar landing desde la ficha`.

---

### Task 6: Documentación de operación y master plan

**Requisitos:** diseño §6.2; playbook «Documentar una entrega».

**Files:**
- Modify: `docs/tecnica/operacion.md` (sección página pública + consola: sí lanza simular/publicar; Apagar por CLI; carpeta `/root/landing-work`)
- Modify: `docs/tecnica/pagina-publica.md` (quitar «la consola no los lanza»)
- Modify: `docs/superpowers/plans/2026-10-12-cita-agil-master-plan.md` (fila «Consola: landing»)
- Modify: `CHANGELOG.md` (entrada bajo Unreleased o la versión de ops que corresponda)
- Modify: `docs/status.md` solo si el coordinador cierra la entrega en esta sesión (si el ejecutor es subagente, **no** tocar status — lo hace el coordinador)

- [ ] **Step 1:** Reescribir el párrafo que dice que D-29 no cubre la carga: la consola opera Simular/Publicar; `landing.sh` Mac sigue; Apagar solo CLI.

- [ ] **Step 2:** Documentar rutas work, plantilla, botones, dry-run con código 3.

- [ ] **Step 3:** `pnpm docs:check` verde.

- [ ] **Step 4:** commit `docs(ops): landing desde la consola`.

---

### Task 7: Despliegue y puerta en el VPS (con OK del usuario)

**Requisitos:** diseño §7 puerta; CA-1–4, CA-7.

- [ ] **Step 1:** Pedir OK al usuario. Luego:

  ```bash
  scripts/ops/subir-ops.sh --host lebytek-vps
  ```

- [ ] **Step 2:** Con túnel `ssh -L 3099:127.0.0.1:3099 lebytek-vps`, en una instalación de ensayo que ya tenga salones y versión con landing:

  1. Descargar plantilla, editar nombres de salón reales, subir JSON + ≥1 foto JPEG de prueba.
  2. Simular → trabajo con reporte; work intacto en `/root/landing-work/<cliente>/`.
  3. Publicar → revisión dry-run → Ejecutar → `/` público muestra contenido.
  4. Confirmar que **no** hay botón Apagar.

- [ ] **Step 3:** Anotar resultado al coordinador (no marcar la entrega terminada en status si eres subagente).

---

## Verificación de cierre (coordinador)

```bash
node --test scripts/ops/*.test.mjs
bash scripts/ops/tests/run.sh   # o pnpm test:ops
pnpm docs:check
```

Distinguir **implementado** vs **verificado en VPS** (Task 7).
