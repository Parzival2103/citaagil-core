# Consola: importar datos del sistema anterior — plan de implementación

> **Para agentes:** SUB-SKILL REQUERIDO: usa `superpowers:subagent-driven-development` (recomendado) o `superpowers:executing-plans` para ejecutar este plan tarea por tarea. Los pasos usan casillas (`- [ ]`). Antes de empezar, lee `AGENTS.md`, el diseño y este plan.

**Objetivo:** que el operador, desde la ficha de una instalación en la consola:
1. suba un volcado `.sql` con su receta, o los CSV canónicos con su `mapa.json`;
2. ajuste el mapa;
3. simule;
4. cargue, solo con una simulación vigente de esos mismos archivos y con confirmación escrita.

Además, que pueda pedir una revisión por IA desde la Mac con `/revisar-importacion`.

**Arquitectura:**
- Carpeta de trabajo `/root/import-work/<cliente>/`, con `origen.sql`, `csv/`, `receta` y `simulacion.json`.
- Un script nuevo, `import-work-remote.sh`, con cuatro modos:
  - `convertir`: llama a `sql-a-csv.sh`, que ahora viaja al VPS;
  - `dry-run` y `apply`: copian `csv/` a una corrida y llaman a `importar-remote.sh`, con la huella sha256 como guardia;
  - `contexto`: arma el paquete sin datos personales para la IA.
- Purga diaria por cron a los 7 días.
- La consola solo guarda archivos, lanza trabajos y muestra conteos.
- La app, la CLI y el esquema no cambian.

**Tecnología:** Node ≥ 18 sin dependencias (`node:http`, `node:fs`, `node:test`); Bash con `lib/comun.sh`; Docker en el VPS (`mariadb:11.4.4` desechable, `docker compose exec db psql`). Sin npm nuevo y sin migración.

**Spec:** `docs/superpowers/specs/2026-11-14-consola-importador-design.md`. También se leen:
- Consola base: `docs/superpowers/specs/2026-11-06-consola-operador-design.md`.
- Patrón que se copia: `docs/superpowers/specs/2026-11-12-consola-landing-design.md`.
- Importador: `docs/superpowers/specs/2026-11-07-importador-design.md` §1, §3, §4, §5.6 y §6.
- Producto: D-29 y D-30 en `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md`.

**Requisitos y criterios:** diseño §§1–11 y CA 1–9. Amplía D-29 (r19). Relacionados: R-17 y CA-28 (importador) y CA-24 (operación sin pasos manuales).

## Restricciones globales

- **Predecesor:** `main` con el importador (D-30, 1.1.0) y la consola con multipart (parche 3, 1.1.1). Este spec y este plan tienen que estar en `main` antes de ejecutar.
- **Rama**, desde `main` actualizado:

  ```bash
  git fetch origin && git worktree add .worktrees/consola-importador-impl -b cursor/consola-importador origin/main
  ```

- **Sin cambios en la app** (Next, Prisma, `authz`, `src/`). Solo `scripts/ops/`, `scripts/import/sql-a-csv.sh` (cabecera), `.claude/skills/` y docs.
- **Seguridad de la consola (diseño base §6):**
  - todo `POST` lleva token y `Origin` propio, y `Host` va en lista cerrada;
  - los argumentos a `spawn` van como arreglo;
  - las rutas se anclan al `cliente` de la lista, nunca a una ruta del formulario;
  - todo HTML va escapado con `esc`.
- **Privacidad (diseño §8 y §11.1):**
  - la consola nunca pinta el contenido de un CSV ni del `.sql`;
  - ningún CSV ni el `.sql` se pueden descargar;
  - el paquete `contexto` solo lleva la lista cerrada de columnas de §11.1.
- **Topes:**
  - el multipart sigue en 40 MiB;
  - `mapa.json` hasta 1 MiB;
  - en el paquete, hasta 50 valores por columna y 60 caracteres por valor;
  - en la bitácora, hasta 200 incidencias.
- **Nombres exactos:**
  - acciones `import-convertir`, `import-simular` e `import-cargar`;
  - etiquetas «Convertir», «Simular» y «Cargar»;
  - scripts `import-work-remote.sh` e `import-work-purga.sh`;
  - módulos `scripts/ops/import-resumen.mjs`, `scripts/ops/import-contexto.mjs` y `scripts/ops/consola/import-work.mjs`.
- **Rutas en el VPS:** `IMPORT_WORK_ROOT` (por omisión `/root/import-work`) e `IMPORT_ROOT` (por omisión `/root/importaciones`, la misma variable de `importar-remote.sh`). Las recetas están en `<ops>/../import/recetas`, es decir `/opt/citaagil/ops/scripts/import/recetas`.
- **Shell compatible con busybox** (las pruebas corren en `bash:5`, que es alpine):
  - nada de `find -printf`, `date -d "8 days ago"` ni `node` dentro de los scripts de shell (salvo la llamada a `import-contexto.mjs` en `contexto`, que la prueba reemplaza por un doble);
  - `sha256sum`, `sort -z`, `xargs -0`, `stat -c` y `install -d -m` sí se pueden usar.
- **Formato:** `node_modules/.bin/prettier --write` sobre cada `.mjs` y `.md` que toques. `shellcheck` limpio en cada `.sh` nuevo, porque CI lo corre sobre `scripts/ops/*.sh` y `scripts/ops/tests/*.sh`.
- **Español** en la interfaz, las bitácoras y los mensajes de error.
- **Commits:** uno por tarea, con mensajes `feat|test|docs(consola|ops|import|agent|spec): …`.
- **VPS:** `subir-ops.sh` y la puerta solo con el OK del usuario en ese momento (Task 9).
- No tocar `../crmsalones` ni `../villanovenasur`.
- `pnpm` puede no estar en el PATH. En ese caso usa `node_modules/.bin/*` y `node scripts/docs/check.mjs` (ver `docs/agent/playbook.md`).

## Mapa de archivos

| Archivo | Cambio | Task |
|---|---|---|
| `scripts/ops/import-resumen.mjs` | Nuevo: `resumenLineas` y CLI | 1 |
| `scripts/ops/import-resumen.test.mjs` | Nuevo | 1 |
| `scripts/ops/importar-remote.sh` | Usa `import-resumen.mjs` en lugar del `node -e` | 1 |
| `scripts/ops/import-contexto.mjs` | Nuevo: `leerCsv`, `filasDe`, `armarContexto` y CLI | 2 |
| `scripts/ops/import-contexto.test.mjs` | Nuevo | 2 |
| `scripts/ops/import-work-remote.sh` | Nuevo | 3 |
| `scripts/ops/tests/import-work-remote.test.sh` | Nuevo | 3 |
| `scripts/ops/import-work-purga.sh` | Nuevo | 4 |
| `scripts/ops/tests/import-work-purga.test.sh` | Nuevo | 4 |
| `scripts/ops/subir-ops.sh` | Copia `scripts/import` y agrega la purga al cron | 4 |
| `scripts/ops/tests/subir-ops.test.sh` | Nuevo: contenido del tar y bloque de cron | 4 |
| `scripts/import/sql-a-csv.sh` | Cabecera: «Corre en la Mac o en el VPS» | 4 |
| `scripts/ops/consola/landing-work.mjs` | Exporta `exigirCliente` y `bajo` | 5 |
| `scripts/ops/consola/import-work.mjs` | Nuevo | 5 |
| `scripts/ops/consola/config.mjs` | `importWork`, `importaciones` y `recetas` | 5 |
| `scripts/ops/consola-import-work.test.mjs` | Nuevo | 5 |
| `scripts/ops/consola/acciones.mjs` | `RECETA`, `armar` de `import-*` y `significado` | 6 |
| `scripts/ops/consola/paginas.mjs` | Sección «Importar datos», revisión de «Cargar», `CAMPOS`, reintento | 6 |
| `scripts/ops/consola/servidor.mjs` | Rutas `/import/<c>/{sql,csv,mapa,borrar}`, y `revisar` y `ejecutar` de `import-cargar` | 6 |
| `scripts/ops/consola-acciones.test.mjs` y `scripts/ops/consola-servidor.test.mjs` | Casos nuevos | 6 |
| `.claude/skills/revisar-importacion/SKILL.md` | Nuevo | 7 |
| Spec de producto, `docs/decisions.md`, diseño del importador, diseño de la consola, `docs/tecnica/operacion.md`, `docs/tecnica/importacion.md`, `docs/funciones/importacion.md`, `docs/agent/README.md`, `CHANGELOG.md` | Parche r19 y docs del área | 8 |
| `docs/status.md` | Cierre (lo hace el coordinador) | 9 |

---

### Task 1: Resumen legible del reporte (`import-resumen.mjs`)

**Requisitos:** diseño §6 y CA-4.

**Archivos:**
- Crear: `scripts/ops/import-resumen.mjs`
- Crear: `scripts/ops/import-resumen.test.mjs`
- Modificar: `scripts/ops/importar-remote.sh`, la línea del `node -e` (resumen legible, cerca de la línea 60)

**Interfaces:**
- Produce: `resumenLineas(reporte: object, { incidencias?: boolean = true, tope?: number = 200 }): string[]`. CLI: `node scripts/ops/import-resumen.mjs <reporte.json>` imprime una línea por elemento.

- [ ] **Paso 1: escribe la prueba que falla**

```js
// scripts/ops/import-resumen.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { resumenLineas } from './import-resumen.mjs'

const REP = {
  v: 1,
  runId: 'r1',
  conteos: {
    clientes: { leidas: 10, entran: 9, yaImportadas: 0, omitidas: 0, rechazadas: 1, avisos: 0 },
    eventos: { leidas: 5, entran: 5, yaImportadas: 0, omitidas: 0, rechazadas: 0, avisos: 2 },
  },
  eventosPorEstado: { COMPLETED: 4, HOLD: 1 },
  canceladosConDinero: { eventos: 1, suma: '500.00' },
  apartadosSinAbono: [
    { clave: 'e9', venceEl: '2026-12-01' },
    { clave: 'e3', venceEl: '2026-11-20' },
  ],
  totales: {
    abonos: { CASH: '1000.00', TRANSFER: '250.50', OTHER: '0.00' },
    gastos: '300.00',
    contratado: '9000.00',
    omitidos: { abonos: '0.00', gastos: '0.00' },
    rechazados: { abonos: '20.00', gastos: '0.00' },
  },
  incidencias: [
    { nivel: 'aviso', archivo: 'eventos', fila: 7, clave: 'e7', codigo: 'VENDEDOR', motivo: 'vendedor no mapeado: 4' },
    { nivel: 'rechazo', archivo: 'clientes', fila: 3, clave: 'c3', codigo: 'VALOR_NO_MAPEADO', motivo: 'valor no mapeado: x' },
  ],
  error: null,
}

test('resumenLineas: conteos, totales, estados, cancelados, apartados e incidencias ordenadas', () => {
  const l = resumenLineas(REP)
  assert.ok(l.includes('clientes: leídas 10, entran 9, ya importadas 0, omitidas 0, rechazadas 1, avisos 0'))
  assert.ok(l.includes('eventos por estado: COMPLETED 4, HOLD 1'))
  assert.ok(l.includes('abonos que entran: efectivo $1000.00, transferencia $250.50, otro $0.00'))
  assert.ok(l.includes('gastos que entran: $300.00 · contratado: $9000.00'))
  assert.ok(l.includes('rechazados: abonos $20.00, gastos $0.00 · omitidos: abonos $0.00, gastos $0.00'))
  assert.ok(l.includes('cancelados con abonos: 1 (suma $500.00)'))
  assert.ok(l.includes('apartados sin abono: 2; el primero vence 2026-11-20'))
  const i = l.indexOf('rechazo clientes:3 c3 VALOR_NO_MAPEADO — valor no mapeado: x')
  const j = l.indexOf('aviso eventos:7 e7 VENDEDOR — vendedor no mapeado: 4')
  assert.ok(i >= 0 && j > i, 'ordenadas por archivo y fila')
})

test('resumenLineas: tope de incidencias y modo sin detalle', () => {
  const muchas = Array.from({ length: 205 }, (_, k) => ({
    nivel: 'rechazo', archivo: 'abonos', fila: k + 2, clave: `a${k}`, codigo: 'X', motivo: 'm',
  }))
  const l = resumenLineas({ ...REP, incidencias: muchas })
  assert.equal(l.filter((x) => x.startsWith('rechazo abonos:')).length, 200)
  assert.ok(l.includes('… y 5 más (ver el reporte)'))
  const sin = resumenLineas({ ...REP, incidencias: muchas }, { incidencias: false })
  assert.ok(sin.includes('incidencias: 205 (el detalle está en la bitácora de la simulación)'))
  assert.equal(sin.filter((x) => x.startsWith('rechazo ')).length, 0)
})

test('resumenLineas: error y reporte incompleto no truenan', () => {
  assert.ok(resumenLineas({ error: 'guardia: la instalación ya opera' }).includes('error: guardia: la instalación ya opera'))
  assert.deepEqual(resumenLineas(null), [])
})

test('CLI imprime el resumen', () => {
  const d = mkdtempSync(join(tmpdir(), 'resumen-'))
  try {
    writeFileSync(join(d, 'r.json'), JSON.stringify(REP))
    const r = spawnSync(process.execPath, [join(import.meta.dirname, 'import-resumen.mjs'), join(d, 'r.json')], { encoding: 'utf8' })
    assert.equal(r.status, 0, r.stderr)
    assert.match(r.stdout, /^clientes: leídas 10/m)
  } finally {
    rmSync(d, { recursive: true, force: true })
  }
})
```

- [ ] **Paso 2: córrela para ver que falla**

Corre: `node --test scripts/ops/import-resumen.test.mjs`
Esperado: FALLA con «Cannot find module … import-resumen.mjs».

- [ ] **Paso 3: escribe la implementación mínima**

```js
// scripts/ops/import-resumen.mjs
// Resumen legible del reporte del importador (diseño consola-importador §6). Sin datos personales: el
// reporte ya no los trae (importador §5.6). Lo usan importar-remote.sh y la revisión de «Cargar».
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const METODOS = { CASH: 'efectivo', TRANSFER: 'transferencia', OTHER: 'otro' }

/** Líneas en español del reporte. `incidencias: false` da solo cuántas hay. */
export function resumenLineas(rep, { incidencias = true, tope = 200 } = {}) {
  if (!rep || typeof rep !== 'object') return []
  const out = []
  for (const [e, c] of Object.entries(rep.conteos ?? {})) {
    out.push(
      `${e}: leídas ${c.leidas ?? 0}, entran ${c.entran ?? 0}, ya importadas ${c.yaImportadas ?? 0}, ` +
        `omitidas ${c.omitidas ?? 0}, rechazadas ${c.rechazadas ?? 0}, avisos ${c.avisos ?? 0}`,
    )
  }
  const estados = Object.entries(rep.eventosPorEstado ?? {})
  if (estados.length) out.push(`eventos por estado: ${estados.map(([k, n]) => `${k} ${n}`).join(', ')}`)
  const t = rep.totales
  if (t) {
    const ab = t.abonos ?? {}
    out.push(
      `abonos que entran: ${Object.keys(METODOS).map((m) => `${METODOS[m]} $${ab[m] ?? '0.00'}`).join(', ')}`,
      `gastos que entran: $${t.gastos ?? '0.00'} · contratado: $${t.contratado ?? '0.00'}`,
      `rechazados: abonos $${t.rechazados?.abonos ?? '0.00'}, gastos $${t.rechazados?.gastos ?? '0.00'} · ` +
        `omitidos: abonos $${t.omitidos?.abonos ?? '0.00'}, gastos $${t.omitidos?.gastos ?? '0.00'}`,
    )
  }
  const cc = rep.canceladosConDinero
  if (cc?.eventos) out.push(`cancelados con abonos: ${cc.eventos} (suma $${cc.suma})`)
  const ap = rep.apartadosSinAbono ?? []
  if (ap.length) {
    const primero = ap.map((a) => a.venceEl).sort()[0]
    out.push(`apartados sin abono: ${ap.length}; el primero vence ${primero}`)
  }
  const inc = [...(rep.incidencias ?? [])].sort(
    (a, b) => String(a.archivo).localeCompare(String(b.archivo)) || a.fila - b.fila,
  )
  if (inc.length && !incidencias) {
    out.push(`incidencias: ${inc.length} (el detalle está en la bitácora de la simulación)`)
  } else if (inc.length) {
    for (const i of inc.slice(0, tope))
      out.push(`${i.nivel} ${i.archivo}:${i.fila} ${i.clave ?? '-'} ${i.codigo} — ${i.motivo}`)
    if (inc.length > tope) out.push(`… y ${inc.length - tope} más (ver el reporte)`)
  }
  if (rep.error) out.push(`error: ${rep.error}`)
  return out
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const rep = JSON.parse(readFileSync(process.argv[2], 'utf8'))
  for (const l of resumenLineas(rep)) console.log(l)
}
```

- [ ] **Paso 4: córrela para ver que pasa**

Corre: `node --test scripts/ops/import-resumen.test.mjs`
Esperado: PASA, 4 pruebas.

- [ ] **Paso 5: usa el módulo desde `importar-remote.sh`**

Reemplaza las dos líneas del resumen (el comentario `# shellcheck disable=SC2016 # las plantillas…` y el `node -e '…' "$REPORTE" 2>/dev/null || true`) por:

```bash
# Resumen legible si el servidor tiene node (la consola lo usa); si no, basta la ruta del reporte.
node "$OPS/import-resumen.mjs" "$REPORTE" 2>/dev/null || true
```

Deja el comentario de arriba («Resumen legible si el servidor tiene node…») una sola vez.

- [ ] **Paso 6: corre las pruebas de shell de `importar-remote`**

Corre: `bash scripts/ops/tests/importar-remote.test.sh`, con bash ≥ 4 (en macOS: `docker run --rm -v "$PWD":/w -w /w bash:5 bash scripts/ops/tests/importar-remote.test.sh`).
Esperado: `importar-remote.test.sh OK` o la última línea de éxito de la prueba. La prueba no copia `import-resumen.mjs` al OPS temporal, así que el `|| true` cubre su ausencia. Si no hay Docker ni bash 4, anótalo para que lo cubra CI.

Corre: `shellcheck scripts/ops/importar-remote.sh`. Esperado: sin salida.

- [ ] **Paso 7: commit**

```bash
node_modules/.bin/prettier --write scripts/ops/import-resumen.mjs scripts/ops/import-resumen.test.mjs
git add scripts/ops/import-resumen.mjs scripts/ops/import-resumen.test.mjs scripts/ops/importar-remote.sh
git commit -m "feat(ops): resumen del importador con totales e incidencias"
```

---

### Task 2: Paquete de contexto para la revisión por IA (`import-contexto.mjs`)

**Requisitos:** diseño §11.1, §11.3 y CA-9.

**Archivos:**
- Crear: `scripts/ops/import-contexto.mjs`
- Crear: `scripts/ops/import-contexto.test.mjs`

**Interfaces:**
- Produce:
  - `leerCsv(texto: string): string[][]`: RFC 4180, quita el BOM y acepta `\r\n`.
  - `filasDe(texto: string): string[][]`: como `leerCsv`, sin las filas vacías. La primera es el encabezado.
  - `armarContexto({ dir, instalacion, destino = null, ahora = new Date() }): object`: el paquete de §11.1.
  - Constantes `ARCHIVOS`, `VALORES` y `FECHAS`.
  - CLI: `node import-contexto.mjs <dir-trabajo> <instalacion> [<destino.json>]` imprime una línea JSON. Si `<destino.json>` no se puede leer o no es JSON, `destino` va en `null`.
- La consola (Task 5) usa `filasDe`.

- [ ] **Paso 1: escribe la prueba que falla**

```js
// scripts/ops/import-contexto.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { armarContexto, filasDe, leerCsv } from './import-contexto.mjs'

// Datos ficticios reconocibles: ninguno debe salir en el paquete.
const SECRETOS = ['Zacarías Fictiño', '6640001234', 'zac@ficticio.test', 'NOTA-SECRETA', 'Calle Inventada 123', 'REF-777', 'Proveedor Fantasma']

function carpeta() {
  const dir = mkdtempSync(join(tmpdir(), 'ctx-'))
  const csv = join(dir, 'csv')
  mkdirSync(csv)
  writeFileSync(join(csv, 'clientes.csv'), '﻿clave,nombre,telefono,correo,notas,creado\r\nc1,Zacarías Fictiño,6640001234,zac@ficticio.test,NOTA-SECRETA,2024-01-02\r\n')
  writeFileSync(
    join(csv, 'eventos.csv'),
    'clave,cliente,estatus,fecha,salon,vendedor,notas\n' +
      'e1,c1,5,2024-02-03,Jardín,4,"Calle Inventada 123, ""ojo"""\n' +
      'e2,c1,5,2024-03-04,Jardín,,\n' +
      'e3,c1,7,,Terraza,4,\n',
  )
  writeFileSync(join(csv, 'abonos.csv'), 'clave,evento,importe,fecha,metodo,referencia,estado\na1,e1,100.00,2024-02-01,efectivo,REF-777,11\n')
  writeFileSync(join(csv, 'gastos.csv'), 'clave,importe,categoria,fecha,concepto,proveedor\ng1,50.00,CFE,2024-02-05,Luz,Proveedor Fantasma\n')
  writeFileSync(join(csv, 'mapa.json'), JSON.stringify({ sistema: 'x', usuarioPorDefecto: 'p@x.test', columnas: { eventos: { estado: 'estatus' } }, valores: {}, vendedores: {}, salones: {} }))
  writeFileSync(join(dir, 'receta'), 'villanov\n')
  return dir
}

test('leerCsv: comillas, comas, saltos dentro de la celda y BOM', () => {
  assert.deepEqual(leerCsv('﻿a,b\n"x, ""y""","l1\nl2"\n'), [['a', 'b'], ['x, "y"', 'l1\nl2']])
  assert.deepEqual(filasDe('a\n\nb\n'), [['a'], ['b']])
})

test('armarContexto: lista cerrada, columnas renombradas, fechas y sin datos personales', () => {
  const dir = carpeta()
  try {
    const destino = { salones: ['Jardín'], usuarios: [{ correo: 'p@x.test', rol: 'OWNER' }] }
    const c = armarContexto({ dir, instalacion: 'demo', destino, ahora: new Date('2026-11-14T00:00:00Z') })
    assert.equal(c.v, 1)
    assert.equal(c.receta, 'villanov')
    assert.equal(c.archivos.eventos.filas, 3)
    assert.deepEqual(c.valores['eventos.estado'].valores, [['5', 2], ['7', 1]])
    assert.deepEqual(c.valores['eventos.vendedor'].valores, [['4', 2], ['', 1]])
    assert.equal(c.fechas['eventos.fecha'].vacias, 1)
    assert.equal(c.fechas['eventos.fecha'].min, '2024-02-03')
    assert.equal(c.fechas['eventos.fecha'].max, '2024-03-04')
    assert.deepEqual(c.destino, destino)
    assert.equal(c.simulacion, null)
    assert.equal('notas' in c.valores, false)
    const texto = JSON.stringify(c)
    for (const s of SECRETOS) assert.equal(texto.includes(s), false, `se filtró «${s}»`)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('armarContexto: topes de 50 valores y 60 caracteres', () => {
  const dir = carpeta()
  try {
    const filas = Array.from({ length: 60 }, (_, k) => `g${k},1.00,${'C'.repeat(70)}${k},2024-01-01,x`).join('\n')
    writeFileSync(join(dir, 'csv', 'gastos.csv'), `clave,importe,categoria,fecha,concepto\n${filas}\n`)
    const c = armarContexto({ dir, instalacion: 'demo' })
    const v = c.valores['gastos.categoria']
    assert.equal(v.valores.length, 50)
    assert.equal(v.mas, 10)
    assert.ok(v.valores.every(([s]) => s.length <= 60))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('armarContexto: simulación vigente y reporte', () => {
  const dir = carpeta()
  try {
    const rep = join(dir, 'rep.json')
    writeFileSync(rep, JSON.stringify({ v: 1, runId: 'r', conteos: {} }))
    writeFileSync(join(dir, 'simulacion.json'), JSON.stringify({ huella: 'h', codigo: 3, corrida: 'c', reporte: rep, fin: 'f' }))
    const c = armarContexto({ dir, instalacion: 'demo' })
    assert.deepEqual(c.simulacion, { huella: 'h', codigo: 3, corrida: 'c', fin: 'f' })
    assert.equal(c.reporte.runId, 'r')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('CLI: una línea JSON y destino ilegible en null', () => {
  const dir = carpeta()
  try {
    writeFileSync(join(dir, 'destino.json'), 'no es json')
    const r = spawnSync(process.execPath, [join(import.meta.dirname, 'import-contexto.mjs'), dir, 'demo', join(dir, 'destino.json')], { encoding: 'utf8' })
    assert.equal(r.status, 0, r.stderr)
    const lineas = r.stdout.trim().split('\n')
    assert.equal(lineas.length, 1)
    assert.equal(JSON.parse(lineas[0]).destino, null)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
```

- [ ] **Paso 2: córrela para ver que falla**

Corre: `node --test scripts/ops/import-contexto.test.mjs`
Esperado: FALLA con «Cannot find module … import-contexto.mjs».

- [ ] **Paso 3: escribe la implementación mínima**

```js
// scripts/ops/import-contexto.mjs
// Paquete de contexto para la revisión por IA de una importación (diseño consola-importador §11.1).
// Lista CERRADA de columnas: una columna nueva del formato canónico no entra hasta agregarla aquí.
// Nunca entran nombres, teléfonos, correos de clientes, notas, conceptos, referencias ni filas completas.
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const ARCHIVOS = ['clientes', 'eventos', 'lineas', 'abonos', 'gastos']
export const VALORES = {
  eventos: ['estado', 'salon', 'vendedor', 'tipo', 'termina_dia_siguiente'],
  lineas: ['tipo'],
  abonos: ['estado', 'metodo'],
  gastos: ['estado', 'metodo', 'categoria', 'salon'],
}
export const FECHAS = {
  clientes: ['creado'],
  eventos: ['fecha', 'inicio', 'fin', 'creado'],
  abonos: ['fecha'],
  gastos: ['fecha'],
}
const TOPE_VALORES = 50
const TOPE_LARGO = 60

/** CSV RFC 4180 → filas. Quita el BOM; acepta \n y \r\n; comillas dobles escapadas. */
export function leerCsv(texto) {
  const s = texto.charCodeAt(0) === 0xfeff ? texto.slice(1) : texto
  const filas = []
  let fila = []
  let celda = ''
  let comillas = false
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (comillas) {
      if (c === '"' && s[i + 1] === '"') {
        celda += '"'
        i++
      } else if (c === '"') comillas = false
      else celda += c
    } else if (c === '"') comillas = true
    else if (c === ',') {
      fila.push(celda)
      celda = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++
      fila.push(celda)
      filas.push(fila)
      fila = []
      celda = ''
    } else celda += c
  }
  if (celda !== '' || fila.length) {
    fila.push(celda)
    filas.push(fila)
  }
  return filas
}

/** Como `leerCsv`, sin filas vacías. */
export const filasDe = (texto) => leerCsv(texto).filter((f) => !(f.length === 1 && f[0] === ''))

const leerJson = (ruta) => {
  try {
    return JSON.parse(readFileSync(ruta, 'utf8'))
  } catch {
    return null
  }
}
const corta = (v) => String(v ?? '').trim().slice(0, TOPE_LARGO)

export function armarContexto({ dir, instalacion, destino = null, ahora = new Date() }) {
  const csv = join(dir, 'csv')
  const mapa = leerJson(join(csv, 'mapa.json'))
  const sim = leerJson(join(dir, 'simulacion.json'))
  const reporte = sim && typeof sim.reporte === 'string' ? leerJson(sim.reporte) : null
  const receta = existsSync(join(dir, 'receta')) ? readFileSync(join(dir, 'receta'), 'utf8').trim() : null
  const archivos = {}
  const valores = {}
  const fechas = {}
  for (const a of ARCHIVOS) {
    const ruta = join(csv, `${a}.csv`)
    if (!existsSync(ruta)) continue
    const [enc = [], ...filas] = filasDe(readFileSync(ruta, 'utf8'))
    archivos[a] = { filas: filas.length, encabezados: enc.map(corta) }
    const ren = mapa?.columnas?.[a] ?? {}
    const indice = (col) => enc.indexOf(typeof ren[col] === 'string' ? ren[col] : col)
    for (const col of VALORES[a] ?? []) {
      const i = indice(col)
      if (i < 0) continue
      const cuenta = new Map()
      for (const f of filas) {
        const v = corta(f[i])
        cuenta.set(v, (cuenta.get(v) ?? 0) + 1)
      }
      const orden = [...cuenta].sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0))
      valores[`${a}.${col}`] = { valores: orden.slice(0, TOPE_VALORES), mas: Math.max(0, orden.length - TOPE_VALORES) }
    }
    for (const col of FECHAS[a] ?? []) {
      const i = indice(col)
      if (i < 0) continue
      const llenas = filas.map((f) => corta(f[i])).filter(Boolean)
      const ordenadas = [...llenas].sort()
      fechas[`${a}.${col}`] = {
        min: ordenadas[0] ?? null,
        max: ordenadas.at(-1) ?? null,
        ejemplos: [...new Set(llenas)].slice(0, 3),
        vacias: filas.length - llenas.length,
      }
    }
  }
  return {
    v: 1,
    instalacion,
    generado: ahora.toISOString(),
    simulacion: sim ? { huella: sim.huella, codigo: sim.codigo, corrida: sim.corrida, fin: sim.fin } : null,
    reporte,
    mapa,
    receta,
    archivos,
    valores,
    fechas,
    destino,
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [dir, instalacion, rutaDestino] = process.argv.slice(2)
  const destino = rutaDestino ? leerJson(rutaDestino) : null
  process.stdout.write(`${JSON.stringify(armarContexto({ dir, instalacion, destino }))}\n`)
}
```

- [ ] **Paso 4: córrela para ver que pasa**

Corre: `node --test scripts/ops/import-contexto.test.mjs`
Esperado: PASA, 5 pruebas.

- [ ] **Paso 5: commit**

```bash
node_modules/.bin/prettier --write scripts/ops/import-contexto.mjs scripts/ops/import-contexto.test.mjs
git add scripts/ops/import-contexto.mjs scripts/ops/import-contexto.test.mjs
git commit -m "feat(ops): paquete de contexto sin datos personales para revisar una importación"
```

---

### Task 3: `import-work-remote.sh` (convertir, simular, cargar y contexto)

**Requisitos:** diseño §2.1, §2.2, §4.1, §4.4 y §11.1; CA-1, CA-4, CA-5 y CA-9.

**Archivos:**
- Crear: `scripts/ops/import-work-remote.sh`
- Crear: `scripts/ops/tests/import-work-remote.test.sh`

**Interfaces:**
- Consume:
  - `importar-remote.sh <inst> <corrida> <dry-run|apply> <operador>`, que ya existe;
  - `scripts/import/sql-a-csv.sh <volcado> <receta> <salida>`, que ya existe;
  - `import-contexto.mjs` (Task 2).
- Produce:

```text
import-work-remote.sh <instalacion> <convertir|dry-run|apply> <operador> [<receta>]
import-work-remote.sh <instalacion> contexto
```

  - `simulacion.json` = `{"huella":"…","codigo":N,"corrida":"…","reporte":"…","fin":"…"}`, con las claves en ese orden.
  - Variables: `IMPORT_WORK_ROOT`, `IMPORT_ROOT` e `IMPORT_SCRIPTS` (carpeta con `sql-a-csv.sh` y `recetas/`; por omisión `$OPS/../import`).

- [ ] **Paso 1: escribe la prueba que falla**

```bash
#!/usr/bin/env bash
# import-work-remote.sh con dobles de importar-remote.sh, sql-a-csv.sh, docker y node (diseño
# consola-importador §4.1, §4.4, §11.1).
# shellcheck disable=SC2016 # los $ de los dobles son suyos
set -euo pipefail
OPS="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/ops/lib" "$tmp/srv/demo" "$tmp/work" "$tmp/imp" "$tmp/import/recetas/villanov" "$tmp/bin" "$tmp/ll"
cp "$OPS/import-work-remote.sh" "$tmp/ops/"
cp "$OPS/lib/comun.sh" "$tmp/ops/lib/"
printf 'POSTGRES_USER=u\nPOSTGRES_DB=d\n' > "$tmp/srv/demo/.env"
echo '{}' > "$tmp/import/recetas/villanov/mapa.json"
export CITAAGIL_ROOT="$tmp/srv" CITAAGIL_EXTRA="$tmp/sin-staging" CITAAGIL_ESTADO="$tmp/estado"
export IMPORT_WORK_ROOT="$tmp/work" IMPORT_ROOT="$tmp/imp" IMPORT_SCRIPTS="$tmp/import" LL="$tmp/ll"
W="$tmp/work/demo"

# Doble de sql-a-csv.sh: deja eventos.csv y mapa.json; con SQL_FALLA=1 sale 1.
cat > "$tmp/import/sql-a-csv.sh" <<'DOBLE'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$LL/sql-a-csv"
[[ "${SQL_FALLA:-}" == 1 ]] && exit 1
printf 'clave,cliente,estado,fecha\ne1,c1,5,2024-01-01\n' > "$3/eventos.csv"
cp "$2/mapa.json" "$3/mapa.json"
DOBLE
# Doble de importar-remote.sh: anota args, comprueba la copia y sale con $IMP_CODIGO (0 por omisión).
cat > "$tmp/ops/importar-remote.sh" <<'DOBLE'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$LL/importar-remote"
[[ -f "$IMPORT_ROOT/$1/$2/eventos.csv" && -f "$IMPORT_ROOT/$1/$2/mapa.json" ]] || exit 9
exit "${IMP_CODIGO:-0}"
DOBLE
# Doble de docker (psql) y de node (import-contexto.mjs).
cat > "$tmp/bin/docker" <<'DOBLE'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$LL/docker"
echo '{"salones":["Jardín"],"usuarios":[]}'
DOBLE
cat > "$tmp/bin/node" <<'DOBLE'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$LL/node"
echo "destino=$(cat "$4")"
DOBLE
chmod +x "$tmp/import/sql-a-csv.sh" "$tmp/ops/importar-remote.sh" "$tmp/bin/docker" "$tmp/bin/node"
export PATH="$tmp/bin:$PATH"

run() { set +e; bash "$tmp/ops/import-work-remote.sh" "$@" > "$tmp/out" 2> "$tmp/err"; rc=$?; set -e; }
limpio() { rm -rf "$W" "$tmp/ll"/*; mkdir -p "$W"; }

# 1. Uso
run; [[ $rc == 2 ]]
run demo convertir consola; [[ $rc == 2 ]]
run demo convertir consola '../x'; [[ $rc == 2 ]]
run 'Mal' dry-run consola; [[ $rc == 2 ]]
run demo dry-run; [[ $rc == 2 ]]
run otra dry-run consola; [[ $rc == 2 ]]

# 2. convertir: vacía csv/, anota la receta, borra origen.sql y la simulación vieja
limpio; echo 'select 1;' > "$W/origen.sql"; mkdir -p "$W/csv"; echo viejo > "$W/csv/gastos.csv"; echo '{}' > "$W/simulacion.json"
run demo convertir consola villanov
[[ $rc == 0 ]] || { cat "$tmp/err"; exit 1; }
[[ ! -e "$W/origen.sql" && ! -e "$W/simulacion.json" && ! -e "$W/csv/gastos.csv" ]]
[[ -f "$W/csv/eventos.csv" && "$(cat "$W/receta")" == villanov ]]
grep -qF 'eventos.csv: 1 filas' "$tmp/out"

# 3. convertir que falla: también borra origen.sql y sale 1
limpio; echo 'x' > "$W/origen.sql"
SQL_FALLA=1 run demo convertir consola villanov
[[ $rc == 1 && ! -e "$W/origen.sql" ]]
# receta inexistente: 2 y el .sql se borra igual
limpio; echo 'x' > "$W/origen.sql"
run demo convertir consola otra
[[ $rc == 2 && ! -e "$W/origen.sql" ]]
# sin origen.sql: 1
limpio; run demo convertir consola villanov; [[ $rc == 1 ]]

# 4. dry-run 0: copia a una corrida, escribe simulacion.json con la huella; 3 también; 1 la borra
limpio; mkdir -p "$W/csv"; printf 'clave\ne1\n' > "$W/csv/eventos.csv"; echo '{}' > "$W/csv/mapa.json"
run demo dry-run consola
[[ $rc == 0 ]]
grep -qE '^demo [0-9]{8}T[0-9]{6}Z dry-run consola$' "$tmp/ll/importar-remote"
grep -qE '^\{"huella":"[0-9a-f]{64}","codigo":0,"corrida":"[0-9]{8}T[0-9]{6}Z","reporte":".*/reportes/.*\.json","fin":"[^"]+"\}$' "$W/simulacion.json"
[[ "$(stat -c %a "$W/simulacion.json")" == 600 ]]
IMP_CODIGO=3 run demo dry-run consola; [[ $rc == 3 ]]; grep -qF '"codigo":3' "$W/simulacion.json"
IMP_CODIGO=1 run demo dry-run consola; [[ $rc == 1 && ! -e "$W/simulacion.json" ]]

# 5. apply sin simulación → 2 sin llamar a importar-remote
: > "$tmp/ll/importar-remote"
run demo apply consola
[[ $rc == 2 && ! -s "$tmp/ll/importar-remote" ]]
grep -qF 'simula de nuevo' "$tmp/err"

# 6. apply con la huella cambiada → 2
run demo dry-run consola; [[ $rc == 0 ]]
echo '{"x":1}' > "$W/csv/mapa.json"
: > "$tmp/ll/importar-remote"
run demo apply consola
[[ $rc == 2 && ! -s "$tmp/ll/importar-remote" ]]

# 7. apply que termina en 1 conserva la carpeta; en 0 la borra
run demo dry-run consola; [[ $rc == 0 ]]
IMP_CODIGO=1 run demo apply consola; [[ $rc == 1 && -d "$W/csv" ]]
run demo apply consola
[[ $rc == 0 && ! -e "$W" ]]
grep -qE '^demo [0-9]{8}T[0-9]{6}Z apply consola$' "$tmp/ll/importar-remote"

# 8. enlace simbólico → 1 sin llamar a importar-remote
limpio; mkdir -p "$W/csv"; printf 'clave\n' > "$W/csv/eventos.csv"; echo '{}' > "$W/csv/mapa.json"; ln -s /etc/passwd "$W/csv/clientes.csv"
: > "$tmp/ll/importar-remote"
run demo dry-run consola
[[ $rc == 1 && ! -s "$tmp/ll/importar-remote" ]]

# 9. contexto: sin csv/ → 1; con csv/ → llama a psql y a node, no toca simulacion.json
limpio; run demo contexto; [[ $rc == 1 ]]
mkdir -p "$W/csv"; printf 'clave\n' > "$W/csv/eventos.csv"; echo '{"huella":"h","codigo":0}' > "$W/simulacion.json"
run demo contexto
[[ $rc == 0 ]] || { cat "$tmp/err"; exit 1; }
grep -qF 'exec -T db psql -U u -d d' "$tmp/ll/docker"
grep -qF 'import-contexto.mjs' "$tmp/ll/node"
grep -qF 'destino={"salones":["Jardín"],"usuarios":[]}' "$tmp/out"
[[ "$(cat "$W/simulacion.json")" == '{"huella":"h","codigo":0}' ]]

echo "import-work-remote.test.sh OK"
```

- [ ] **Paso 2: córrela para ver que falla**

Corre: `bash scripts/ops/tests/import-work-remote.test.sh`, con bash ≥ 4 o en el contenedor `bash:5`.
Esperado: FALLA porque `cp` no encuentra `import-work-remote.sh`.

- [ ] **Paso 3: escribe el script**

```bash
#!/usr/bin/env bash
# Carpeta de trabajo del importador en la consola (diseño consola-importador §4.1, §11.1). Corre EN EL VPS.
# Uso: import-work-remote.sh <instalacion> <convertir|dry-run|apply> <operador> [<receta>]
# Uso: import-work-remote.sh <instalacion> contexto
# Salida: convertir 0 bien, 1 falla; dry-run y apply propagan importar-remote.sh (0, 1, 2, 3); 2 uso o
# simulación vigente distinta; contexto 0, 1 sin csv/.
set -euo pipefail
OPS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/ops/lib/comun.sh
source "$OPS/lib/comun.sh"
INST="${1:-}"; MODO="${2:-}"; OPERADOR="${3:-}"; RECETA="${4:-}"
uso() { sed -n '3,4p' "$0" >&2; exit 2; }
[[ "$INST" =~ ^[a-z0-9-]+$ ]] || { echo "instalación inválida" >&2; exit 2; }
case "$MODO" in
  convertir) [[ $# -eq 4 ]] || uso; [[ "$RECETA" =~ ^[a-z0-9-]{1,32}$ ]] || { echo "receta inválida" >&2; exit 2; } ;;
  dry-run | apply) [[ $# -eq 3 ]] || uso ;;
  contexto) [[ $# -eq 2 ]] || uso ;;
  *) uso ;;
esac
[[ "$MODO" == contexto || -n "$OPERADOR" ]] || { echo "falta el operador" >&2; exit 2; }
WORK="${IMPORT_WORK_ROOT:-/root/import-work}/$INST"
CSV="$WORK/csv"; SIM="$WORK/simulacion.json"
IMPORTAR="${IMPORT_SCRIPTS:-$OPS/../import}"
# El volcado se borra al terminar la conversión, salga bien o mal (diseño §3.1), también si la
# instalación o la receta no existen.
[[ "$MODO" == convertir ]] && trap 'rm -f "$WORK/origen.sql"' EXIT
DIR="$(dir_de "$INST")" || { echo "no existe la instalación $INST" >&2; exit 2; }
umask 077

sin_enlaces() {
  if find "$WORK" -type l -print -quit | grep -q .; then
    echo "hay un enlace simbólico en $WORK; bórralo con «Borrar archivos» y vuelve a subir" >&2; exit 1
  fi
}
huella() { (cd "$CSV" && find . -maxdepth 1 -type f -print0 | sort -z | xargs -0 sha256sum | sha256sum | cut -d' ' -f1); }

if [[ "$MODO" == convertir ]]; then
  R="$IMPORTAR/recetas/$RECETA"
  [[ -f "$R/mapa.json" ]] || { echo "no existe la receta $RECETA" >&2; exit 2; }
  [[ -f "$WORK/origen.sql" ]] || { echo "falta $WORK/origen.sql; súbelo de nuevo" >&2; exit 1; }
  sin_enlaces
  rm -f "$SIM" "$WORK/receta"
  rm -rf "$CSV"; install -d -m 700 "$CSV"
  bash "$IMPORTAR/sql-a-csv.sh" "$WORK/origen.sql" "$R" "$CSV" || { echo "la conversión falló" >&2; exit 1; }
  echo "$RECETA" > "$WORK/receta"
  for f in "$CSV"/*.csv; do
    [[ -f "$f" ]] || continue
    echo "$(basename "$f"): $(($(wc -l < "$f") - 1)) filas"
  done
  echo "Ajusta usuarioPorDefecto, vendedores y salones de mapa.json antes de simular."
  exit 0
fi

if [[ "$MODO" == contexto ]]; then
  [[ -d "$CSV" ]] || { echo "no hay archivos en $CSV" >&2; exit 1; }
  sin_enlaces
  destino="$(mktemp)"; trap 'rm -f "$destino"' EXIT
  (
    cd "$DIR"
    set -a; # shellcheck source=/dev/null
    . ./.env; set +a
    dc exec -T db psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc \
      "select json_build_object('salones', (select coalesce(json_agg(name order by name), '[]'::json) from venues where archived_at is null), 'usuarios', (select coalesce(json_agg(json_build_object('correo', email, 'rol', role) order by email), '[]'::json) from \"user\" where \"archivedAt\" is null))"
  ) > "$destino" || { echo "no se pudieron leer salones y usuarios; destino va vacío" >&2; echo null > "$destino"; }
  node "$OPS/import-contexto.mjs" "$WORK" "$INST" "$destino"
  exit 0
fi

[[ -f "$CSV/eventos.csv" && -f "$CSV/mapa.json" ]] || { echo "faltan eventos.csv o mapa.json en $CSV" >&2; exit 1; }
sin_enlaces
H="$(huella)"
if [[ "$MODO" == apply ]]; then
  vigente=""
  [[ -f "$SIM" ]] && vigente="$(sed -n 's/^{"huella":"\([0-9a-f]*\)","codigo":\([03]\),.*/\1/p' "$SIM")"
  [[ -n "$vigente" && "$vigente" == "$H" ]] || { echo "los archivos cambiaron o no hay simulación vigente; simula de nuevo" >&2; exit 2; }
fi
RAIZ="${IMPORT_ROOT:-/root/importaciones}"
CORRIDA="$(date -u +%Y%m%dT%H%M%SZ)"
install -d -m 700 "$RAIZ" "$RAIZ/$INST" "$RAIZ/$INST/$CORRIDA"
cp -a "$CSV/." "$RAIZ/$INST/$CORRIDA/"
set +e
bash "$OPS/importar-remote.sh" "$INST" "$CORRIDA" "$MODO" "$OPERADOR"
codigo=$?
set -e
if [[ "$MODO" == dry-run ]]; then
  if [[ $codigo == 0 || $codigo == 3 ]]; then
    printf '{"huella":"%s","codigo":%d,"corrida":"%s","reporte":"%s","fin":"%s"}\n' \
      "$H" "$codigo" "$CORRIDA" "$RAIZ/$INST/reportes/$CORRIDA.json" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$SIM.tmp"
    mv "$SIM.tmp" "$SIM"
  else
    rm -f "$SIM"
  fi
elif [[ $codigo == 0 || $codigo == 3 ]]; then
  rm -rf "$WORK"
  echo "carpeta de trabajo borrada: $WORK"
fi
exit "$codigo"
```

Si `shellcheck` se queja de `SC2064`/`SC2016` en los `trap` o en la consulta, agrega un `# shellcheck disable=…` con una razón en la misma línea, como ya se hace en `importar-remote.sh`.

- [ ] **Paso 4: córrela para ver que pasa**

Corre: `bash scripts/ops/tests/import-work-remote.test.sh`
Esperado: `import-work-remote.test.sh OK`.

Corre: `shellcheck scripts/ops/import-work-remote.sh scripts/ops/tests/import-work-remote.test.sh`
Esperado: sin salida.

- [ ] **Paso 5: commit**

```bash
git add scripts/ops/import-work-remote.sh scripts/ops/tests/import-work-remote.test.sh
git commit -m "feat(ops): import-work-remote convierte, simula, carga con huella y arma el contexto"
```

---

### Task 4: Purga de 7 días, `subir-ops.sh` y cabecera de `sql-a-csv.sh`

**Requisitos:** diseño §5 y §7; CA-6 y CA-8.

**Archivos:**
- Crear: `scripts/ops/import-work-purga.sh`
- Crear: `scripts/ops/tests/import-work-purga.test.sh`
- Crear: `scripts/ops/tests/subir-ops.test.sh`
- Modificar: `scripts/ops/subir-ops.sh`, la línea del `tar` (~12) y el bloque de cron (~17-21)
- Modificar: `scripts/import/sql-a-csv.sh`, línea 2

**Interfaces:**
- Produce: `import-work-purga.sh [--dias N]`. Variables: `IMPORT_WORK_ROOT`, `CONSOLA_TRABAJO` (por omisión `/var/lib/citaagil/consola/trabajo.json`) y `AHORA` (epoch, solo para las pruebas).

- [ ] **Paso 1: escribe las pruebas que fallan**

```bash
#!/usr/bin/env bash
# import-work-purga.sh: borra lo viejo, conserva lo reciente, respeta --dias y el trabajo en curso.
set -euo pipefail
OPS="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
export IMPORT_WORK_ROOT="$tmp/work" CONSOLA_TRABAJO="$tmp/trabajo.json"
P="$OPS/import-work-purga.sh"
hoy="$(date +%s)"; dia=86400
nuevo() { mkdir -p "$IMPORT_WORK_ROOT/$1/csv"; echo x > "$IMPORT_WORK_ROOT/$1/csv/eventos.csv"; }
run() { set +e; bash "$P" "$@" > "$tmp/out" 2> "$tmp/err"; rc=$?; set -e; }

# 1. Uso
run --dias; [[ $rc == 2 ]]
run --dias x; [[ $rc == 2 ]]
# 2. Sin carpeta raíz: 0 y nada
run; [[ $rc == 0 ]]

# 3. A los 6 días se conserva; a los 7 se borra. simulacion.json no cuenta como subida.
nuevo a; nuevo b
AHORA=$((hoy + 6 * dia)) run; [[ $rc == 0 && -d "$IMPORT_WORK_ROOT/a" ]]
echo '{}' > "$IMPORT_WORK_ROOT/a/simulacion.json"
touch "$IMPORT_WORK_ROOT/a/simulacion.json"
AHORA=$((hoy + 7 * dia + 60)) run
[[ $rc == 0 && ! -e "$IMPORT_WORK_ROOT/a" && ! -e "$IMPORT_WORK_ROOT/b" ]]
grep -qE 'borrada a, última subida [0-9]{4}-[0-9]{2}-[0-9]{2}' "$tmp/out"

# 4. --dias 0 borra todo
nuevo c; AHORA=$((hoy + 1)) run --dias 0; [[ ! -e "$IMPORT_WORK_ROOT/c" ]]

# 5. Trabajo import-* en curso de esa instalación: se la salta; las demás sí se borran
nuevo d; nuevo e
echo '{"id":"x","accion":"import-cargar","cliente":"d","pid":1}' > "$CONSOLA_TRABAJO"
AHORA=$((hoy + 8 * dia)) run
[[ -d "$IMPORT_WORK_ROOT/d" && ! -e "$IMPORT_WORK_ROOT/e" ]]
grep -qF 'se salta d' "$tmp/out"

# 6. trabajo.json ilegible o sin accion/cliente: no borra nada
echo 'basura' > "$CONSOLA_TRABAJO"
AHORA=$((hoy + 8 * dia)) run
[[ $rc == 0 && -d "$IMPORT_WORK_ROOT/d" ]]
grep -qF 'no se borra nada' "$tmp/out"
rm -f "$CONSOLA_TRABAJO"

echo "import-work-purga.test.sh OK"
```

```bash
#!/usr/bin/env bash
# subir-ops.sh con ssh falso: el tar lleva scripts/import sin tests, y el cron trae la purga.
# shellcheck disable=SC2016 # los $ del doble de ssh son suyos
set -euo pipefail
OPS="$(cd "$(dirname "$0")/.." && pwd)"
ROOT="$(cd "$OPS/../.." && pwd)"
# El tar de busybox (contenedor bash:5) no tiene --no-xattrs: ahí se omite y lo cubre CI (GNU tar).
tar --help 2>&1 | grep -q -- --no-xattrs || { echo "tar sin --no-xattrs: se omite"; exit 0; }
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/bin"
# Doble de ssh: guarda en orden lo que llega por stdin (el tar y luego el script del cron).
cat > "$tmp/bin/ssh" <<'DOBLE'
#!/usr/bin/env bash
n=$(( $(ls "$T" | wc -l) + 1 ))
cat > "$T/$n.stdin"
DOBLE
chmod +x "$tmp/bin/ssh"
mkdir -p "$tmp/llamadas"
export T="$tmp/llamadas" PATH="$tmp/bin:$PATH"
bash "$ROOT/scripts/ops/subir-ops.sh" --host prueba > /dev/null
lista="$(tar -tzf "$T/1.stdin")"
grep -qxF 'scripts/import/sql-a-csv.sh' <<< "$lista"
grep -qxF 'scripts/import/tsv-a-csv.py' <<< "$lista"
grep -qxF 'scripts/import/recetas/villanov/mapa.json' <<< "$lista"
grep -qxF 'scripts/ops/import-work-remote.sh' <<< "$lista"
grep -qxF 'scripts/ops/import-contexto.mjs' <<< "$lista"
if grep -q '^scripts/import/tests/' <<< "$lista"; then echo "subió scripts/import/tests"; exit 1; fi
if grep -q '^scripts/ops/tests/' <<< "$lista"; then echo "subió scripts/ops/tests"; exit 1; fi
grep -qF '45 3 * * * $O/import-work-purga.sh >> /var/log/citaagil/import-work.log 2>&1' "$T/2.stdin"
echo "subir-ops.test.sh OK"
```

- [ ] **Paso 2: córrelas para ver que fallan**

Corre: `bash scripts/ops/tests/import-work-purga.test.sh; bash scripts/ops/tests/subir-ops.test.sh`
Esperado: la primera FALLA porque no existe el script; la segunda FALLA en `grep … scripts/import/sql-a-csv.sh`.

Si `tar -tzf` lista las entradas con `./` delante o con directorios, ajusta solo la prueba (por ejemplo, `sed 's|^\./||'`).

- [ ] **Paso 3: escribe la purga**

```bash
#!/usr/bin/env bash
# Borra las carpetas de trabajo del importador con N días o más sin subidas (diseño consola-importador §5).
# Uso: import-work-purga.sh [--dias N]
# Corre por cron (subir-ops.sh). No toca /root/importaciones/*/reportes (sin datos personales).
set -euo pipefail
DIAS=7
if [[ $# -gt 0 ]]; then
  [[ $# -eq 2 && "$1" == --dias && "$2" =~ ^[0-9]+$ ]] || { sed -n '3p' "$0" >&2; exit 2; }
  DIAS="$2"
fi
RAIZ="${IMPORT_WORK_ROOT:-/root/import-work}"
TRABAJO="${CONSOLA_TRABAJO:-/var/lib/citaagil/consola/trabajo.json}"
ahora="${AHORA:-$(date +%s)}"
sello() { date -u +%Y-%m-%dT%H:%M:%SZ; }
[[ -d "$RAIZ" ]] || exit 0
# La consola escribe trabajo.json con JSON.stringify (compacto): basta sed para leer accion y cliente.
ocupada=""
if [[ -e "$TRABAJO" ]]; then
  t="$(cat "$TRABAJO" 2> /dev/null || true)"
  accion="$(sed -n 's/.*"accion":"\([^"]*\)".*/\1/p' <<< "$t")"
  cliente="$(sed -n 's/.*"cliente":"\([^"]*\)".*/\1/p' <<< "$t")"
  if [[ -z "$accion" || -z "$cliente" ]]; then
    echo "$(sello) trabajo.json ilegible; no se borra nada"
    exit 0
  fi
  [[ "$accion" == import-* ]] && ocupada="$cliente"
fi
for d in "$RAIZ"/*/; do
  [[ -d "$d" ]] || continue
  c="$(basename "$d")"
  if [[ "$c" == "$ocupada" ]]; then echo "$(sello) se salta $c: trabajo en curso"; continue; fi
  ultimo="$(find "$d" -type f ! -name simulacion.json -exec stat -c %Y {} + 2> /dev/null | sort -n | tail -n 1)"
  [[ -n "$ultimo" ]] || ultimo="$(stat -c %Y "$d")"
  if ((ahora - ultimo >= DIAS * 86400)); then
    rm -rf "$d"
    echo "$(sello) borrada $c, última subida $(date -u -d "@$ultimo" +%Y-%m-%d)"
  fi
done
```

- [ ] **Paso 4: cambia `subir-ops.sh` y la cabecera de `sql-a-csv.sh`**

En `scripts/ops/subir-ops.sh`, la línea del `tar` queda así:

```bash
COPYFILE_DISABLE=1 tar -C "$ROOT" --no-xattrs --exclude='scripts/ops/hosting' --exclude='scripts/ops/tests' --exclude='scripts/import/tests' -czf - docker-compose.yml scripts/ops scripts/import |
```

Arriba agrega el comentario `# scripts/import va para que la consola convierta volcados en el VPS (diseño consola-importador §7).`

En el bloque de cron, después de la línea del respaldo, agrega:

```text
45 3 * * * $O/import-work-purga.sh >> /var/log/citaagil/import-work.log 2>&1
```

En `scripts/import/sql-a-csv.sh`, la línea 2 cambia de «Corre EN LA MAC.» a «Corre en la Mac o en el VPS (consola).».

- [ ] **Paso 5: córrelas para ver que pasan**

Corre: `bash scripts/ops/tests/import-work-purga.test.sh && bash scripts/ops/tests/subir-ops.test.sh && bash scripts/import/tests/run.sh`
Esperado: `import-work-purga.test.sh OK`, `subir-ops.test.sh OK` y la suite de `scripts/import` en verde.

Corre: `shellcheck scripts/ops/import-work-purga.sh scripts/ops/subir-ops.sh scripts/ops/tests/import-work-purga.test.sh scripts/ops/tests/subir-ops.test.sh scripts/import/sql-a-csv.sh`
Esperado: sin salida.

- [ ] **Paso 6: commit**

```bash
git add scripts/ops/import-work-purga.sh scripts/ops/tests/import-work-purga.test.sh scripts/ops/tests/subir-ops.test.sh scripts/ops/subir-ops.sh scripts/import/sql-a-csv.sh
git commit -m "feat(ops): purga de 7 días y scripts/import en el VPS"
```

---

### Task 5: Carpeta de trabajo en la consola (`consola/import-work.mjs`)

**Requisitos:** diseño §2.1, §2.3 y §3; CA-2, CA-3 y CA-7.

**Archivos:**
- Modificar: `scripts/ops/consola/landing-work.mjs`. Exporta `exigirCliente` y `bajo` (hoy son `function` locales) sin cambiar su comportamiento.
- Crear: `scripts/ops/consola/import-work.mjs`
- Modificar: `scripts/ops/consola/config.mjs`, el `return` de la configuración
- Modificar: `scripts/ops/consola/acciones.mjs`. Agrega `export const RECETA = /^[a-z0-9-]{1,32}$/` junto a las otras expresiones (línea ~15).
- Crear: `scripts/ops/consola-import-work.test.mjs`

**Interfaces:**
- Consume: `exigirCliente(c)` y `bajo(raiz, ...partes)` de `landing-work.mjs`; `RECETA` de `acciones.mjs`; `filasDe` de `../import-contexto.mjs` (Task 2).
- Produce, en `import-work.mjs`:
  - `NOMBRES_CSV`: `['clientes.csv','eventos.csv','lineas.csv','abonos.csv','gastos.csv','mapa.json']`.
  - `TOPE_MAPA = 1 MiB` y `DIAS_PURGA = 7`.
  - `dirImport(raiz, cliente): string`.
  - `recetasDisponibles(dirRecetas): string[]`.
  - `escribirSql(raiz, cliente, { nombre, cuerpo: Buffer }): void`.
  - `escribirCsv(raiz, cliente, [{ nombre, cuerpo: Buffer }]): void`.
  - `borrarImport(raiz, cliente): void`.
  - `leerSimulacion(raiz, cliente): { huella, codigo, corrida, reporte, fin } | null`. Solo devuelve algo si `codigo` es 0 o 3.
  - `leerMapa(raiz, cliente): Buffer | null`.
  - `estadoImport(raiz, cliente, ahoraMs): { archivos: [{ nombre, filas: number|null, mtimeMs }], sql: { bytes } | null, simulacion, receta: string|null, diasRestantes: number|null, hayAlgo: boolean }`.
  - `config.mjs`: `importWork` (`IMPORT_WORK_ROOT` ?? `/root/import-work`), `importaciones` (`IMPORT_ROOT` ?? `/root/importaciones`) y `recetas` (`IMPORT_RECETAS` ?? `join(ops, '../import/recetas')`).

- [ ] **Paso 1: escribe la prueba que falla**

```js
// scripts/ops/consola-import-work.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  borrarImport,
  escribirCsv,
  escribirSql,
  estadoImport,
  leerMapa,
  leerSimulacion,
  recetasDisponibles,
} from './consola/import-work.mjs'

const tmp = () => mkdtempSync(join(tmpdir(), 'import-work-'))
const B = (s) => Buffer.from(s, 'utf8')

test('escribirCsv: acepta los seis nombres, rechaza un ajeno sin escribir nada y valida el mapa', () => {
  const r = tmp()
  try {
    escribirCsv(r, 'c1', [
      { nombre: 'eventos.csv', cuerpo: B('clave\ne1\n') },
      { nombre: 'mapa.json', cuerpo: B('{"sistema":"x"}') },
    ])
    assert.equal(readFileSync(join(r, 'c1', 'csv', 'eventos.csv'), 'utf8'), 'clave\ne1\n')
    assert.equal((statSync(join(r, 'c1')).mode & 0o777).toString(8), '700')
    assert.throws(() => escribirCsv(r, 'c1', [{ nombre: 'abonos.csv', cuerpo: B('x') }, { nombre: 'otro.csv', cuerpo: B('x') }]), /otro\.csv/)
    assert.equal(existsSync(join(r, 'c1', 'csv', 'abonos.csv')), false)
    assert.throws(() => escribirCsv(r, 'c1', [{ nombre: 'mapa.json', cuerpo: B('no json') }]), /mapa\.json/)
    assert.throws(() => escribirCsv(r, 'c1', [{ nombre: 'mapa.json', cuerpo: Buffer.alloc(1024 * 1024 + 1, 32) }]), /1 MiB/)
    assert.throws(() => escribirCsv(r, 'c1', [{ nombre: '../eventos.csv', cuerpo: B('x') }]))
    assert.throws(() => escribirCsv(r, '../x', [{ nombre: 'eventos.csv', cuerpo: B('x') }]))
  } finally {
    rmSync(r, { recursive: true, force: true })
  }
})

test('subidas: borran simulacion.json; un .csv borra receta y solo mapa.json la conserva', () => {
  const r = tmp()
  try {
    escribirCsv(r, 'c1', [{ nombre: 'eventos.csv', cuerpo: B('clave\n') }])
    writeFileSync(join(r, 'c1', 'receta'), 'villanov\n')
    writeFileSync(join(r, 'c1', 'simulacion.json'), '{"huella":"h","codigo":0}')
    escribirCsv(r, 'c1', [{ nombre: 'mapa.json', cuerpo: B('{}') }])
    assert.equal(existsSync(join(r, 'c1', 'simulacion.json')), false)
    assert.equal(existsSync(join(r, 'c1', 'receta')), true)
    escribirCsv(r, 'c1', [{ nombre: 'gastos.csv', cuerpo: B('clave\n') }])
    assert.equal(existsSync(join(r, 'c1', 'receta')), false)
    writeFileSync(join(r, 'c1', 'simulacion.json'), '{"huella":"h","codigo":0}')
    escribirSql(r, 'c1', { nombre: 'Volcado.SQL', cuerpo: B('select 1;') })
    assert.equal(readFileSync(join(r, 'c1', 'origen.sql'), 'utf8'), 'select 1;')
    assert.equal(existsSync(join(r, 'c1', 'simulacion.json')), false)
    assert.throws(() => escribirSql(r, 'c1', { nombre: 'x.txt', cuerpo: B('a') }), /\.sql/)
    assert.throws(() => escribirSql(r, 'c1', { nombre: 'x.sql', cuerpo: Buffer.alloc(0) }), /vacío/)
  } finally {
    rmSync(r, { recursive: true, force: true })
  }
})

test('leerSimulacion: solo con código 0 o 3; leerMapa; borrarImport', () => {
  const r = tmp()
  try {
    assert.equal(leerSimulacion(r, 'c1'), null)
    mkdirSync(join(r, 'c1', 'csv'), { recursive: true })
    writeFileSync(join(r, 'c1', 'simulacion.json'), '{"huella":"h","codigo":1}')
    assert.equal(leerSimulacion(r, 'c1'), null)
    writeFileSync(join(r, 'c1', 'simulacion.json'), '{"huella":"h","codigo":3,"corrida":"c","reporte":"/x.json","fin":"f"}')
    assert.equal(leerSimulacion(r, 'c1').codigo, 3)
    assert.equal(leerMapa(r, 'c1'), null)
    writeFileSync(join(r, 'c1', 'csv', 'mapa.json'), '{"a":1}')
    assert.equal(leerMapa(r, 'c1').toString('utf8'), '{"a":1}')
    borrarImport(r, 'c1')
    assert.equal(existsSync(join(r, 'c1')), false)
  } finally {
    rmSync(r, { recursive: true, force: true })
  }
})

test('estadoImport: nombres, filas, sql pendiente, días restantes y nunca el contenido', () => {
  const r = tmp()
  try {
    assert.deepEqual(estadoImport(r, 'c1', Date.now()).hayAlgo, false)
    escribirCsv(r, 'c1', [
      { nombre: 'clientes.csv', cuerpo: B('clave,nombre\nc1,"Zacarías Fictiño"\nc2,"Otra, Persona"\n') },
      { nombre: 'mapa.json', cuerpo: B('{}') },
    ])
    escribirSql(r, 'c1', { nombre: 'v.sql', cuerpo: B('select 1;') })
    const hace2 = Date.now() / 1000 - 2 * 86400
    for (const f of ['csv/clientes.csv', 'csv/mapa.json', 'origen.sql']) utimesSync(join(r, 'c1', f), hace2, hace2)
    const e = estadoImport(r, 'c1', Date.now())
    assert.equal(e.hayAlgo, true)
    assert.deepEqual(e.archivos.map((a) => [a.nombre, a.filas]), [['clientes.csv', 2], ['mapa.json', null]])
    assert.equal(e.sql.bytes, 9)
    assert.equal(e.diasRestantes, 5)
    assert.equal(JSON.stringify(e).includes('Zacarías'), false)
  } finally {
    rmSync(r, { recursive: true, force: true })
  }
})

test('recetasDisponibles: solo carpetas con mapa.json y nombre válido', () => {
  const r = tmp()
  try {
    for (const n of ['villanov', 'sin-mapa', 'Mala']) mkdirSync(join(r, n))
    writeFileSync(join(r, 'villanov', 'mapa.json'), '{}')
    writeFileSync(join(r, 'Mala', 'mapa.json'), '{}')
    assert.deepEqual(recetasDisponibles(r), ['villanov'])
    assert.deepEqual(recetasDisponibles(join(r, 'no-existe')), [])
  } finally {
    rmSync(r, { recursive: true, force: true })
  }
})
```

- [ ] **Paso 2: córrela para ver que falla**

Corre: `node --test scripts/ops/consola-import-work.test.mjs`
Esperado: FALLA con «Cannot find module … import-work.mjs».

- [ ] **Paso 3: exporta los ayudantes y escribe el módulo**

En `landing-work.mjs`, cambia `function exigirCliente(` por `export function exigirCliente(` y `function bajo(` por `export function bajo(`.

En `acciones.mjs`, junto a `SALONES`, agrega:

```js
// Carpeta de una receta del importador (scripts/import/recetas/<receta>).
export const RECETA = /^[a-z0-9-]{1,32}$/
```

```js
// scripts/ops/consola/import-work.mjs
// Carpeta de trabajo del importador (diseño consola-importador §2–§3). Rutas ancladas al cliente
// validado; nunca se toma una ruta del formulario. La consola nunca devuelve el contenido de un CSV.
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { filasDe } from '../import-contexto.mjs'
import { RECETA } from './acciones.mjs'
import { bajo, exigirCliente } from './landing-work.mjs'

export const NOMBRES_CSV = ['clientes.csv', 'eventos.csv', 'lineas.csv', 'abonos.csv', 'gastos.csv', 'mapa.json']
export const TOPE_MAPA = 1 * 1024 * 1024
export const DIAS_PURGA = 7
const DIA_MS = 86_400_000

export const dirImport = (raiz, cliente) => bajo(raiz, exigirCliente(cliente))

function asegurar(raiz, cliente) {
  const dir = dirImport(raiz, cliente)
  const csv = join(dir, 'csv')
  mkdirSync(csv, { recursive: true, mode: 0o700 })
  chmodSync(dir, 0o700)
  chmodSync(csv, 0o700)
  return { dir, csv }
}

function escribirAtomico(ruta, cuerpo) {
  const tmp = `${ruta}.tmp`
  writeFileSync(tmp, cuerpo, { mode: 0o600 })
  renameSync(tmp, ruta)
}

/** Recetas con `mapa.json` en `dirRecetas`, ordenadas. Sin carpeta → []. */
export function recetasDisponibles(dirRecetas) {
  if (!existsSync(dirRecetas)) return []
  return readdirSync(dirRecetas)
    .filter((n) => RECETA.test(n) && existsSync(join(dirRecetas, n, 'mapa.json')))
    .sort()
}

/** Guarda el volcado como `origen.sql` y borra la simulación vigente. */
export function escribirSql(raiz, cliente, { nombre, cuerpo }) {
  if (!/\.sql$/i.test(String(nombre ?? ''))) throw new Error('el volcado debe terminar en .sql')
  if (!cuerpo?.length) throw new Error('el volcado está vacío')
  const { dir } = asegurar(raiz, cliente)
  escribirAtomico(join(dir, 'origen.sql'), cuerpo)
  rmSync(join(dir, 'simulacion.json'), { force: true })
}

/** Escribe CSV canónicos y `mapa.json` en `csv/`. Valida todo antes de escribir el primero. */
export function escribirCsv(raiz, cliente, archivos) {
  if (!archivos?.length) throw new Error('falta al menos un archivo')
  const vistos = new Set()
  for (const a of archivos) {
    if (!NOMBRES_CSV.includes(a.nombre))
      throw new Error(`«${a.nombre}» no es un archivo del importador (${NOMBRES_CSV.join(', ')})`)
    if (vistos.has(a.nombre)) throw new Error(`«${a.nombre}» viene dos veces`)
    vistos.add(a.nombre)
    if (a.nombre === 'mapa.json') {
      if (a.cuerpo.length > TOPE_MAPA) throw new Error('mapa.json pasa de 1 MiB')
      try {
        JSON.parse(a.cuerpo.toString('utf8'))
      } catch {
        throw new Error('mapa.json no es JSON válido')
      }
    }
  }
  const { dir, csv } = asegurar(raiz, cliente)
  for (const a of archivos) escribirAtomico(join(csv, a.nombre), a.cuerpo)
  rmSync(join(dir, 'simulacion.json'), { force: true })
  if (archivos.some((a) => a.nombre.endsWith('.csv'))) rmSync(join(dir, 'receta'), { force: true })
}

export function borrarImport(raiz, cliente) {
  rmSync(dirImport(raiz, cliente), { recursive: true, force: true })
}

export function leerSimulacion(raiz, cliente) {
  try {
    const s = JSON.parse(readFileSync(join(dirImport(raiz, cliente), 'simulacion.json'), 'utf8'))
    return s && (s.codigo === 0 || s.codigo === 3) ? s : null
  } catch {
    return null
  }
}

export function leerMapa(raiz, cliente) {
  const ruta = join(dirImport(raiz, cliente), 'csv', 'mapa.json')
  return existsSync(ruta) && lstatSync(ruta).isFile() ? readFileSync(ruta) : null
}

/** Estado legible para la ficha: nombres, filas y fechas. Nunca el contenido. */
export function estadoImport(raiz, cliente, ahoraMs) {
  const dir = dirImport(raiz, cliente)
  const csv = join(dir, 'csv')
  const archivos = []
  let ultimo = 0
  if (existsSync(csv)) {
    for (const nombre of readdirSync(csv).filter((n) => NOMBRES_CSV.includes(n)).sort()) {
      const ruta = join(csv, nombre)
      if (!lstatSync(ruta).isFile()) continue
      const st = statSync(ruta)
      ultimo = Math.max(ultimo, st.mtimeMs)
      const filas = nombre.endsWith('.csv') ? Math.max(0, filasDe(readFileSync(ruta, 'utf8')).length - 1) : null
      archivos.push({ nombre, filas, mtimeMs: st.mtimeMs })
    }
  }
  let sql = null
  const rutaSql = join(dir, 'origen.sql')
  if (existsSync(rutaSql) && lstatSync(rutaSql).isFile()) {
    const st = statSync(rutaSql)
    sql = { bytes: st.size }
    ultimo = Math.max(ultimo, st.mtimeMs)
  }
  const rutaReceta = join(dir, 'receta')
  const receta = existsSync(rutaReceta) ? readFileSync(rutaReceta, 'utf8').trim() : null
  const hayAlgo = existsSync(dir)
  const diasRestantes = ultimo ? Math.max(0, DIAS_PURGA - Math.floor((ahoraMs - ultimo) / DIA_MS)) : null
  return { archivos, sql, simulacion: leerSimulacion(raiz, cliente), receta, diasRestantes, hayAlgo }
}
```

En `config.mjs`, agrega `join` al import de `node:path` y, después de `landingRoot`, agrega:

```js
    // Importador desde la consola (diseño consola-importador §2.1).
    importWork: env.IMPORT_WORK_ROOT ?? '/root/import-work',
    importaciones: env.IMPORT_ROOT ?? '/root/importaciones',
```

Como `recetas` depende de `ops`, calcula `ops` en una constante antes del `return` y agrega `recetas: env.IMPORT_RECETAS ?? join(ops, '../import/recetas'),`.

- [ ] **Paso 4: córrelas para ver que pasan**

Corre: `node --test scripts/ops/consola-import-work.test.mjs scripts/ops/consola-landing-work.test.mjs scripts/ops/consola-base.test.mjs`
Esperado: PASA. La prueba de landing sigue en verde, porque exportar no cambia el comportamiento.

- [ ] **Paso 5: commit**

```bash
node_modules/.bin/prettier --write scripts/ops/consola/import-work.mjs scripts/ops/consola/landing-work.mjs scripts/ops/consola/config.mjs scripts/ops/consola/acciones.mjs scripts/ops/consola-import-work.test.mjs
git add scripts/ops/consola/import-work.mjs scripts/ops/consola/landing-work.mjs scripts/ops/consola/config.mjs scripts/ops/consola/acciones.mjs scripts/ops/consola-import-work.test.mjs
git commit -m "feat(consola): carpeta de trabajo del importador"
```

---

### Task 6: Acciones, pantalla y rutas de «Importar datos»

**Requisitos:** diseño §2.3, §3, §4.2, §4.3 y §4.4; CA-1 a CA-7.

**Archivos:**
- Modificar: `scripts/ops/consola/acciones.mjs`. En `armar()`, antes del `return mal('acción desconocida…')`, agrega el bloque `import-*`. En `SIGNIFICADOS` agrega `import-work-remote.sh`.
- Modificar: `scripts/ops/consola/paginas.mjs`: `CAMPOS`, `REINTENTABLES`, `NOMBRE_ACCION`, la función nueva `importDe`, `accionesDe`, `principal`, `revision` y `trabajo`.
- Modificar: `scripts/ops/consola/servidor.mjs`: imports, `principal()`, `revisar()`, `ejecutar()` y rutas.
- Modificar: `scripts/ops/consola-acciones.test.mjs` y `scripts/ops/consola-servidor.test.mjs`.

**Interfaces:**
- Consume: todo lo de Task 5, `resumenLineas` (Task 1) y `trabajos.lanzar/enCurso`, que ya existen.
- Produce:
  - `armar('import-convertir', { cliente, receta })` → `import-work-remote.sh <c> convertir consola <receta>`.
  - `armar('import-simular', { cliente })` → `… dry-run consola`.
  - `armar('import-cargar', { cliente, confirmacion })` → `… apply consola`, con error si `confirmacion !== cliente`.
  - `paginas.principal({ …, importWork, recetas })`.
  - `paginas.revision({ …, importacion })`, donde `importacion = { vigente: boolean, fin?: string, lineas: string[] }`.

- [ ] **Paso 1: escribe las pruebas que fallan**

En `scripts/ops/consola-acciones.test.mjs`, junto a «armar landing-simular y landing-publicar», con el mismo `preparar()` y `ctx`:

```js
test('armar import-convertir, import-simular e import-cargar', () => {
  const { tmp, ops, ctx } = preparar()
  try {
    const conv = armar('import-convertir', { cliente: 'c1', receta: 'villanov' }, ctx)
    assert.equal(conv.ok, true)
    assert.equal(conv.pasos[0].script, join(ops, 'import-work-remote.sh'))
    assert.deepEqual(conv.pasos[0].args, ['c1', 'convertir', 'consola', 'villanov'])
    assert.equal(armar('import-convertir', { cliente: 'c1', receta: '../x' }, ctx).ok, false)
    assert.deepEqual(armar('import-simular', { cliente: 'c1' }, ctx).pasos[0].args, ['c1', 'dry-run', 'consola'])
    assert.match(armar('import-cargar', { cliente: 'c1', confirmacion: 'otro' }, ctx).error, /escribe «c1»/)
    assert.deepEqual(armar('import-cargar', { cliente: 'c1', confirmacion: 'c1' }, ctx).pasos[0].args, ['c1', 'apply', 'consola'])
    assert.equal(armar('import-simular', { cliente: 'nadie' }, ctx).ok, false)
    assert.equal(significado('/x/import-work-remote.sh', 2), 'uso o simulación vigente distinta')
    assert.equal(significado('/x/import-work-remote.sh', 3), 'lista con avisos o rechazos')
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
})
```

Ajusta los nombres de `preparar()` (por ejemplo, `{ tmp, ops, ctx }`) a lo que de verdad devuelve en ese archivo; lee la prueba de landing en la línea ~441 y cópiala.

En `scripts/ops/consola-servidor.test.mjs`:

1. En `before()`, después de los dobles que ya hay, agrega lo siguiente y suma las claves nuevas al `cfg` de `crearServidor`:

```js
  escribir('import-work-remote.sh', '[[ -f "$LLAMADAS/importfalla" ]] && exit 1; echo "importación: ok"')
  mkdirSync(join(tmp, 'recetas', 'villanov'), { recursive: true })
  writeFileSync(join(tmp, 'recetas', 'villanov', 'mapa.json'), '{}')
```

```js
      importWork: join(tmp, 'import-work'),
      importaciones: join(tmp, 'importaciones'),
      recetas: join(tmp, 'recetas'),
```

2. Al final del archivo:

```js
const IW = () => join(tmp, 'import-work', 'c1')
const subir = (ruta, partes, extra = {}) => {
  const b = '----imp'
  return pedir({
    metodo: 'POST',
    ruta,
    tipo: `multipart/form-data; boundary=${b}`,
    cuerpo: multipart(b, [{ name: 'token', data: TOKEN }, ...partes]),
    ...extra,
  })
}

test('importar: subir CSV y mapa escribe; nombre ajeno → 400 sin escribir; sin token → 403', async () => {
  const sin = await subir('/import/c1/csv', [{ name: 'archivos', filename: 'eventos.csv', data: 'clave\n' }], { origen: null })
  assert.equal(sin.status, 403)
  const mal = await subir('/import/c1/csv', [
    { name: 'archivos', filename: 'eventos.csv', data: 'clave\n' },
    { name: 'archivos', filename: 'notas.csv', data: 'x' },
  ])
  assert.equal(mal.status, 400)
  assert.equal(existsSync(join(IW(), 'csv', 'eventos.csv')), false)
  const ok = await subir('/import/c1/csv', [
    { name: 'archivos', filename: 'clientes.csv', data: 'clave,nombre\nc1,Zacarías Fictiño\n' },
    { name: 'archivos', filename: 'eventos.csv', data: 'clave,cliente,estado,fecha\ne1,c1,5,2024-01-01\n' },
    { name: 'archivos', filename: 'mapa.json', data: '{"sistema":"x"}' },
  ])
  assert.equal(ok.status, 303)
  const r = await pedir()
  assert.match(r.texto, /Importar datos/)
  assert.match(r.texto, /clientes\.csv/)
  assert.doesNotMatch(r.texto, /Zacarías/)
})

test('importar: GET mapa descarga solo mapa.json; no hay ruta para CSV', async () => {
  const m = await pedir({ ruta: '/import/c1/mapa', origen: null, binario: true })
  assert.equal(m.status, 200)
  assert.match(m.headers['content-disposition'] ?? '', /mapa\.json/)
  assert.equal(m.texto, '{"sistema":"x"}')
  const c = await pedir({ ruta: '/import/c1/clientes.csv', origen: null })
  assert.equal(c.status, 404)
})

test('importar: subir SQL con receta lanza Convertir; receta mala o extensión mala → 400', async () => {
  const mala = await subir('/import/c1/sql', [
    { name: 'receta', data: 'otra' },
    { name: 'sql', filename: 'v.sql', data: 'select 1;' },
  ])
  assert.equal(mala.status, 400)
  const ext = await subir('/import/c1/sql', [
    { name: 'receta', data: 'villanov' },
    { name: 'sql', filename: 'v.txt', data: 'select 1;' },
  ])
  assert.equal(ext.status, 400)
  const ok = await subir('/import/c1/sql', [
    { name: 'receta', data: 'villanov' },
    { name: 'sql', filename: 'v.sql', data: 'select 1;' },
  ])
  assert.equal(ok.status, 303, ok.texto.slice(0, 300))
  assert.match(ok.headers.location ?? '', /\/trabajo\/.*-import-convertir-c1$/)
  await hasta(() => lineas('import-work-remote.sh').some((l) => l === 'c1 convertir consola villanov'))
})

test('importar: Cargar sin simulación no ofrece Ejecutar; con simulación pide el nombre y corre apply', async () => {
  await hasta(async () => !(await pedir()).texto.includes('Hay un trabajo en curso'))
  rmSync(join(IW(), 'simulacion.json'), { force: true })
  const sin = await post('/revisar', { accion: 'import-cargar', cliente: 'c1' })
  assert.match(sin.texto, /Simula primero/)
  assert.doesNotMatch(sin.texto, /action="\/ejecutar"/)
  const rep = join(tmp, 'importaciones', 'c1', 'reportes', 'r.json')
  mkdirSync(join(tmp, 'importaciones', 'c1', 'reportes'), { recursive: true })
  writeFileSync(rep, JSON.stringify({ v: 1, conteos: { eventos: { leidas: 1, entran: 1 } }, incidencias: [] }))
  mkdirSync(IW(), { recursive: true })
  writeFileSync(join(IW(), 'simulacion.json'), JSON.stringify({ huella: 'h', codigo: 0, corrida: 'r', reporte: rep, fin: '2026-11-14T00:00:00Z' }))
  const con = await post('/revisar', { accion: 'import-cargar', cliente: 'c1' })
  assert.match(con.texto, /eventos: leídas 1, entran 1/)
  assert.match(con.texto, /Escribe «c1» para confirmar/)
  const malo = await post('/ejecutar', { accion: 'import-cargar', cliente: 'c1', confirmacion: 'C1' })
  assert.equal(malo.status, 400)
  const bien = await post('/ejecutar', { accion: 'import-cargar', cliente: 'c1', confirmacion: 'c1' })
  assert.equal(bien.status, 303)
  await hasta(() => lineas('import-work-remote.sh').some((l) => l === 'c1 apply consola'))
})

test('importar: /ejecutar import-cargar sin simulación → 400 aunque la confirmación esté bien', async () => {
  await hasta(async () => !(await pedir()).texto.includes('Hay un trabajo en curso'))
  rmSync(join(IW(), 'simulacion.json'), { force: true })
  const r = await post('/ejecutar', { accion: 'import-cargar', cliente: 'c1', confirmacion: 'c1' })
  assert.equal(r.status, 400)
  assert.match(r.texto, /Simula primero/)
})

test('importar: Borrar archivos borra la carpeta; con un trabajo en curso → 409', async () => {
  await hasta(async () => !(await pedir()).texto.includes('Hay un trabajo en curso'))
  mkdirSync(join(IW(), 'csv'), { recursive: true })
  writeFileSync(join(IW(), 'csv', 'eventos.csv'), 'clave\n')
  const ok = await post('/import/c1/borrar', {})
  assert.equal(ok.status, 303)
  assert.equal(existsSync(IW()), false)
})
```

Para el 409, agrega un caso que lance antes un trabajo largo, como los de `upgrade-remote.sh` con `DORMIR_UP` que ya usan otras pruebas: mientras corre, `POST /import/c1/borrar` y `POST /import/c1/sql` responden 409, y la carpeta y `origen.sql` no cambian. Copia el patrón de la prueba existente que comprueba «un trabajo a la vez».

- [ ] **Paso 2: córrelas para ver que fallan**

Corre: `node --test scripts/ops/consola-acciones.test.mjs scripts/ops/consola-servidor.test.mjs`
Esperado: FALLAN los casos nuevos («acción desconocida», 404 en `/import/…`).

- [ ] **Paso 3: `acciones.mjs`**

Antes de `return mal(\`acción desconocida: «${accion}»\`)`:

```js
  if (accion === 'import-convertir' || accion === 'import-simular' || accion === 'import-cargar') {
    const cliente = campo(campos, 'cliente')
    // staging sí puede ensayar: solo exige estar en la lista (como la página pública).
    if (!CLIENTE.test(cliente) || !dirDe(ctx, cliente))
      return mal(`no existe la instalación «${cliente}»`)
    // La confirmación es exacta (sin recortar) y solo se exige al cargar.
    if (accion === 'import-cargar' && String(campos?.confirmacion ?? '') !== cliente)
      return mal(`escribe «${cliente}» para confirmar la carga`)
    let args
    if (accion === 'import-convertir') {
      const receta = campo(campos, 'receta')
      if (!RECETA.test(receta)) return mal(`receta inválida: «${receta}»`)
      args = [cliente, 'convertir', 'consola', receta]
    } else {
      args = [cliente, accion === 'import-cargar' ? 'apply' : 'dry-run', 'consola']
    }
    return {
      ok: true,
      cliente,
      pasos: [{ script: s('import-work-remote.sh'), args, largo: true, secreto: false }],
    }
  }
```

En `SIGNIFICADOS`:

```js
  'import-work-remote.sh': {
    0: 'lista',
    1: 'error, guardia o candado; nada cargado',
    2: 'uso o simulación vigente distinta',
    3: 'lista con avisos o rechazos',
  },
```

- [ ] **Paso 4: `paginas.mjs`**

1. Agrega a `CAMPOS`:

```js
  'import-convertir': ['cliente', 'receta'],
  'import-simular': ['cliente'],
  // La confirmación no se guarda: el reintento vuelve a pedirla.
  'import-cargar': ['cliente'],
```

Agrega `'import-convertir', 'import-simular', 'import-cargar'` a `REINTENTABLES`, y a `NOMBRE_ACCION`:

```js
  'import-convertir': 'Importar: convertir',
  'import-simular': 'Importar: simular',
  'import-cargar': 'Importar: cargar',
```

2. Agrega la función nueva, junto a `landingDe`:

```js
const DIRECTAS = ['landing-simular', 'import-simular', 'import-convertir']

function importDe(token, fila, est, recetas, enCurso, zona) {
  const c = fila.etiqueta
  const e = est ?? { archivos: [], sql: null, simulacion: null, receta: null, diasRestantes: null, hayAlgo: false }
  const lista = e.archivos.length
    ? `<ul>${e.archivos
        .map((a) => `<li><code>${esc(a.nombre)}</code>${a.filas === null ? '' : `: ${a.filas} filas`} · ${esc(fechaHora(a.mtimeMs, zona))}</li>`)
        .join('')}</ul>`
    : '<p class="muted">Sin CSV en la carpeta de trabajo.</p>'
  const tieneMapa = e.archivos.some((a) => a.nombre === 'mapa.json')
  const tieneEventos = e.archivos.some((a) => a.nombre === 'eventos.csv')
  const opciones = recetas.map((r) => `<option>${esc(r)}</option>`).join('')
  return [
    '<h4>Importar datos</h4>',
    '<p class="muted">La consola no muestra el contenido de los archivos. Se borran solos al terminar una carga, con «Borrar archivos» o a los 7 días.</p>',
    e.diasRestantes === null ? '' : `<p>Se borran solos en ${e.diasRestantes} días.</p>`,
    e.receta ? `<p>Convertidos con la receta <code>${esc(e.receta)}</code>.</p>` : '',
    e.sql ? `<p>Hay un volcado sin convertir (${e.sql.bytes} bytes).</p>` : '',
    lista,
    e.simulacion
      ? `<p>Simulación vigente: ${esc(e.simulacion.fin)}, ${e.simulacion.codigo === 0 ? 'lista' : 'lista con avisos o rechazos'}.</p>`
      : '<p class="muted">Sin simulación vigente.</p>',
    enCurso ? '<p class="muted">Hay un trabajo en curso: no se puede subir, simular, cargar ni borrar ahora.</p>' : '',
    enCurso || !recetas.length
      ? ''
      : formularioMulti(
          `/import/${encodeURIComponent(c)}/sql`,
          token,
          `<p class="campo"><label>Receta<br><select name="receta">${opciones}</select></label></p>` +
            '<p class="campo"><label>Volcado .sql (hasta 40 MiB)<br><input type="file" name="sql" accept=".sql" required></label></p>',
          'Subir y convertir',
        ),
    enCurso
      ? ''
      : formularioMulti(
          `/import/${encodeURIComponent(c)}/csv`,
          token,
          '<p class="campo"><label>CSV canónicos o mapa.json<br><input type="file" name="archivos" accept=".csv,.json" multiple required></label></p>',
          'Subir CSV o mapa',
        ),
    tieneMapa
      ? `<p><a href="/import/${encodeURIComponent(c)}/mapa">Descargar mapa.json</a>. Ajusta <code>usuarioPorDefecto</code>, <code>vendedores</code> y <code>salones</code> antes de simular.</p>`
      : '',
    enCurso || !tieneEventos || !tieneMapa
      ? ''
      : formulario('/ejecutar', token, [oculto('accion', 'import-simular'), oculto('cliente', c)].join('\n'), 'Simular'),
    enCurso || !e.simulacion
      ? ''
      : formulario('/revisar', token, [oculto('accion', 'import-cargar'), oculto('cliente', c)].join('\n'), 'Cargar'),
    enCurso || !e.hayAlgo
      ? ''
      : formulario(`/import/${encodeURIComponent(c)}/borrar`, token, '', 'Borrar archivos'),
  ].join('\n')
}
```

3. `accionesDe(token, fila, ficha, { work, enCurso, imp, recetas, zona } = {})`: después de `landingDe(...)`, agrega `importDe(token, fila, imp, recetas ?? [], enCurso, zona)`. En `principal({ …, importWork = {}, recetas = [], … })`, pasa `imp: importWork[f.etiqueta], recetas, zona` al llamar a `accionesDe`.

4. `revision({ …, importacion })`: después del bloque `if (simulacion) {…}`, agrega:

```js
  if (importacion) {
    bloques.push(
      tarjeta(
        importacion.vigente ? `Simulación vigente del ${importacion.fin}` : 'Simula primero',
        importacion.vigente
          ? `<pre>${esc(importacion.lineas.join('\n'))}</pre><p>Antes de cargar se saca un respaldo. Una carga solo se deshace restaurando ese respaldo en una instalación limpia.</p>`
          : '<p>No hay una simulación vigente de estos archivos (o cambiaron después de simular). Vuelve a la ficha y pulsa «Simular».</p>',
      ),
    )
  }
```

Cambia `simBloquea` para que también bloquee sin simulación vigente:

```js
  const simBloquea =
    (simulacion && !(simulacion.code === 0 || (accion === 'landing-publicar' && simulacion.code === 3))) ||
    (importacion && !importacion.vigente)
```

Dentro de `if (simBloquea)`, el mensaje para `import-cargar` es «No se puede cargar: simula primero.». La confirmación escrita sirve igual para `baja` e `import-cargar`: cambia `...(accion === 'baja' ? [entrada(...)] : [])` por `...(accion === 'baja' || accion === 'import-cargar' ? [entrada(...)] : [])`.

5. `trabajo()`: cambia `const rutaReintento = info.accion === 'landing-simular' ? '/ejecutar' : '/revisar'` por `const rutaReintento = DIRECTAS.includes(info.accion) ? '/ejecutar' : '/revisar'`. El texto del reintento directo queda: «Vuelve a correr con la carpeta de trabajo actual.».

- [ ] **Paso 5: `servidor.mjs`**

1. Imports:

```js
import { resumenLineas } from '../import-resumen.mjs'
import {
  borrarImport,
  escribirCsv,
  escribirSql,
  estadoImport,
  leerMapa,
  leerSimulacion,
  recetasDisponibles,
} from './import-work.mjs'
```

Dentro de `crearServidor`, junto a `landingWork`:

```js
  const importWork = cfg.importWork ?? '/root/import-work'
  const dirRecetas = cfg.recetas ?? join(cfg.ops, '../import/recetas')
  /** Resumen de la simulación vigente para la revisión de «Cargar». */
  function importacionDe(cliente) {
    const s = leerSimulacion(importWork, cliente)
    if (!s) return { vigente: false, lineas: [] }
    let rep = null
    try {
      rep = JSON.parse(readFileSync(s.reporte, 'utf8'))
    } catch {
      // Sin reporte legible: se muestra la simulación sin detalle.
    }
    return { vigente: true, fin: s.fin, lineas: rep ? resumenLineas(rep, { incidencias: false }) : ['(el reporte no se pudo leer)'] }
  }
```

2. En `principal()`, junto a `landingPorCliente`:

```js
    const importPorCliente = Object.create(null)
    for (const f of toma.filas) {
      try {
        importPorCliente[f.etiqueta] = estadoImport(importWork, f.etiqueta, ahora())
      } catch {
        importPorCliente[f.etiqueta] = null
      }
    }
```

Pasa `importWork: importPorCliente, recetas: recetasDisponibles(dirRecetas)` a `paginas.principal`.

3. En `revisar()`, la confirmación de revisión vale para `baja` y para `import-cargar`: `accion === 'baja' || accion === 'import-cargar' ? { ...campos, confirmacion: String(campos.cliente ?? '').trim() } : campos`. Antes de `enviar(res, 200, paginas.revision(...))`, agrega `const importacion = accion === 'import-cargar' ? importacionDe(r.cliente) : null` y pásalo a `paginas.revision({ …, importacion })`.

4. En `ejecutar()`, después de `if (!r.ok) …`:

```js
    if (accion === 'import-cargar' && !leerSimulacion(importWork, r.cliente))
      return principal(res, { status: 400, error: 'Simula primero: no hay una simulación vigente de estos archivos.' })
```

5. Rutas. En GET, antes del `/trabajo/`:

```js
        const gm = /^\/import\/([^/]+)\/mapa$/.exec(ruta)
        if (gm) {
          const cliente = clienteDeLista(decodeURIComponent(gm[1]))
          const bytes = cliente ? leerMapa(importWork, cliente) : null
          if (!bytes) return pagina(res, 404, 'No existe', 'No hay mapa.json en la carpeta de trabajo.')
          res.writeHead(200, {
            ...ENCABEZADOS,
            'Content-Type': 'application/json; charset=utf-8',
            'Content-Disposition': 'attachment; filename="mapa.json"',
            'Content-Length': bytes.length,
          })
          return res.end(req.method === 'HEAD' ? undefined : bytes)
        }
```

En POST, después de las rutas de landing:

```js
      const imp = /^\/import\/([^/]+)\/(sql|csv|borrar)$/.exec(ruta)
      if (imp) {
        const cliente = clienteDeLista(decodeURIComponent(imp[1]))
        if (!cliente) return pagina(res, 400, 'No se pudo', 'instalación desconocida')
        // Nada se escribe ni se borra con un trabajo en curso (diseño §3.1 y §3.4).
        const t = await trabajos.enCurso()
        if (t) return ocupado(res, t)
        try {
          if (imp[2] === 'borrar') {
            borrarImport(importWork, cliente)
            return redirigir(res, '/')
          }
          if (imp[2] === 'csv') {
            const files = (params.files ?? []).filter((x) => x.field === 'archivos')
            escribirCsv(importWork, cliente, files.map((x) => ({ nombre: x.filename, cuerpo: x.data })))
            return redirigir(res, '/')
          }
          const receta = String(params.get('receta') ?? '')
          if (!recetasDisponibles(dirRecetas).includes(receta))
            return pagina(res, 400, 'No se pudo', `no existe la receta «${receta}»`)
          const file = (params.files ?? []).find((x) => x.field === 'sql')
          if (!file) return pagina(res, 400, 'No se pudo', 'falta el volcado .sql')
          const r = acciones.armar('import-convertir', { cliente, receta }, ctx())
          if (!r.ok) return pagina(res, 400, 'No se pudo', r.error)
          escribirSql(importWork, cliente, { nombre: file.filename, cuerpo: file.data })
          let lanzado
          try {
            lanzado = await trabajos.lanzar('import-convertir', cliente, r.pasos, { cliente, receta })
          } catch (e) {
            if (e.message !== 'ocupado') throw e
            // Otro trabajo ganó la carrera: no se deja un .sql huérfano.
            rmSync(join(importWork, cliente, 'origen.sql'), { force: true })
            return ocupado(res, await trabajos.enCurso())
          }
          return redirigir(res, `/trabajo/${lanzado.id}`)
        } catch (err) {
          return pagina(res, 400, 'No se pudo', err?.message ?? String(err))
        }
      }
```

Agrega `rmSync` al import de `node:fs`. Si el multipart pasa de 40 MiB, `leerCuerpo` ya responde 413 con «el formulario pasa de 40 MiB». Cambia ese texto a «el formulario pasa de 40 MiB; para un volcado más grande usa importar.sh desde la Mac» solo si la ruta empieza con `/import/`. Como `leerCuerpo` no conoce la ruta, pásale `ruta` como segundo parámetro.

- [ ] **Paso 6: córrelas para ver que pasan**

Corre: `node --test scripts/ops/*.test.mjs`
Esperado: PASA toda la suite de la consola, también las pruebas que ya había de landing, baja y alta.

- [ ] **Paso 7: commit**

```bash
node_modules/.bin/prettier --write scripts/ops/consola/acciones.mjs scripts/ops/consola/paginas.mjs scripts/ops/consola/servidor.mjs scripts/ops/consola-acciones.test.mjs scripts/ops/consola-servidor.test.mjs
git add scripts/ops/consola/acciones.mjs scripts/ops/consola/paginas.mjs scripts/ops/consola/servidor.mjs scripts/ops/consola-acciones.test.mjs scripts/ops/consola-servidor.test.mjs
git commit -m "feat(consola): importar datos desde la ficha (convertir, simular, cargar y borrar)"
```

---

### Task 7: Comando `/revisar-importacion`

**Requisitos:** diseño §11.2 y CA-9.

**Archivos:**
- Crear: `.claude/skills/revisar-importacion/SKILL.md`

**Interfaces:**
- Consume: `import-work-remote.sh <instalación> contexto` (Task 3), por ssh; las reglas del importador (`docs/superpowers/specs/2026-11-07-importador-design.md` §3 y §4) y `src/import/mapa.ts` y `src/import/valores.ts`.

- [ ] **Paso 1: escribe el skill**

````markdown
---
name: revisar-importacion
description: Revisa con IA una importación preparada en la consola de Cita Ágil (paquete de contexto sin datos personales) y propone un mapa.json corregido. Úsalo solo cuando el usuario escriba /revisar-importacion.
argument-hint: <instalación> [--host <alias>]
disable-model-invocation: true
---

# /revisar-importacion

Diseño: `docs/superpowers/specs/2026-11-14-consola-importador-design.md` §11.

Argumentos del usuario:

$ARGUMENTS

## Reglas que no se rompen

- Solo lees el **paquete de contexto**. Nunca pidas, leas ni copies los CSV, el `.sql` ni filas completas, y nunca corras `cat`, `scp` ni `ssh` sobre `/root/import-work/*/csv/*.csv` ni sobre `origen.sql`.
- No simulas, no cargas y no borras. Eso se hace desde la consola.
- Subir el mapa corregido es la **única** escritura, y solo con un «sí» explícito del operador en este turno.
- Si el paquete trae algo que parece un dato personal (un nombre propio o un teléfono en `valores` o `fechas`), no lo repitas: avisa que la lista cerrada de `import-contexto.mjs` tiene un hueco y sigue sin citarlo.

## Pasos

1. **Argumentos.** `<instalación>` cumple `^[a-z0-9-]+$` (si no, pídela). `--host` va por omisión en `lebytek-vps`.
2. **Trae el paquete:**

   ```bash
   ssh <host> bash /opt/citaagil/ops/scripts/ops/import-work-remote.sh <instalación> contexto > "$SCRATCH/contexto-<instalación>.json"
   ```

   `$SCRATCH` es el scratchpad de la sesión. Si sale 1, no hay archivos en la carpeta de trabajo: dilo y termina. Si `destino` es `null`, avisa que no se pudieron leer los salones y usuarios y revisa sin esa parte.
3. **Lee las reglas:** el diseño del importador §3 (mapa) y §4 (traducción), y `src/import/mapa.ts` y `src/import/valores.ts` para los valores válidos de cada traducción.
4. **Revisa**, en este orden:
   1. Si `simulacion` es `null`, dilo: «no hay simulación vigente; reviso solo el mapa y los valores».
   2. **Valores sin traducción:** por cada clave de `valores` que traduce el mapa (`eventos.estado` → `valores.estadoEvento`, `abonos.estado` → `estadoAbono`, `gastos.estado` → `estadoGasto`, `abonos.metodo` y `gastos.metodo` → `metodo`, `gastos.categoria` → `categoria`), lista los valores que no están en el mapa y no tienen comodín, con su conteo. Recuerda que la celda vacía tiene su regla propia en `metodo`, `estadoAbono` y `estadoGasto`.
   3. **Comodines que esconden algo:** un `"*"` que se lleva más del 20 % de las filas de esa columna. Da el porcentaje.
   4. **Vendedores y salones:** valores de `eventos.vendedor` que no están en `mapa.vendedores` (caerán en `usuarioPorDefecto`, con aviso); correos del mapa (`usuarioPorDefecto` y `vendedores`) que no están en `destino.usuarios`; salones del mapa que no están en `destino.salones`, y valores de `eventos.salon` y `gastos.salon` sin traducción.
   5. **Fechas:** formatos de `fechas.*.ejemplos` que no cuadran con `mapa.formatos.fecha` u `hora`, celdas vacías en columnas obligatorias (`eventos.fecha`, `abonos.fecha`, `gastos.fecha`) y mínimos o máximos absurdos (antes de 2000 o después de dentro de 3 años).
   6. **Reporte**, si lo hay: rechazos agrupados por `codigo` con su conteo; avisos; `canceladosConDinero`; `apartadosSinAbono` que vencen en menos de 14 días, y los totales (`totales.*`) que el operador debe cuadrar con el sistema anterior. Los dices; no los inventas.
5. **Dictamen**, en español llano, con viñetas cortas y uno de tres veredictos al final:
   - **Listo para cargar:** no hay nada en 4.2, 4.4 ni 4.5 que rechace filas, y lo del reporte está explicado.
   - **Corrige el mapa:** escribe el mapa propuesto en `$SCRATCH/mapa-<instalación>.json`. Parte de `contexto.mapa` y cambia **solo** lo necesario: traducciones faltantes, `usuarioPorDefecto`, `vendedores` y `salones` con valores de `destino`. Muestra el diff (`diff -u`). Para lo que no puedas decidir (por ejemplo, a qué estado va el código `7`), deja la decisión al operador con las opciones válidas.
   - **Hay que revisar el sistema anterior:** cuando el problema está en los datos y no en el mapa. Da las claves de origen del reporte, nunca el contenido.
6. **Subir el mapa**, solo si el veredicto es «Corrige el mapa». Pregunta: «¿Subo este mapa a la carpeta de trabajo de <instalación>? Borra la simulación vigente y tendrás que volver a simular.» Con un «sí»:

   ```bash
   scp "$SCRATCH/mapa-<instalación>.json" <host>:/root/import-work/<instalación>/csv/mapa.json
   ssh <host> rm -f /root/import-work/<instalación>/simulacion.json
   ```

   Después di: «Listo. Vuelve a simular desde la consola antes de cargar.» Sin un «sí», di que puede subirlo desde la consola con «Subir CSV o mapa».
````

- [ ] **Paso 2: comprueba el formato**

Corre: `node_modules/.bin/prettier --check .claude/skills/revisar-importacion/SKILL.md && node scripts/docs/check.mjs`
Esperado: sin cambios pendientes y `docs:check OK`. Si prettier quiere reformatear, corre `--write` y revisa que no rompa los bloques.

- [ ] **Paso 3: commit**

```bash
git add .claude/skills/revisar-importacion/SKILL.md
git commit -m "feat(agent): /revisar-importacion revisa el paquete sin datos personales"
```

---

### Task 8: Documentación y parche r19

**Requisitos:** diseño §9; AGENTS.md «Cierre»; `docs/agent/playbook.md` → «Documentar una entrega».

**Archivos:**
- Modificar: `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md`: historial (fila r19), D-29 en §1.3 y la viñeta «Consola del operador» en §10.
- Modificar: `docs/decisions.md`, fila D-29.
- Modificar: `docs/superpowers/specs/2026-11-07-importador-design.md`: la decisión «¿Dónde vive el archivo del cliente?», la nota de «Consola del operador» en §1.2, §6 y §11.
- Modificar: `docs/superpowers/specs/2026-11-06-consola-operador-design.md`: anota el parche 4.
- Modificar: `docs/tecnica/operacion.md`: tabla de scripts, tabla de acciones de la consola, «Importar datos de un sistema anterior» y cron.
- Modificar: `docs/tecnica/importacion.md` y `docs/funciones/importacion.md`: la ruta de la consola, si describen el flujo.
- Modificar: `docs/agent/README.md`, con una línea de `/revisar-importacion`.
- Modificar: `CHANGELOG.md` → «Sin publicar» → «Para el operador».

- [ ] **Paso 1: aplica el parche al spec de producto**

1. En el historial, después de r18, agrega esta fila:

```text
| r19 | 2026-11-14 | Consola: importar datos del sistema anterior (volcado SQL con receta o CSV canónicos) desde la carpeta de trabajo `/root/import-work/<cliente>/`, aprobado con `docs/superpowers/specs/2026-11-14-consola-importador-design.md` (parche 4 del diseño de consola). Amplía D-29 y la viñeta de la consola en §10. Los archivos se borran al cargar, a mano o a los 7 días; la consola nunca muestra su contenido. No agrega D-xx ni CA-xx. |
```

2. En **D-29 (§1.3)**, después de la oración de la página pública, agrega el texto de §9.1 punto 1 del diseño. Cambia «De cada instalación lee solo conteos, fechas, salud y configuración no secreta: nunca datos de los clientes del salón» por «De cada instalación lee solo conteos, fechas, salud y configuración no secreta, y nunca muestra datos de los clientes del salón».
3. En **§10, viñeta Consola**, después de la frase de la página pública, agrega: «También importa los datos del sistema anterior con `import-work-remote.sh` (convertir, dry-run y apply desde `/root/import-work/<cliente>/`; la carga exige una simulación vigente de los mismos archivos y confirmación escrita) y purga esa carpeta a los 7 días con `import-work-purga.sh`.»
4. En `docs/decisions.md`, actualiza la fila D-29 con lo mismo, en una oración.

- [ ] **Paso 2: diseños anteriores**

- Importador:
  - Decisión «¿Dónde vive el archivo del cliente?»: agrega «Ampliación 2026-11-14: si se usa la consola, también en `/root/import-work/<cliente>/` hasta la carga o 7 días (diseño consola-importador §8).»
  - §1.2: la nota «Consola del operador. No lanza el importador…» pasa a ser «Consola del operador: lanza el importador desde el parche 4 (`docs/superpowers/specs/2026-11-14-consola-importador-design.md`).»
  - §6: la última viñeta pasa a ser «La consola guarda los archivos pero nunca muestra su contenido (D-29, r19).»
  - §11: quita la viñeta «Lanzar el importador desde la consola del operador…».
- Consola: en la lista de parches, o junto a la nota del parche 3, agrega «Parche 4 (2026-11-14): importar datos del sistema anterior; diseño `2026-11-14-consola-importador-design.md`.»

- [ ] **Paso 3: `docs/tecnica/operacion.md`**

- Tabla de scripts: filas de `import-work-remote.sh` (VPS; uso de §4.1; «lo lanza la consola: Convertir, Simular y Cargar; `contexto` lo usa `/revisar-importacion`») y de `import-work-purga.sh` (VPS; `import-work-purga.sh [--dias N]`; «cron diario 3:45; borra `/root/import-work/<cliente>/` con 7 días sin subidas»).
- Fila de `subir-ops.sh`: «también copia `scripts/import/` sin `tests/`» y la purga en el cron.
- Tabla de acciones de la consola: filas «Importar: convertir», «Importar: simular» e «Importar: cargar», con el comando y la revisión de §4.2 y §4.3.
- «Importar datos de un sistema anterior»: un apartado nuevo al principio, «Desde la consola (camino habitual)», con estos pasos:
  1. subir el `.sql` con su receta, o los CSV;
  2. descargar el mapa, ajustar `usuarioPorDefecto`, `vendedores` y `salones`, y subirlo;
  3. Simular;
  4. opcional: `/revisar-importacion <instalación>` en Claude Code;
  5. Cargar con confirmación;
  6. los archivos se borran solos.

  Los pasos que ya existen pasan a «Desde la Mac (volcados de más de 40 MiB o una receta nueva)».
- La lista de cron: agrega la purga.

- [ ] **Paso 4: el resto**

- `docs/tecnica/importacion.md` y `docs/funciones/importacion.md`: si describen dónde se corre, agrega una oración que remita a operación → «Desde la consola».
- `docs/agent/README.md`: «`/revisar-importacion <instalación>`: revisa con IA una importación preparada en la consola, sin datos personales (diseño consola-importador §11).»
- `CHANGELOG.md`, «Sin publicar» → «Para el operador»: «- Consola: importar datos del sistema anterior desde la ficha (SQL con receta o CSV), simular y cargar con confirmación; los archivos se borran solos. Revisión opcional con `/revisar-importacion`.»

- [ ] **Paso 5: verifica**

Corre: `node scripts/docs/check.mjs && node_modules/.bin/prettier --check docs CHANGELOG.md .claude/skills`
Esperado: `docs:check OK` y sin cambios pendientes de formato. Si prettier marca algo, corre `--write` solo sobre esos archivos.

- [ ] **Paso 6: commit**

```bash
git add docs CHANGELOG.md
git commit -m "docs(spec): r19, D-29 con el importador en la consola y docs del área"
```

---

### Task 9: Verificación completa y puerta en el VPS

**Requisitos:** CA 1–9; AGENTS.md «Cierre».

- [ ] **Paso 1: suite local**

Corre:

```bash
node --test scripts/ops/*.test.mjs
shellcheck scripts/ops/*.sh scripts/ops/lib/*.sh scripts/ops/tests/*.sh scripts/import/*.sh scripts/import/tests/*.sh
docker run --rm -v "$PWD":/w -w /w bash:5 bash -c 'apk add --no-cache git > /dev/null; bash scripts/ops/tests/run.sh && bash scripts/import/tests/run.sh'
node_modules/.bin/eslint scripts/ops
node_modules/.bin/prettier --check scripts/ops .claude/skills docs CHANGELOG.md
node scripts/docs/check.mjs
```

Esperado: todo en verde. Si no hay Docker, corre `run.sh` con un bash ≥ 4 local o deja que lo cubra CI; en el cierre anota qué no corrió.

- [ ] **Paso 2: PR**

Sube la rama y abre el PR solo si el usuario lo pide. Si lo abre, sigue las reglas de la app de escritorio (`get_status` y `bind_pr`) y lee el CI. No hagas merge sin su OK.

- [ ] **Paso 3: puerta en el VPS (solo con el OK del usuario en ese momento)**

1. `bash scripts/ops/subir-ops.sh --host lebytek-vps` desde el commit integrado. Comprueba `crontab -l | grep import-work-purga` y `ls /opt/citaagil/ops/scripts/import/recetas/villanov/mapa.json`.
2. Túnel `ssh -L 3099:localhost:3099 lebytek-vps`. En la ficha de **staging**, «Subir y convertir» con `scripts/import/recetas/villanov/prueba.sql` (sintético) y la receta `villanov`. El trabajo termina en 0, la ficha muestra los CSV con sus filas y `origen.sql` ya no existe (`ssh lebytek-vps ls /root/import-work/staging`).
3. Corre `/revisar-importacion staging` en Claude Code. Debe señalar `usuarioPorDefecto` y `salones` de ejemplo y proponer los de `destino`. Sube el mapa propuesto con el OK del operador.
4. «Simular»: la bitácora muestra conteos, totales e incidencias, sin nombres ni teléfonos. Compáralo contra los nombres ficticios de `prueba.sql`.
5. «Cargar»: la revisión muestra el resumen y pide «staging». Ejecuta. El trabajo termina en 0 o 3, `/root/import-work/staging/` desaparece y en la app de staging aparecen los clientes y eventos de prueba.
6. Purga: `ssh lebytek-vps 'mkdir -p /root/import-work/prueba-purga/csv && touch /root/import-work/prueba-purga/csv/eventos.csv && bash /opt/citaagil/ops/scripts/ops/import-work-purga.sh --dias 0 && ls /root/import-work'`. La carpeta de prueba ya no está.
7. Si algo falla, no lo arregles en el VPS: anótalo y regresa al plan.

**Nota:** la carga del paso 5 escribe en staging. Pídele al usuario que confirme que staging puede recibir los datos sintéticos de `prueba.sql`; si no, detente en el paso 4.

- [ ] **Paso 4: cierre (coordinador)**

Registra en `docs/status.md`, con la plantilla:
- los archivos que cambiaron;
- las pruebas que **corrieron**, con su comando y resultado;
- qué está implementado y qué está verificado;
- lo que no corrió (por ejemplo, la puerta en el VPS);
- las desviaciones respecto al spec.

---

## Autorrevisión del plan

- **Cobertura del spec:**

| Sección del spec | Task |
|---|---|
| §1 Forma | 5, 6 |
| §2 Carpeta de trabajo, huella y estado | 3, 5, 6 |
| §3 Subidas | 5, 6 |
| §4 Acciones y scripts | 3, 6 |
| §5 Purga | 4 |
| §6 Resumen | 1 |
| §7 `subir-ops.sh` | 4 |
| §8 Privacidad | 2, 5, 6 y pruebas |
| §9 Docs | 8 |
| §10 Pruebas | 1 a 6 y 9 |
| §11 Revisión por IA | 2, 3, 7 |
| CA 1–9 | 3, 6, 4, 2, 7 y puerta |

- **Nombres consistentes:** `resumenLineas`, `filasDe`, `armarContexto`, `RECETA`, `escribirSql`, `escribirCsv`, `estadoImport`, `leerSimulacion`, `leerMapa`, `borrarImport`, `recetasDisponibles`, `importWork`, `recetas`, `importacion` y `simulacion.json` con las claves en orden fijo.
- **Riesgo conocido:** la ruta `/import/<c>/sql` escribe el `.sql` y luego lanza el trabajo. Si otro trabajo gana la carrera entre las dos cosas, se borra el `.sql` (Task 6, paso 5). Una prueba fiable de esa carrera no vale lo que cuesta; queda cubierta por la revisión de código.
