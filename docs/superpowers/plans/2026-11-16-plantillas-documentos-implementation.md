# Plantillas de documentos por instalación desde la consola — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: usa `superpowers:subagent-driven-development` (recomendado) o `superpowers:executing-plans` para ejecutar este plan tarea por tarea. Los pasos usan casillas (`- [ ]`). Lee primero `AGENTS.md`, el diseño y este plan.

**Goal:** que el operador traiga, edite (texto + `datos.json`), pruebe y publique la plantilla de contrato, recibo y estado de cuenta de cada instalación desde la consola, con un layout v2 que pinta bloques (datos del evento, paquete, extras, abonos, tablas, firmas, pie con «Página X de Y»).

**Architecture:** `DocumentTemplate` gana `data` (JSON). Publicar inserta una versión nueva con `layoutVersion = 2` y la activa. El render elige layout por `(kind, layoutVersion)`; v1 no cambia. El parser de `plantilla.txt` produce nodos (párrafo, título, lista, bloque) que los layouts v2 pintan. CLI `templates` y script `plantillas-remote.sh` siguen el patrón de la página pública.

**Tech Stack:** Prisma 7.10.0 (una migración), `@react-pdf/renderer` (el que ya usa el repo), Zod, Vitest, consola Node sin dependencias, Bash + `lib/comun.sh`.

**Spec:** `docs/superpowers/specs/2026-11-16-plantillas-documentos-design.md`. Producto: §8.2, §8.2.1, D-24, D-29, I-05, I-06. Consola: `docs/superpowers/specs/2026-11-12-consola-landing-design.md` (carpeta de trabajo y multipart). Ejemplo de contrato: `scripts/ops/consola/plantillas-ejemplo/contrato/` (ya en el repo).

**Requisitos y criterios:** diseño §§2–8 y CA 1–7; DCM-RN-20 cambia; CA-6 y CA-20 (documentos emitidos inmutables y regenerables) siguen.

## Global Constraints

- **Rama** desde `main` actualizado: `git fetch origin && git checkout -b feat/plantillas-documentos origin/main`. Sin PR hasta que el usuario lo pida.
- **Una migración** (Task 1); no editar migraciones aplicadas.
- Lo emitido no cambia: render solo desde `dataSnapshot` + plantilla `(id, version)`; los layouts v1 no se tocan.
- Ningún dato real de clientes en fixtures ni ejemplos.
- `pnpm` puede no estar en el PATH: `export PATH="$PWD/node_modules/.bin:$PATH"`. Prettier antes de cada commit.
- VPS: nada sin OK del usuario (Task 8). Un commit por tarea.

## File Map

| Archivo | Cambio | Task |
|---|---|---|
| `prisma/schema.prisma`, `prisma/migrations/<ts>_plantillas_data/` | `document_templates.data JSONB NULL` | 1 |
| `src/modules/documents/domain/template-format.ts` (nuevo) | Parser de `plantilla.txt` y esquema Zod de `datos.json` | 2 |
| `src/modules/documents/domain/markers.ts` | Variables nuevas y `extra.*` | 2, 3 |
| `src/modules/documents/domain/snapshot.ts` y quien arma la foto (`src/usecases/issue-document.ts`, `post-payment.ts`) | `snapshotVersion 2`: `lines[].kind`, `payments` | 3 |
| `src/modules/documents/layouts/{contract,receipt,statement}.v2.tsx`, `layouts/blocks.tsx`, `layouts/index.tsx` | Layout v2 | 4 |
| `src/modules/documents/service.ts` / `queries.ts` | Publicar versión, exportar activa | 5 |
| `src/cli/commands/templates.ts`, `src/cli/index.ts`, fixture de foto de muestra | CLI | 5 |
| `scripts/ops/consola/plantillas-ejemplo/{recibo,estado-de-cuenta}/` | Ejemplos | 6 |
| `scripts/ops/plantillas-remote.sh`, `scripts/ops/tests/plantillas-remote.test.sh` | Script remoto | 7 |
| `scripts/ops/consola/{plantillas-work,acciones,paginas,metricas,servidor}.mjs` + pruebas | Sección Documentos | 7 |
| Spec §8.2, `docs/decisions.md`, `docs/funciones/documentos.md` (DCM-RN-20), `docs/tecnica/operacion.md`, `docs/qa/` | Docs | 8 |

---

### Task 1: Migración `data` en plantillas

**Requisitos:** diseño §4.

- [ ] `DocumentTemplate.data Json?` (`@map("data")`). Crear la carpeta de migración a mano si `prisma migrate dev --create-only` no corre sin terminal interactiva; SQL: `ALTER TABLE "document_templates" ADD COLUMN "data" JSONB;`. Nombre con fecha posterior a la última migración de `main`.
- [ ] `prisma migrate deploy` en la base local, `prisma migrate diff … --exit-code` sin diferencias, `prisma generate`. Commit.

### Task 2: Formato de plantilla (parser y esquema)

**Requisitos:** diseño §2; CA 1.

**Files:** `domain/template-format.ts` (nuevo), `domain/markers.ts`, `tests/unit/template-format.test.ts` (nuevo).

- [ ] Pruebas primero:
  - Párrafos separados por línea vacía; `# ` título; `- ` lista; `**negrita**`; `{{bloque:x}}` solo en línea propia.
  - Errores con número de línea: variable desconocida, `{{extra.x}}` sin `campos.x`, bloque desconocido, bloque que no aplica al tipo, `tabla:<k>` sin `tablas.<k>`, texto > 64 KB.
  - `datos.json`: claves de más, `titulo` faltante, tabla con fila de distinto largo que `columnas`, límites del diseño §2.2, variables dentro de `campos` rechazadas.
  - El ejemplo `scripts/ops/consola/plantillas-ejemplo/contrato/` pasa sin errores.
- [ ] `parseTemplate(kind, text, data)` → `{ ok: true, nodes } | { ok: false, errors: { line, message }[] }`; `templateDataSchema` (Zod `.strict()`).
- [ ] `resolveMarkers` acepta un mapa de `extra` además de la foto. Commit.

### Task 3: Foto v2 y variables nuevas

**Requisitos:** diseño §3; CA 3.

- [ ] Pruebas primero (unit para marcadores, db para la foto): `lines[].kind` con los valores de `EventLineKind`; `payments` sin anulados, en orden de fecha; `evento.paquete`, `saldo.paquete` (`BASE`+`PACKAGE`), `saldo.extras` (`SERVICE`), `saldo.descuentos` (`DISCOUNT` en positivo).
- [ ] `snapshotVersion: z.union([z.literal(1), z.literal(2)])`; los campos nuevos opcionales en el esquema para que las fotos v1 sigan validando. La foto se arma v2 solo cuando la plantilla activa tiene `layoutVersion 2`.
- [ ] Verificar que las pruebas de documentos existentes (emitir, re-render, `MISSING`) siguen verdes. Commit.

### Task 4: Layouts v2

**Requisitos:** diseño §5; CA 3, 4, 7.

- [ ] `layouts/blocks.tsx`: componentes por bloque (`datosEvento` en dos columnas de pares, `paquete`, `extras`, `lineas`, `abonos`, `abono`, `movimientos`, `tabla`, `firmas`, `salto`). Tablas con encabezado repetido al partirse (`fixed` en la fila de encabezado).
- [ ] `contract.v2.tsx`, `receipt.v2.tsx`, `statement.v2.tsx`: encabezado (logo, `titulo`, folio), cuerpo que recorre los nodos, pie `fixed` con `piePagina` resuelto y «Página X de Y» (`render={({ pageNumber, totalPages }) => …}`).
- [ ] `layouts/index.tsx`: elegir por `(kind, layoutVersion)`; `LayoutInput` suma `data`.
- [ ] Prueba unit: renderizar el ejemplo de contrato con la foto de muestra produce un PDF de ≥ 2 páginas sin lanzar; guardar el PDF en el scratchpad y revisarlo en un visor (anotar en el cierre). Commit.

### Task 5: Servicio y CLI `templates`

**Requisitos:** diseño §4, §6; CA 2, 6.

- [ ] `documentsService.publishTemplate(tx, { kind, body, data, actor })`: versión `max+1`, `layoutVersion 2`, mueve `activeKind` (quita a la anterior y pone a la nueva en la misma `tx`), `AuditLog`. Prueba db: la anterior queda inactiva, un documento emitido antes sigue con su `templateId` y su hash al re-render.
- [ ] Fixture de **foto de muestra** (`src/modules/documents/domain/sample-snapshot.ts`): empresa leída de la base, cliente «Cliente de prueba», evento ficticio con paquete «Para 50 personas», dos servicios y dos abonos.
- [ ] `cli templates status|export|check|preview|load` (diseño §6), con `--json` donde aplica, `--operator` obligatorio en `load --apply`, `assertArea(plan, 'documents')` en `load --apply`. Pruebas del comando con carpeta temporal. Commit.

### Task 6: Ejemplos de recibo y estado de cuenta

**Requisitos:** diseño §8.

- [ ] `plantillas-ejemplo/recibo/` y `plantillas-ejemplo/estado-de-cuenta/` con el texto de las plantillas v1 de la migración `20261019215238_v4a_documents`, llevado al formato nuevo (`{{bloque:abono}}` / `{{bloque:movimientos}}`, `{{bloque:firmas}}`, mismo pie que el contrato).
- [ ] Prueba: los tres ejemplos pasan `parseTemplate`. Commit.

### Task 7: Consola y `plantillas-remote.sh`

**Requisitos:** diseño §7; CA 5, 6.

- [ ] `plantillas-remote.sh <cliente> <tipo> <export|preview|dry-run|apply> <operador>`, prueba primero con docker falso: valida cliente y tipo; copia `/root/plantillas-work/<cliente>/<tipo>/` a una corrida temporal; `docker compose run --rm --no-deps -v <corrida>:/plantilla web node --import tsx src/cli/index.ts templates …` dentro del candado de `cli_web`; `export` copia de vuelta a la carpeta de trabajo; `preview` deja `prueba.pdf` en la carpeta de trabajo; borra la corrida; propaga el código del CLI.
- [ ] `plantillas-work.mjs`: rutas ancladas al cliente validado y al tipo de una lista cerrada; subir `plantilla.txt` (≤ 64 KB, UTF-8) y `datos.json` (≤ 256 KB, JSON válido); servir descargas (`plantilla.txt`, `datos.json`, `prueba.pdf`, ejemplos).
- [ ] Ficha: sección Documentos con una fila por tipo (versión activa vía `cli_web templates status --json` en la fila de CLI de métricas), botones Traer la actual, Descargar, Descargar ejemplo, Subir, Vista previa, Publicar (revisión con dry-run; Ejecutar = apply).
- [ ] `node --test scripts/ops/consola-*.test.mjs`, shellcheck, suite de shell. Commit.

### Task 8: Documentación y puerta en el VPS

- [ ] Spec §8.2 y §8.2.1 (plantilla v2, `datos.json`, bloques), DCM-RN-20 en `docs/funciones/documentos.md` (ya no son fijos), `docs/decisions.md`, `docs/tecnica/operacion.md` (sección Documentos de la consola, `plantillas-remote.sh`), `docs/qa/`; «(cambio aprobado por el usuario, 2026-11-15)». `docs:check` en verde.
- [ ] **Con OK del usuario:** `subir-ops.sh`; en staging traer la actual, subir el ejemplo de contrato, vista previa, publicar, emitir un contrato real de prueba y revisar el PDF.

## Verificación de cierre (coordinador)

- `tsc`, `eslint`, `prettier --check`, `vitest run --project unit`, `vitest run --project db`, `node --test scripts/ops/consola-*.test.mjs`, suites de shell, `docs:check`, `next build`, `prisma migrate diff` sin diferencias.
- PDF de ejemplo revisado (Task 4) y puerta del VPS (Task 8) anotados en `docs/status.md`.
