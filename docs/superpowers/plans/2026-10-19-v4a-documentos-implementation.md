# V4a Documentos: infraestructura y recibo — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cada abono emite su recibo en la misma transacción (snapshot inmutable, folio `R-000123`, fila `PENDING`), el worker lo convierte en PDF con hash reproducible, la descarga detecta archivos faltantes o alterados y la pestaña Pagos muestra el recibo con Descargar, Compartir y Reintentar.

**Architecture:** Módulo nuevo `src/modules/documents/`: `domain/` puro (folio, importe con letra, marcadores, snapshot, etiquetas, enlace de WhatsApp, hash), `layouts/` de react-pdf congelados por versión, `service.ts` (único escritor de `issued_documents`) y `queries.ts`. Los casos de uso `src/usecases/issue-document.ts` (fase 1, dentro de `postPaymentInTx`), `render-document.ts` (fase 2, worker y CLI) y `document-access.ts` (descarga y reintento) coordinan. El render solo lo importan el worker y la CLI; la app web nunca carga `@react-pdf/renderer`.

**Tech Stack:** El de V3 más `@react-pdf/renderer` **4.9.0 exacto**. Next.js 16.4, React 19.3, Prisma 7.10.0 + `@prisma/adapter-pg`, PostgreSQL 16, pg-boss 12.37.1, Zod 4, Vitest 5, Playwright 1.64.

**Spec:** `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` (§3.6, §4.3, §4.4, §5.2 I-05/I-09/I-10/I-11, §5.4, §5.5, §7.2, §8.2, §8.3, §9.2 CA-1/CA-4/CA-20/CA-23/CA-25). **Alcance aprobado:** `docs/superpowers/plans/2026-10-19-v4-documentos-scope.md` (decisiones 1–15; este plan es la parte V4a). V4b (contrato, estado de cuenta, pestaña Documentos, interruptor de `autoIssueContract`) es otro plan y empieza con V4a fusionado.

**Precisión de implementación (anotar en el alcance al cerrar):** Prisma 7.10 no modela índices únicos parciales y la puerta exige `migrate diff` sin diferencias. Los "índices únicos parciales" del alcance se implementan con columnas únicas que admiten nulo y un `CHECK` (Task 1): `issued_documents.original_of` (`'RECEIPT:<paymentId>'` o `'CONTRACT:<eventId>'` en el original, nulo en versiones y estados de cuenta) y `document_templates.active_kind` (igual a `kind` si está activa, nulo si no). La garantía es la misma: un recibo original por pago, un contrato original por evento, una plantilla activa por tipo.

## Global Constraints

- **Predecesor:** `main` con `5ebb3df` (V3b) y `2562b8a` (alcance de V4). Antes de la Task 0: `git merge-base --is-ancestor 2562b8a HEAD && echo ok` imprime `ok` y `ls prisma/migrations` termina en `20261018011308_v3b_refunds`. Si no, **detente** y avisa al coordinador. Rama de trabajo: `v4a-documentos`.
- Dinero: `bigint` centavos en servidor y BD; cadena decimal entera en JSON, en el snapshot y en props de componentes cliente; `formatMoney` solo al mostrar.
- Tiempo: solo `src/lib/time` y `src/lib/calendar-format`. El snapshot lleva fechas ya formateadas en la zona **del evento**. Prohibido `new Date(y, m, d)`.
- Permisos: `ctx` solo de `requireCtx()`/`getCtx()`; `authorize(ctx, acción, venueId?)` en toda vía. Acciones existentes: `document.issue` (V+), `system.renderDocument` (sistema), `venue.read` para leer. El actor de sistema no emite (CA-23); solo el sistema renderiza (§4.4).
- Concurrencia: `READ COMMITTED`; el recibo se emite dentro de la transacción del abono, que ya tiene el candado del evento. El render ocurre **fuera** de toda transacción (§5.4: nada externo ni lento dentro).
- Idempotencia: el recibo no tiene scope propio; hereda el de la operación madre (`payment.register`, `event.hold`, `event.extend`) y lo refuerza `original_of` único.
- I-05: la parte emitida de `issued_documents` y el contenido de `document_templates` no cambian (trigger). Solo cambian `render_status`, `render_attempts`, `last_render_error`, `pdf_path`, `content_hash`, `ready_at`; en plantillas, `is_active`, `active_kind` y `archived_at`.
- **Un layout publicado no se edita nunca** (`layouts/receipt.v1.tsx`). Una prueba con hash fijo lo vigila (Task 3).
- `@react-pdf/renderer` solo se importa desde `src/modules/documents/render.ts`, `src/modules/documents/meta.ts` y `src/modules/documents/layouts/**`. Ningún archivo bajo `src/app/` los importa.
- Colores de PDF: solo desde `src/lib/theme/pdf.ts` y `snapshot.company.primaryColor` (D-25; `tests/unit/no-brand-hex.test.ts` sigue verde).
- Módulo `documents` apagado (decisión 5): se emite y se renderiza igual; la descarga y el reintento reciben `Forbidden`, y la pestaña Pagos no muestra recibos.
- **Una migración** (Task 1). No editar migraciones aplicadas.
- UI: español, tokens semánticos, `min-h-11`, etiquetas además de color, nunca éxito antes de la respuesta del servidor.
- Pruebas de BD contra PostgreSQL real. Los archivos de prueba escriben en `FILES_DIR` (`./files`, ignorado por Git).
- Cierre de cada tarea: prueba del riesgo en verde + `pnpm typecheck` + `pnpm lint`; `pnpm build` si toca `src/app` o `next.config.ts`. Antes de cualquier comando: `export PATH="/Users/ingbrandonmtz/.local/node/bin:$PATH"` y `pnpm db:up` si Postgres no corre. No correr `pnpm test:db` y `pnpm test:e2e` a la vez.
- Commits por tarea, `feat|fix|test|chore|docs(scope): …`, terminando con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. El ejecutor **no** edita `AGENTS.md`, `docs/status.md`, `docs/decisions.md`, `docs/agent/*`, el spec, el alcance ni el plan maestro.

---

## File Structure

**Nuevos**

| Archivo | Responsabilidad |
|---|---|
| `src/modules/documents/domain/hash.ts` | `sha256(bytes)` |
| `src/modules/documents/domain/folio.ts` | prefijos, secuencias, `formatFolio` |
| `src/modules/documents/domain/amount-in-words.ts` | `amountInWords(cents)` |
| `src/modules/documents/domain/snapshot.ts` | esquema Zod y tipos del snapshot |
| `src/modules/documents/domain/labels.ts` | etiquetas de estado, método, título y estado del recibo |
| `src/modules/documents/domain/markers.ts` | `resolveMarkers` |
| `src/modules/documents/domain/share.ts` | `waLink`, `shareText` |
| `src/modules/documents/meta.ts` | `pdfMeta` (metadatos fijos) |
| `src/modules/documents/render.ts` | `renderPdf`, `renderIssued` |
| `src/modules/documents/assets.ts` | `logoAssetPath`, `ASSETS_DIR` |
| `src/modules/documents/layouts/types.ts` | `LayoutProps` |
| `src/modules/documents/layouts/receipt.v1.tsx` | layout congelado del recibo |
| `src/modules/documents/layouts/index.tsx` | `documentElement` (registro de layouts) |
| `src/modules/documents/service.ts` | escritor único de `issued_documents` |
| `src/modules/documents/queries.ts` | `receiptsForEvent`, `pendingRenderIds` |
| `src/lib/theme/pdf.ts` | colores fijos de PDF |
| `src/usecases/document-snapshot.ts` | `commonSnapshot`, `buildReceiptSnapshot` |
| `src/usecases/issue-document.ts` | `issueReceiptInTx`, `enqueueRender` |
| `src/usecases/render-document.ts` | `renderDocument` (fase 2) |
| `src/usecases/document-access.ts` | `openDocument`, `retryRender` |
| `src/jobs/handlers/documents-render.ts` | handler de la cola |
| `src/cli/commands/render-pending.ts` | `cli render-pending` |
| `src/app/api/documents/[id]/route.ts` | descarga |
| `src/app/(app)/eventos/[id]/receipt-chip.tsx` | recibo dentro de un abono |
| `src/app/(app)/eventos/[id]/share-document.ts` | compartir con respaldo |
| `src/app/(app)/eventos/[id]/use-refresh-while.ts` | consulta cada 3 s |
| `tests/helpers/receipt-snapshot.ts` | snapshot de ejemplo |
| `tests/helpers/documents-seed.ts` | `seedPaidReceipt`, `renderJobs` |
| `tests/helpers/boss-teardown.ts` | detiene pg-boss al final de cada archivo de BD |

**Modificados:** `package.json`, `pnpm-lock.yaml`, `prisma/schema.prisma`, `prisma/migrations/<ts>_v4a_documents/migration.sql`, `next.config.ts`, `vitest.config.ts`, `tests/helpers/db.ts`, `src/jobs/{queues,boss,worker}.ts`, `src/jobs/handlers/maintenance-cleanup.ts`, `src/usecases/post-payment.ts`, `src/modules/appearance/{logo,service}.ts`, `src/app/(app)/(v0)/configuracion/apariencia/appearance-form.tsx`, `src/app/(app)/eventos/[id]/{page.tsx,event-detail-view.tsx,payments-tab.tsx,actions.ts}`, `src/cli/index.ts`, `tests/db/maintenance-cleanup.test.ts`.

---

### Task 0: react-pdf con hash reproducible (puerta técnica)

**Req/CA:** CA-20 (re-render desde el snapshot con el mismo hash), decisión 15 y "Hash reproducible" del alcance. **Si esta tarea no queda en verde, se detiene V4 y se avisa al coordinador**: no se buscan rodeos.

**Files:**
- Modify: `package.json`, `pnpm-lock.yaml`
- Create: `src/modules/documents/domain/hash.ts`, `src/modules/documents/meta.ts`, `src/modules/documents/render.ts`
- Test: `tests/unit/documents-render.test.ts`

**Interfaces:**
- Produces: `sha256(bytes: Uint8Array): string` (hex, 64); `pdfMeta(issuedAt: Date, title: string): DocumentProps`; `renderPdf(element: ReactElement<DocumentProps>): Promise<Buffer>`.

- [ ] **Step 1: Comprobar el predecesor**

Run: `git merge-base --is-ancestor 2562b8a HEAD && echo ok; ls prisma/migrations | tail -2`
Expected: `ok` y `20261018011308_v3b_refunds` seguido de `migration_lock.toml`. Si no, detente.

- [ ] **Step 2: Instalar la dependencia exacta**

Run: `pnpm add @react-pdf/renderer@4.9.0 --save-exact && pnpm check:versions`
Expected: `package.json` tiene `"@react-pdf/renderer": "4.9.0"` sin `^`; `check:versions` OK.

- [ ] **Step 3: Escribir la prueba que falla**

Crea `tests/unit/documents-render.test.ts`:

```ts
import { createElement as h } from 'react'
import { Document, Page, Text } from '@react-pdf/renderer'
import { describe, expect, it } from 'vitest'
import { sha256 } from '@/modules/documents/domain/hash'
import { pdfMeta } from '@/modules/documents/meta'
import { renderPdf } from '@/modules/documents/render'

const doc = (issuedAt: Date) =>
  h(
    Document,
    pdfMeta(issuedAt, 'Prueba'),
    h(Page, { size: 'LETTER' }, h(Text, null, 'Recibimos de Ana Núñez $5,000.00 — ñ á é í ó ú')),
  )

describe('render de PDF reproducible (CA-20)', () => {
  it('el mismo contenido da el mismo SHA-256 aunque pase el tiempo', async () => {
    const issuedAt = new Date('2026-10-19T18:05:00.000Z')
    const first = await renderPdf(doc(issuedAt))
    // Un segundo completo: si el PDF guardara la hora del render, el hash cambiaría.
    await new Promise((resolve) => setTimeout(resolve, 1_100))
    const second = await renderPdf(doc(issuedAt))
    expect(first.subarray(0, 4).toString()).toBe('%PDF')
    expect(sha256(second)).toBe(sha256(first))
  })

  it('otra fecha de emisión da otro hash', async () => {
    const a = await renderPdf(doc(new Date('2026-10-19T18:05:00.000Z')))
    const b = await renderPdf(doc(new Date('2026-10-20T18:05:00.000Z')))
    expect(sha256(a)).not.toBe(sha256(b))
  })
})
```

- [ ] **Step 4: Ejecutar y comprobar que falla**

Run: `pnpm vitest run --project unit tests/unit/documents-render.test.ts`
Expected: FAIL — no existen `@/modules/documents/domain/hash`, `meta` ni `render`.

- [ ] **Step 5: Implementar**

`src/modules/documents/domain/hash.ts`:

```ts
import { createHash } from 'node:crypto'

/** §8.2: `contentHash` de un PDF. Sin dependencias de react-pdf, para que la descarga no lo cargue. */
export function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex')
}
```

`src/modules/documents/meta.ts`:

```ts
import type { DocumentProps } from '@react-pdf/renderer'

export const PDF_AUTHOR = 'Cita Ágil'

/**
 * CA-20: el PDF no guarda la hora del render. Fechas = emisión del documento; productor y creador
 * constantes. Con eso, el mismo snapshot produce los mismos bytes.
 */
export function pdfMeta(issuedAt: Date, title: string): DocumentProps {
  return {
    title,
    author: PDF_AUTHOR,
    creator: PDF_AUTHOR,
    producer: PDF_AUTHOR,
    creationDate: issuedAt,
    modificationDate: issuedAt,
  }
}
```

`src/modules/documents/render.ts`:

```ts
import type { ReactElement } from 'react'
import { renderToBuffer, type DocumentProps } from '@react-pdf/renderer'

/** Solo lo importan el worker y la CLI (§8.2 fase 2). La app web nunca carga react-pdf. */
export function renderPdf(element: ReactElement<DocumentProps>): Promise<Buffer> {
  return renderToBuffer(element)
}
```

- [ ] **Step 6: Ejecutar y comprobar**

Run: `pnpm vitest run --project unit tests/unit/documents-render.test.ts`
Expected: PASS 2/2.

**Si `typecheck` rechaza `creationDate`/`modificationDate` o el primer caso falla por hash distinto, detente.** Informa al coordinador con la salida exacta: es la condición de parada del alcance.

- [ ] **Step 7: Typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`
Expected: exit 0 (warning previo de `prettier.config.mjs`).

```bash
git add package.json pnpm-lock.yaml src/modules/documents tests/unit/documents-render.test.ts
git commit -m "feat(documents): react-pdf 4.9.0 con metadatos fijos y hash reproducible

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 1: Esquema de plantillas y documentos emitidos (I-05)

**Req/CA:** §8.2 (`DocumentTemplate`, `IssuedDocument`, folios), I-05, I-10, CA-20 ("dos solicitudes de recibo para el mismo pago → una sola fila"), decisiones 3, 4, 8 y 12 del alcance.

**Files:**
- Modify: `prisma/schema.prisma`, `tests/helpers/db.ts`
- Create: `prisma/migrations/<timestamp>_v4a_documents/migration.sql` (generada + SQL manual)
- Test: `tests/db/documents-schema.test.ts`

**Interfaces:**
- Produces: enums `DocumentKind { CONTRACT RECEIPT STATEMENT }`, `RenderStatus { PENDING READY FAILED MISSING }`; modelos `DocumentTemplate` (`id`, `kind`, `version`, `layoutVersion`, `body`, `isActive`, `activeKind`, `createdAt`, `archivedAt`) e `IssuedDocument` (`id`, `kind`, `eventId`, `paymentId`, `templateId`, `templateVersion`, `layoutVersion`, `dataSnapshot`, `folio`, `issuedAt`, `issuedById`, `supersedesId`, `reason`, `originalOf`, `renderStatus`, `renderAttempts`, `lastRenderError`, `pdfPath`, `contentHash`, `readyAt`); `Company.logoSha256`; secuencias `doc_folio_contract_seq`, `doc_folio_receipt_seq`, `doc_folio_statement_seq`; plantillas `v1` sembradas; `truncateAll()` conserva `document_templates`.

- [ ] **Step 1: Escribir la prueba que falla**

Crea `tests/db/documents-schema.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { withPgClient } from '../helpers/db'
import { resetScheduling, seedEvent, seedVenue } from '../helpers/scheduling-seed'

async function seedOriginalReceipt() {
  const venue = await seedVenue()
  const event = await seedEvent(venue.id, { status: 'HOLD' })
  const payment = await prisma.payment.create({
    data: {
      eventId: event.id,
      amount: 100_000n,
      method: 'CASH',
      paidAt: new Date(),
      registeredById: 'u-owner',
    },
  })
  const template = await prisma.documentTemplate.findFirstOrThrow({
    where: { kind: 'RECEIPT', isActive: true },
  })
  const base = {
    kind: 'RECEIPT' as const,
    eventId: event.id,
    paymentId: payment.id,
    templateId: template.id,
    templateVersion: template.version,
    layoutVersion: template.layoutVersion,
    dataSnapshot: { prueba: true },
    issuedById: 'u-owner',
  }
  const doc = await prisma.issuedDocument.create({
    data: { ...base, folio: 'R-900001', originalOf: `RECEIPT:${payment.id}` },
  })
  return { event, payment, base, doc }
}

describe('esquema de documentos (I-05, §8.2)', () => {
  beforeEach(resetScheduling)

  it('la migración siembra la v1 activa de los tres tipos y truncateAll la conserva', async () => {
    const active = await prisma.documentTemplate.findMany({
      where: { isActive: true },
      orderBy: { kind: 'asc' },
    })
    expect(active.map((t) => [t.kind, t.version, t.layoutVersion, t.activeKind])).toEqual([
      ['CONTRACT', 1, 1, 'CONTRACT'],
      ['RECEIPT', 1, 1, 'RECEIPT'],
      ['STATEMENT', 1, 1, 'STATEMENT'],
    ])
    for (const t of active) expect(t.body).toContain('{{')
  })

  it('una plantilla no se edita ni se borra, y solo hay una activa por tipo', async () => {
    const receipt = await prisma.documentTemplate.findFirstOrThrow({ where: { kind: 'RECEIPT' } })
    await withPgClient(async (c) => {
      await expect(
        c.query(`UPDATE document_templates SET body = 'otro' WHERE id = $1`, [receipt.id]),
      ).rejects.toThrow(/I-05/)
      await expect(
        c.query('DELETE FROM document_templates WHERE id = $1', [receipt.id]),
      ).rejects.toThrow(/I-05/)
      await c.query('BEGIN')
      await expect(
        c.query(
          `INSERT INTO document_templates (id, kind, version, layout_version, body, is_active, active_kind)
           VALUES (gen_random_uuid()::text, 'RECEIPT', 2, 1, 'x', true, 'RECEIPT')`,
        ),
      ).rejects.toThrow(/active_kind/)
      await c.query('ROLLBACK')
      await c.query('BEGIN')
      await expect(
        c.query(
          `INSERT INTO document_templates (id, kind, version, layout_version, body, is_active, active_kind)
           VALUES (gen_random_uuid()::text, 'RECEIPT', 2, 1, 'x', true, NULL)`,
        ),
      ).rejects.toThrow(/document_templates_active_kind_matches/)
      await c.query('ROLLBACK')
    })
  })

  it('el recibo exige pago; hay un solo original por pago y la versión nueva sí entra', async () => {
    const { payment, base, doc } = await seedOriginalReceipt()
    await expect(
      prisma.issuedDocument.create({
        data: { ...base, paymentId: null, folio: 'R-900002', originalOf: null },
      }),
    ).rejects.toThrow()
    await expect(
      prisma.issuedDocument.create({
        data: { ...base, folio: 'R-900003', originalOf: `RECEIPT:${payment.id}` },
      }),
    ).rejects.toThrow()
    // Un original sin `original_of` lo rechaza el CHECK: la unicidad no se puede saltar.
    await expect(
      prisma.issuedDocument.create({ data: { ...base, folio: 'R-900004', originalOf: null } }),
    ).rejects.toThrow()
    const v2 = await prisma.issuedDocument.create({
      data: { ...base, folio: 'R-900005', supersedesId: doc.id, originalOf: null },
    })
    expect(v2.supersedesId).toBe(doc.id)
    await expect(
      prisma.issuedDocument.create({
        data: { ...base, folio: 'R-900006', supersedesId: doc.id, originalOf: null },
      }),
    ).rejects.toThrow()
  })

  it('un contrato original por evento', async () => {
    const { event } = await seedOriginalReceipt()
    const contract = await prisma.documentTemplate.findFirstOrThrow({
      where: { kind: 'CONTRACT', isActive: true },
    })
    const data = {
      kind: 'CONTRACT' as const,
      eventId: event.id,
      templateId: contract.id,
      templateVersion: 1,
      layoutVersion: 1,
      dataSnapshot: {},
      issuedById: 'u-owner',
      originalOf: `CONTRACT:${event.id}`,
    }
    await prisma.issuedDocument.create({ data: { ...data, folio: 'C-900001' } })
    await expect(
      prisma.issuedDocument.create({ data: { ...data, folio: 'C-900002' } }),
    ).rejects.toThrow()
  })

  it('la parte emitida no cambia, el estado técnico sí, y nada se borra', async () => {
    const { doc } = await seedOriginalReceipt()
    await withPgClient(async (c) => {
      await expect(
        c.query(`UPDATE issued_documents SET folio = 'R-1' WHERE id = $1`, [doc.id]),
      ).rejects.toThrow(/I-05/)
      await expect(
        c.query(`UPDATE issued_documents SET data_snapshot = '{}'::jsonb WHERE id = $1`, [doc.id]),
      ).rejects.toThrow(/I-05/)
      await c.query(
        `UPDATE issued_documents SET render_status = 'READY', content_hash = 'abc',
           pdf_path = 'documents/x.pdf', ready_at = now(), render_attempts = 1 WHERE id = $1`,
        [doc.id],
      )
      await expect(
        c.query('DELETE FROM issued_documents WHERE id = $1', [doc.id]),
      ).rejects.toThrow(/I-05/)
    })
    expect(
      (await prisma.issuedDocument.findUniqueOrThrow({ where: { id: doc.id } })).renderStatus,
    ).toBe('READY')
  })

  it('folios por secuencia y contrato automático por defecto (O-02)', async () => {
    const rows = await prisma.$queryRaw<{ n: bigint }[]>`
      SELECT nextval('doc_folio_receipt_seq') AS n`
    expect(rows[0]!.n > 0n).toBe(true)
    const settings = await prisma.settings.findUniqueOrThrow({ where: { id: 1 } })
    expect(settings.autoIssueContract).toBe(true)
  })
})
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `pnpm vitest run --project db tests/db/documents-schema.test.ts`
Expected: FAIL — `prisma.documentTemplate` no existe.

- [ ] **Step 3: Esquema Prisma**

En `prisma/schema.prisma`:

1. En `model User`, después de `commissionEntries`:

```prisma
  documentsIssued      IssuedDocument[]  @relation("DocumentIssuedBy")
```

2. En `model Company`, después de `logoPath`:

```prisma
  logoSha256       String?    @map("logo_sha256")
```

3. En `model Settings`, cambia el default:

```prisma
  autoIssueContract             Boolean         @default(true) @map("auto_issue_contract")
```

4. En `model Event`, después de `commissionEntries`:

```prisma
  documents                IssuedDocument[]
```

5. En `model Payment`, después de `refunds`:

```prisma
  documents      IssuedDocument[]
```

6. Antes de `// ---------- Transversales ----------`:

```prisma
// ---------- Documentos (V4a; I-05: lo emitido no cambia, solo su estado técnico de render) ----------
enum DocumentKind {
  CONTRACT
  RECEIPT
  STATEMENT
}

enum RenderStatus {
  PENDING
  READY
  FAILED
  MISSING
}

model DocumentTemplate {
  id            String           @id @default(uuid(7))
  kind          DocumentKind
  version       Int
  layoutVersion Int              @map("layout_version")
  body          String
  isActive      Boolean          @default(false) @map("is_active")
  /// Igual a `kind` si la plantilla está activa; nulo si no. Único: una activa por tipo.
  activeKind    DocumentKind?    @unique @map("active_kind")
  createdAt     DateTime         @default(now()) @map("created_at")
  archivedAt    DateTime?        @map("archived_at")
  issued        IssuedDocument[]

  @@unique([kind, version])
  @@map("document_templates")
}

model IssuedDocument {
  id              String           @id @default(uuid(7))
  kind            DocumentKind
  eventId         String           @map("event_id")
  paymentId       String?          @map("payment_id")
  templateId      String           @map("template_id")
  templateVersion Int              @map("template_version")
  layoutVersion   Int              @map("layout_version")
  dataSnapshot    Json             @map("data_snapshot")
  folio           String           @unique
  issuedAt        DateTime         @default(now()) @map("issued_at")
  issuedById      String           @map("issued_by_id")
  supersedesId    String?          @unique @map("supersedes_id")
  reason          String?
  /// 'RECEIPT:<paymentId>' o 'CONTRACT:<eventId>' en el original; nulo en versiones y estados de cuenta.
  originalOf      String?          @unique @map("original_of")
  renderStatus    RenderStatus     @default(PENDING) @map("render_status")
  renderAttempts  Int              @default(0) @map("render_attempts")
  lastRenderError String?          @map("last_render_error")
  pdfPath         String?          @map("pdf_path")
  contentHash     String?          @map("content_hash")
  readyAt         DateTime?        @map("ready_at")
  event           Event            @relation(fields: [eventId], references: [id], onDelete: Restrict, onUpdate: Cascade)
  payment         Payment?         @relation(fields: [paymentId], references: [id], onDelete: Restrict, onUpdate: Cascade)
  template        DocumentTemplate @relation(fields: [templateId], references: [id], onDelete: Restrict, onUpdate: Cascade)
  issuedBy        User             @relation("DocumentIssuedBy", fields: [issuedById], references: [id], onDelete: Restrict, onUpdate: Cascade)
  supersedes      IssuedDocument?  @relation("DocumentSupersedes", fields: [supersedesId], references: [id], onDelete: Restrict, onUpdate: Cascade)
  supersededBy    IssuedDocument?  @relation("DocumentSupersedes")

  @@index([eventId])
  @@index([renderStatus])
  @@map("issued_documents")
}
```

- [ ] **Step 4: Generar la migración y añadir el SQL manual**

Run: `pnpm db:up && pnpm prisma migrate dev --create-only --name v4a_documents`
Expected: una carpeta nueva `prisma/migrations/<timestamp>_v4a_documents/` con `CREATE TYPE`, `CREATE TABLE`, `ALTER TABLE "company" ADD COLUMN "logo_sha256"`, `ALTER TABLE "settings" ALTER COLUMN "auto_issue_contract" SET DEFAULT true` y las FK.

Añade al **final** de ese `migration.sql`:

```sql
-- O-02 (decisión 3 de V4): contrato automático también en la fila existente.
UPDATE "settings" SET "auto_issue_contract" = true;

-- Folios por tipo (O-04). Pueden tener huecos (§8.2).
CREATE SEQUENCE doc_folio_contract_seq;
CREATE SEQUENCE doc_folio_receipt_seq;
CREATE SEQUENCE doc_folio_statement_seq;

-- Unicidad sin índices parciales (Prisma 7 no los modela): `active_kind` y `original_of` son únicos y
-- estos CHECK los atan a `is_active`, `kind`, `payment_id`, `event_id` y `supersedes_id`.
ALTER TABLE "document_templates" ADD CONSTRAINT "document_templates_active_kind_matches"
  CHECK ((is_active AND active_kind = kind) OR (NOT is_active AND active_kind IS NULL));
ALTER TABLE "issued_documents" ADD CONSTRAINT "issued_documents_receipt_has_payment"
  CHECK ((kind = 'RECEIPT') = (payment_id IS NOT NULL));
ALTER TABLE "issued_documents" ADD CONSTRAINT "issued_documents_original_of_matches"
  CHECK (
    (supersedes_id IS NOT NULL AND original_of IS NULL)
    OR (supersedes_id IS NULL AND kind = 'RECEIPT' AND original_of = 'RECEIPT:' || payment_id)
    OR (supersedes_id IS NULL AND kind = 'CONTRACT' AND original_of = 'CONTRACT:' || event_id)
    OR (supersedes_id IS NULL AND kind = 'STATEMENT' AND original_of IS NULL)
  );
ALTER TABLE "issued_documents" ADD CONSTRAINT "issued_documents_render_attempts_nonneg"
  CHECK (render_attempts >= 0);

-- I-05 / I-10: plantillas y documentos emitidos no se editan ni se borran (SQL manual).
CREATE FUNCTION forbid_document_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'I-05: un documento o una plantilla no se borra' USING ERRCODE = 'P0001';
END $$;

CREATE FUNCTION document_templates_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF ROW(NEW.kind, NEW.version, NEW.layout_version, NEW.body, NEW.created_at)
     IS DISTINCT FROM
     ROW(OLD.kind, OLD.version, OLD.layout_version, OLD.body, OLD.created_at) THEN
    RAISE EXCEPTION 'I-05: una plantilla no se edita; se crea otra versión' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER document_templates_guard BEFORE UPDATE ON "document_templates"
  FOR EACH ROW EXECUTE FUNCTION document_templates_guard();
CREATE TRIGGER document_templates_no_delete BEFORE DELETE ON "document_templates"
  FOR EACH ROW EXECUTE FUNCTION forbid_document_delete();

CREATE FUNCTION issued_documents_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF ROW(NEW.kind, NEW.event_id, NEW.payment_id, NEW.template_id, NEW.template_version,
         NEW.layout_version, NEW.data_snapshot, NEW.folio, NEW.issued_at, NEW.issued_by_id,
         NEW.supersedes_id, NEW.reason, NEW.original_of)
     IS DISTINCT FROM
     ROW(OLD.kind, OLD.event_id, OLD.payment_id, OLD.template_id, OLD.template_version,
         OLD.layout_version, OLD.data_snapshot, OLD.folio, OLD.issued_at, OLD.issued_by_id,
         OLD.supersedes_id, OLD.reason, OLD.original_of) THEN
    RAISE EXCEPTION 'I-05: un documento emitido no cambia; se emite otra versión' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER issued_documents_guard BEFORE UPDATE ON "issued_documents"
  FOR EACH ROW EXECUTE FUNCTION issued_documents_guard();
CREATE TRIGGER issued_documents_no_delete BEFORE DELETE ON "issued_documents"
  FOR EACH ROW EXECUTE FUNCTION forbid_document_delete();

-- Plantillas v1 (decisión 1 de V4: fijas). Texto con marcadores sobre layout fijo (§8.2).
INSERT INTO "document_templates" (id, kind, version, layout_version, body, is_active, active_kind)
VALUES
(gen_random_uuid()::text, 'RECEIPT', 1, 1,
$body$Recibimos de {{cliente.nombre}} la cantidad de {{recibo.importe}} ({{recibo.importeConLetra}}) como abono al evento del {{evento.fecha}} en {{evento.salon}}.$body$,
true, 'RECEIPT'),
(gen_random_uuid()::text, 'STATEMENT', 1, 1,
$body$Estado de cuenta del evento de {{cliente.nombre}} del {{evento.fecha}} en {{evento.salon}}. Importes en pesos mexicanos al {{documento.emitido}}.$body$,
true, 'STATEMENT'),
(gen_random_uuid()::text, 'CONTRACT', 1, 1,
$body$Contrato que celebran, por una parte, {{empresa.razonSocial}} (en adelante, "el Salón"), con domicilio en {{empresa.direccion}}, y por la otra, {{cliente.nombre}} (en adelante, "el Cliente"), con teléfono {{cliente.telefono}}.

PRIMERA. Objeto. El Salón pone a disposición del Cliente las instalaciones de {{evento.salon}} el {{evento.fecha}}, horario: {{evento.horario}}, para un evento de tipo {{evento.tipo}} con {{evento.asistentes}} asistentes.

SEGUNDA. Precio. El precio total contratado es de {{saldo.contratado}}, según el desglose de este documento. A la fecha de emisión el Cliente ha pagado {{saldo.cobrado}} y queda un pendiente de {{saldo.pendiente}}.

TERCERA. Anticipo y liquidación. El anticipo mínimo es de {{saldo.anticipoMinimo}}. El Cliente liquidará el pendiente a más tardar el {{saldo.liquidarAntesDel}}.

CUARTA. Cancelación. Si el Cliente cancela, el Salón podrá retener como cargo por cancelación hasta el total contratado, según lo acuerden las partes por escrito al cancelar. Lo pagado por encima de ese cargo se devolverá al Cliente.

QUINTA. Cambio de fecha. Cualquier cambio de fecha, horario o salón está sujeto a disponibilidad y se hará constar en una nueva versión de este contrato.

SEXTA. Responsabilidad. El Cliente responde por los daños que él o sus invitados causen a las instalaciones o al mobiliario durante el evento.

Atiende: {{evento.vendedor}}. Folio {{documento.folio}}, emitido el {{documento.emitido}}.$body$,
true, 'CONTRACT');
```

- [ ] **Step 5: Conservar las plantillas al vaciar la base de pruebas**

En `tests/helpers/db.ts`, dentro de `truncateAll`, cambia la consulta:

```ts
    const { rows } = await c.query<{ tablename: string }>(
      // `document_templates` es dato de referencia sembrado por la migración (como `_prisma_migrations`).
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public'
         AND tablename NOT IN ('_prisma_migrations', 'document_templates')`,
    )
```

- [ ] **Step 6: Aplicar, generar y ejecutar**

Run: `pnpm prisma migrate dev && pnpm prisma generate && pnpm vitest run --project db tests/db/documents-schema.test.ts`
Expected: migración aplicada en dev; PASS 6/6.

- [ ] **Step 7: Sin deriva y sin regresiones de esquema**

Run: `pnpm prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma && pnpm vitest run --project db tests/db/health.test.ts tests/db/cli.test.ts tests/db/payments-schema.test.ts tests/db/refunds-schema.test.ts tests/db/settings.test.ts`
Expected: `No difference detected.` y todo en verde (`latestMigrationName()` ya lee la carpeta nueva).

- [ ] **Step 8: Typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add prisma tests/helpers/db.ts tests/db/documents-schema.test.ts
git commit -m "feat(documents): esquema de plantillas y documentos emitidos, folios y plantillas v1 (I-05)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Folio, importe con letra, snapshot y marcadores (dominio puro)

**Req/CA:** O-04 (decisión 4), decisión 13 (importe con letra), "Snapshot" y "Reglas de dominio" del alcance, I-05.

**Files:**
- Create: `src/modules/documents/domain/{folio,amount-in-words,snapshot,labels,markers,share}.ts`, `tests/helpers/receipt-snapshot.ts`
- Test: `tests/unit/documents-domain.test.ts`

**Interfaces:**
- Produces:
  - `FOLIO_PREFIX: Record<DocumentKind, 'C' | 'R' | 'E'>`, `FOLIO_SEQUENCE: Record<DocumentKind, string>`, `formatFolio(kind: DocumentKind, n: bigint): string`.
  - `amountInWords(cents: bigint): string`.
  - `receiptSnapshotSchema`, `documentSnapshotSchema`, `parseSnapshot(json: unknown): DocumentSnapshot`, tipos `ReceiptSnapshot`, `DocumentSnapshot`, `CommonSnapshot`, `LogoRef`.
  - `EVENT_STATUS_LABEL`, `METHOD_LABEL`, `DOCUMENT_TITLE`, `REVIEW_STATUS_LABEL`, `receiptStatusText(status: RenderStatusName): string | null`, tipo `RenderStatusName`.
  - `MARKERS`, `resolveMarkers(body: string, ctx: { snapshot: DocumentSnapshot; folio: string }): string`.
  - `waLink(phone: string, text: string): string`, `shareText(kind: DocumentKind, folio: string, companyName: string, amount?: string): string`.
  - Fixture `receiptSnapshot: ReceiptSnapshot` y `RECEIPT_BODY_V1: string` (mismo texto que la siembra).

- [ ] **Step 1: Fixture del snapshot**

Crea `tests/helpers/receipt-snapshot.ts`:

```ts
import type { ReceiptSnapshot } from '@/modules/documents/domain/snapshot'

/** Mismo texto que la plantilla RECEIPT v1 sembrada en la migración de V4a. */
export const RECEIPT_BODY_V1 =
  'Recibimos de {{cliente.nombre}} la cantidad de {{recibo.importe}} ({{recibo.importeConLetra}}) como abono al evento del {{evento.fecha}} en {{evento.salon}}.'

export const receiptSnapshot: ReceiptSnapshot = {
  snapshotVersion: 1,
  kind: 'RECEIPT',
  issuedAtLocal: 'lunes 19 de octubre de 2026, 11:05',
  company: {
    name: 'Jardín Las Palmas',
    legalName: 'Eventos Las Palmas SA de CV',
    taxId: null,
    address: 'Av. Revolución 123, Tijuana, B.C.',
    phone: '6641234567',
    email: 'contacto@laspalmas.test',
    primaryColor: '#1F4D3A',
    logo: null,
  },
  customer: { name: 'María Fernanda de la Garza Villarreal', phone: '6645550101', email: null },
  event: {
    typeLabel: 'Boda',
    dateLong: 'sábado 14 de noviembre de 2026',
    timeLabel: 'día completo',
    venueName: 'Jardín Las Palmas',
    attendees: 150,
    sellerName: 'Vendedora',
    statusLabel: 'Confirmado',
  },
  lines: [
    { description: 'Paquete Boda Clásica', quantity: 1, unitAmount: '4500000', amount: '4500000' },
    { description: 'Mesa de dulces', quantity: 1, unitAmount: '350000', amount: '350000' },
  ],
  balance: {
    contracted: '4850000',
    collected: '1500000',
    pending: '3350000',
    credit: '0',
    minDeposit: '1455000',
    settleByLong: 'sábado 7 de noviembre de 2026',
  },
  receipt: {
    paymentId: 'p-1',
    amount: '1500000',
    amountInWords: 'QUINCE MIL PESOS 00/100 M.N.',
    methodLabel: 'Transferencia',
    paidOnLong: 'lunes 19 de octubre de 2026',
    reference: 'SPEI 778',
    registeredByName: 'Vendedora',
    reviewStatus: 'PENDING',
  },
}
```

- [ ] **Step 2: Escribir la prueba que falla**

Crea `tests/unit/documents-domain.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { amountInWords } from '@/modules/documents/domain/amount-in-words'
import { formatFolio } from '@/modules/documents/domain/folio'
import { receiptStatusText } from '@/modules/documents/domain/labels'
import { resolveMarkers } from '@/modules/documents/domain/markers'
import { shareText, waLink } from '@/modules/documents/domain/share'
import { parseSnapshot } from '@/modules/documents/domain/snapshot'
import { RECEIPT_BODY_V1, receiptSnapshot } from '../helpers/receipt-snapshot'

describe('folio (O-04)', () => {
  it('prefijo por tipo y seis dígitos; crece a siete', () => {
    expect(formatFolio('RECEIPT', 123n)).toBe('R-000123')
    expect(formatFolio('CONTRACT', 1n)).toBe('C-000001')
    expect(formatFolio('STATEMENT', 1_000_000n)).toBe('E-1000000')
    expect(() => formatFolio('RECEIPT', 0n)).toThrow()
  })
})

describe('importe con letra (decisión 13)', () => {
  it.each([
    [0n, 'CERO PESOS 00/100 M.N.'],
    [100n, 'UN PESO 00/100 M.N.'],
    [2150n, 'VEINTIÚN PESOS 50/100 M.N.'],
    [500_000n, 'CINCO MIL PESOS 00/100 M.N.'],
    [1_500_000n, 'QUINCE MIL PESOS 00/100 M.N.'],
    [2_100_000n, 'VEINTIÚN MIL PESOS 00/100 M.N.'],
    [10_000_000n, 'CIEN MIL PESOS 00/100 M.N.'],
    [12_345_678n, 'CIENTO VEINTITRÉS MIL CUATROCIENTOS CINCUENTA Y SEIS PESOS 78/100 M.N.'],
    [100_000_000n, 'UN MILLÓN DE PESOS 00/100 M.N.'],
    [250_050_000n, 'DOS MILLONES QUINIENTOS MIL QUINIENTOS PESOS 00/100 M.N.'],
  ])('%s centavos → %s', (cents, words) => {
    expect(amountInWords(cents)).toBe(words)
  })

  it('rechaza negativos', () => {
    expect(() => amountInWords(-1n)).toThrow()
  })
})

describe('snapshot y marcadores (I-05)', () => {
  it('el snapshot de ejemplo pasa el esquema', () => {
    expect(parseSnapshot(JSON.parse(JSON.stringify(receiptSnapshot)))).toEqual(receiptSnapshot)
  })

  it('un snapshot con importe no entero no pasa', () => {
    const bad = { ...receiptSnapshot, balance: { ...receiptSnapshot.balance, pending: '10.5' } }
    expect(() => parseSnapshot(bad)).toThrow()
  })

  it('resuelve la plantilla RECEIPT v1', () => {
    expect(resolveMarkers(RECEIPT_BODY_V1, { snapshot: receiptSnapshot, folio: 'R-000123' })).toBe(
      'Recibimos de María Fernanda de la Garza Villarreal la cantidad de $15,000.00 (QUINCE MIL PESOS 00/100 M.N.) como abono al evento del sábado 14 de noviembre de 2026 en Jardín Las Palmas.',
    )
  })

  it('un valor vacío sale como raya; el folio viene del documento', () => {
    expect(
      resolveMarkers('RFC {{empresa.rfc}} · {{ documento.folio }}', {
        snapshot: receiptSnapshot,
        folio: 'R-000123',
      }),
    ).toBe('RFC — · R-000123')
  })

  it('un marcador desconocido es un error', () => {
    expect(() =>
      resolveMarkers('{{cliente.apodo}}', { snapshot: receiptSnapshot, folio: 'R-1' }),
    ).toThrow(/cliente.apodo/)
  })
})

describe('compartir y estado del recibo', () => {
  it('wa.me con lada de México para 10 dígitos', () => {
    expect(waLink('664 555 0101', 'Hola y adiós')).toBe(
      'https://wa.me/526645550101?text=Hola%20y%20adi%C3%B3s',
    )
    expect(waLink('+52 664 555 0101', 'x')).toBe('https://wa.me/526645550101?text=x')
  })

  it('texto para compartir', () => {
    expect(shareText('RECEIPT', 'R-000123', 'Jardín', '$5,000.00')).toBe(
      'Recibo R-000123 de Jardín por $5,000.00',
    )
    expect(shareText('CONTRACT', 'C-000001', 'Jardín')).toBe('Contrato C-000001 de Jardín')
  })

  it('texto por estado técnico', () => {
    expect(receiptStatusText('PENDING')).toBe('Generando…')
    expect(receiptStatusText('READY')).toBeNull()
    expect(receiptStatusText('FAILED')).toBe('No se pudo generar')
    expect(receiptStatusText('MISSING')).toBe('Se está regenerando')
  })
})
```

- [ ] **Step 3: Ejecutar y comprobar que falla**

Run: `pnpm vitest run --project unit tests/unit/documents-domain.test.ts`
Expected: FAIL — módulos inexistentes.

- [ ] **Step 4: Implementar**

`src/modules/documents/domain/folio.ts`:

```ts
import type { DocumentKind } from '@/generated/prisma/enums'

/** O-04: `C-000123`, `R-000123`, `E-000123`. Una secuencia por tipo; puede tener huecos (§8.2). */
export const FOLIO_PREFIX: Record<DocumentKind, 'C' | 'R' | 'E'> = {
  CONTRACT: 'C',
  RECEIPT: 'R',
  STATEMENT: 'E',
}

export const FOLIO_SEQUENCE: Record<DocumentKind, string> = {
  CONTRACT: 'doc_folio_contract_seq',
  RECEIPT: 'doc_folio_receipt_seq',
  STATEMENT: 'doc_folio_statement_seq',
}

export function formatFolio(kind: DocumentKind, n: bigint): string {
  if (n < 1n) throw new Error('Folio inválido')
  return `${FOLIO_PREFIX[kind]}-${n.toString().padStart(6, '0')}`
}
```

`src/modules/documents/domain/amount-in-words.ts`:

```ts
import { assertSafeInteger, type Cents } from '@/lib/money'

const UNITS = [
  '', 'UN', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE', 'OCHO', 'NUEVE', 'DIEZ', 'ONCE',
  'DOCE', 'TRECE', 'CATORCE', 'QUINCE', 'DIECISÉIS', 'DIECISIETE', 'DIECIOCHO', 'DIECINUEVE',
  'VEINTE', 'VEINTIÚN', 'VEINTIDÓS', 'VEINTITRÉS', 'VEINTICUATRO', 'VEINTICINCO', 'VEINTISÉIS',
  'VEINTISIETE', 'VEINTIOCHO', 'VEINTINUEVE',
] as const
const TENS = ['', '', '', 'TREINTA', 'CUARENTA', 'CINCUENTA', 'SESENTA', 'SETENTA', 'OCHENTA', 'NOVENTA'] as const
const HUNDREDS = [
  '', 'CIENTO', 'DOSCIENTOS', 'TRESCIENTOS', 'CUATROCIENTOS', 'QUINIENTOS', 'SEISCIENTOS',
  'SETECIENTOS', 'OCHOCIENTOS', 'NOVECIENTOS',
] as const

function below1000(n: number): string {
  if (n === 0) return ''
  if (n === 100) return 'CIEN'
  const parts: string[] = []
  const hundreds = Math.floor(n / 100)
  const rest = n % 100
  if (hundreds > 0) parts.push(HUNDREDS[hundreds] ?? '')
  if (rest > 0 && rest < 30) parts.push(UNITS[rest] ?? '')
  if (rest >= 30) {
    const unit = rest % 10
    parts.push(`${TENS[Math.floor(rest / 10)] ?? ''}${unit > 0 ? ` Y ${UNITS[unit] ?? ''}` : ''}`)
  }
  return parts.join(' ')
}

function belowMillion(n: number): string {
  const thousands = Math.floor(n / 1000)
  const rest = n % 1000
  const parts: string[] = []
  if (thousands === 1) parts.push('MIL')
  if (thousands > 1) parts.push(`${below1000(thousands)} MIL`)
  if (rest > 0) parts.push(below1000(rest))
  return parts.join(' ')
}

/** Decisión 13: "CINCO MIL PESOS 00/100 M.N.". Apócope "UN"/"VEINTIÚN" como en un cheque. */
export function amountInWords(cents: Cents): string {
  if (cents < 0n) throw new Error('El importe con letra no admite negativos')
  const pesos = assertSafeInteger(cents / 100n)
  const centavos = (cents % 100n).toString().padStart(2, '0')
  if (pesos === 0) return `CERO PESOS ${centavos}/100 M.N.`
  if (pesos === 1) return `UN PESO ${centavos}/100 M.N.`
  const millions = Math.floor(pesos / 1_000_000)
  const rest = pesos % 1_000_000
  const parts: string[] = []
  if (millions === 1) parts.push('UN MILLÓN')
  if (millions > 1) parts.push(`${belowMillion(millions)} MILLONES`)
  if (rest > 0) parts.push(belowMillion(rest))
  const currency = rest === 0 ? 'DE PESOS' : 'PESOS'
  return `${parts.join(' ')} ${currency} ${centavos}/100 M.N.`
}
```

`src/modules/documents/domain/snapshot.ts`:

```ts
import { z } from 'zod'

const money = z.string().regex(/^-?\d+$/, 'Importe en centavos')

const logoRef = z.object({
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  ext: z.enum(['png', 'jpg', 'webp']),
})

const common = {
  snapshotVersion: z.literal(1),
  issuedAtLocal: z.string(),
  company: z.object({
    name: z.string(),
    legalName: z.string(),
    taxId: z.string().nullable(),
    address: z.string().nullable(),
    phone: z.string().nullable(),
    email: z.string().nullable(),
    primaryColor: z.string(),
    logo: logoRef.nullable(),
  }),
  customer: z.object({ name: z.string(), phone: z.string(), email: z.string().nullable() }),
  event: z.object({
    typeLabel: z.string().nullable(),
    dateLong: z.string(),
    timeLabel: z.string(),
    venueName: z.string(),
    attendees: z.number().int().nullable(),
    sellerName: z.string(),
    statusLabel: z.string(),
  }),
  lines: z.array(
    z.object({
      description: z.string(),
      quantity: z.number().int(),
      unitAmount: money,
      amount: money,
    }),
  ),
  balance: z.object({
    contracted: money,
    collected: money,
    pending: money,
    credit: money,
    minDeposit: money.nullable(),
    settleByLong: z.string(),
  }),
}

/** §8.2: todo lo que el PDF muestra, ya resuelto. V4b agrega CONTRACT y STATEMENT a la unión. */
export const receiptSnapshotSchema = z.object({
  ...common,
  kind: z.literal('RECEIPT'),
  receipt: z.object({
    paymentId: z.string(),
    amount: money,
    amountInWords: z.string(),
    methodLabel: z.string(),
    paidOnLong: z.string(),
    reference: z.string().nullable(),
    registeredByName: z.string(),
    // D-27: en V4 todo recibo sale Pendiente; V6 emite la versión Aceptado/Rechazado.
    reviewStatus: z.literal('PENDING'),
  }),
})

export const documentSnapshotSchema = z.discriminatedUnion('kind', [receiptSnapshotSchema])

export type ReceiptSnapshot = z.infer<typeof receiptSnapshotSchema>
export type DocumentSnapshot = z.infer<typeof documentSnapshotSchema>
export type CommonSnapshot = Omit<ReceiptSnapshot, 'kind' | 'receipt'>
export type LogoRef = z.infer<typeof logoRef>

export function parseSnapshot(json: unknown): DocumentSnapshot {
  return documentSnapshotSchema.parse(json)
}
```

`src/modules/documents/domain/labels.ts`:

```ts
import type { DocumentKind, EventStatus } from '@/generated/prisma/enums'

export const EVENT_STATUS_LABEL: Record<EventStatus, string> = {
  DRAFT: 'Borrador',
  QUOTED: 'Cotizado',
  HOLD: 'Apartado',
  CONFIRMED: 'Confirmado',
  EXPIRED: 'Vencido',
  CANCELLED: 'Cancelado',
  COMPLETED: 'Realizado',
}

export const METHOD_LABEL = { CASH: 'Efectivo', TRANSFER: 'Transferencia', OTHER: 'Otro' } as const

export const DOCUMENT_TITLE: Record<DocumentKind, string> = {
  CONTRACT: 'Contrato',
  RECEIPT: 'Recibo',
  STATEMENT: 'Estado de cuenta',
}

/** D-27: estado de revisión del abono, distinto del estado técnico del PDF. */
export const REVIEW_STATUS_LABEL = { PENDING: 'Pendiente' } as const

export type RenderStatusName = 'PENDING' | 'READY' | 'FAILED' | 'MISSING'

export function receiptStatusText(status: RenderStatusName): string | null {
  switch (status) {
    case 'PENDING':
      return 'Generando…'
    case 'READY':
      return null
    case 'FAILED':
      return 'No se pudo generar'
    case 'MISSING':
      return 'Se está regenerando'
  }
}
```

`src/modules/documents/domain/markers.ts`:

```ts
import { formatMoney } from '@/lib/money'
import type { DocumentSnapshot } from './snapshot'

export type MarkerContext = { snapshot: DocumentSnapshot; folio: string }

const EMPTY = '—'
const money = (cents: string | null) => (cents === null ? null : formatMoney(BigInt(cents)))

function receiptOf(c: MarkerContext, key: string) {
  if (c.snapshot.kind !== 'RECEIPT') throw new Error(`El marcador ${key} solo aplica al recibo`)
  return c.snapshot.receipt
}

/** Variables cerradas de las plantillas (§8.2). Agregar una es un cambio de código, no de plantilla. */
export const MARKERS: Readonly<Record<string, (c: MarkerContext) => string | null>> = {
  'empresa.nombre': (c) => c.snapshot.company.name,
  'empresa.razonSocial': (c) => c.snapshot.company.legalName,
  'empresa.rfc': (c) => c.snapshot.company.taxId,
  'empresa.direccion': (c) => c.snapshot.company.address,
  'empresa.telefono': (c) => c.snapshot.company.phone,
  'empresa.correo': (c) => c.snapshot.company.email,
  'cliente.nombre': (c) => c.snapshot.customer.name,
  'cliente.telefono': (c) => c.snapshot.customer.phone,
  'cliente.correo': (c) => c.snapshot.customer.email,
  'evento.tipo': (c) => c.snapshot.event.typeLabel,
  'evento.fecha': (c) => c.snapshot.event.dateLong,
  'evento.horario': (c) => c.snapshot.event.timeLabel,
  'evento.salon': (c) => c.snapshot.event.venueName,
  'evento.asistentes': (c) =>
    c.snapshot.event.attendees === null ? null : String(c.snapshot.event.attendees),
  'evento.vendedor': (c) => c.snapshot.event.sellerName,
  'evento.estado': (c) => c.snapshot.event.statusLabel,
  'saldo.contratado': (c) => money(c.snapshot.balance.contracted),
  'saldo.cobrado': (c) => money(c.snapshot.balance.collected),
  'saldo.pendiente': (c) => money(c.snapshot.balance.pending),
  'saldo.aFavor': (c) => money(c.snapshot.balance.credit),
  'saldo.anticipoMinimo': (c) => money(c.snapshot.balance.minDeposit),
  'saldo.liquidarAntesDel': (c) => c.snapshot.balance.settleByLong,
  'documento.folio': (c) => c.folio,
  'documento.emitido': (c) => c.snapshot.issuedAtLocal,
  'recibo.importe': (c) => money(receiptOf(c, 'recibo.importe').amount),
  'recibo.importeConLetra': (c) => receiptOf(c, 'recibo.importeConLetra').amountInWords,
  'recibo.metodo': (c) => receiptOf(c, 'recibo.metodo').methodLabel,
  'recibo.fecha': (c) => receiptOf(c, 'recibo.fecha').paidOnLong,
  'recibo.referencia': (c) => receiptOf(c, 'recibo.referencia').reference,
}

export function resolveMarkers(body: string, ctx: MarkerContext): string {
  return body.replace(/\{\{\s*([A-Za-z]+\.[A-Za-z]+)\s*\}\}/g, (_match, key: string) => {
    const get = MARKERS[key]
    if (!get) throw new Error(`Marcador desconocido: ${key}`)
    const value = get(ctx)
    return value === null || value === '' ? EMPTY : value
  })
}
```

`src/modules/documents/domain/share.ts`:

```ts
import type { DocumentKind } from '@/generated/prisma/enums'
import { DOCUMENT_TITLE } from './labels'

/** Decisión 6 de V4: respaldo cuando el navegador no comparte archivos. 10 dígitos → lada 52. */
export function waLink(phone: string, text: string): string {
  const digits = phone.replace(/\D/g, '')
  const full = digits.length === 10 ? `52${digits}` : digits
  return `https://wa.me/${full}?text=${encodeURIComponent(text)}`
}

export function shareText(
  kind: DocumentKind,
  folio: string,
  companyName: string,
  amount?: string,
): string {
  const base = `${DOCUMENT_TITLE[kind]} ${folio} de ${companyName}`
  return amount ? `${base} por ${amount}` : base
}
```

- [ ] **Step 5: Ejecutar y comprobar**

Run: `pnpm vitest run --project unit tests/unit/documents-domain.test.ts`
Expected: PASS (todas).

- [ ] **Step 6: Typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/modules/documents/domain tests/helpers/receipt-snapshot.ts tests/unit/documents-domain.test.ts
git commit -m "feat(documents): folio, importe con letra, snapshot y marcadores (dominio)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Layout congelado del recibo v1 y render por versión

**Req/CA:** decisión 2 (layout congelado), decisión 7 (media carta), decisión 12 (logo por hash; WebP sin logo), D-27 ("Revisión del abono: Pendiente"), CA-20 (mismo hash).

**Files:**
- Create: `src/lib/theme/pdf.ts`, `src/modules/documents/assets.ts`, `src/modules/documents/layouts/{types.ts,receipt.v1.tsx,index.tsx}`
- Modify: `src/modules/documents/render.ts`
- Test: `tests/unit/documents-layouts.test.ts`

**Interfaces:**
- Consumes: `pdfMeta` (Task 0), `resolveMarkers`, `ReceiptSnapshot`, `REVIEW_STATUS_LABEL` (Task 2).
- Produces: `LayoutInput = { kind: DocumentKind; layoutVersion: number; snapshot: DocumentSnapshot; folio: string; templateBody: string; issuedAt: Date; logoPath: string | null }`; `documentElement(input: LayoutInput): ReactElement<DocumentProps>`; `renderIssued(input: LayoutInput): Promise<Buffer>`; `ASSETS_DIR = 'documents/assets'`; `logoAssetPath(filesDir: string, logo: LogoRef | null): string | null`; `PDF_INK`, `PDF_MUTED`, `PDF_RULE`.

- [ ] **Step 1: Escribir la prueba que falla**

Crea `tests/unit/documents-layouts.test.ts`:

```ts
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { logoAssetPath } from '@/modules/documents/assets'
import { sha256 } from '@/modules/documents/domain/hash'
import type { LayoutInput } from '@/modules/documents/layouts'
import { renderIssued } from '@/modules/documents/render'
import { RECEIPT_BODY_V1, receiptSnapshot } from '../helpers/receipt-snapshot'

/**
 * Hash fijo del layout RECEIPT v1 con `receiptSnapshot` y sin logo. Si cambia, alguien editó un
 * layout publicado (I-05): se revierte el cambio y se crea `receipt.v2.tsx`.
 */
const RECEIPT_V1_SHA256 = ''

const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)

const input: LayoutInput = {
  kind: 'RECEIPT',
  layoutVersion: 1,
  snapshot: receiptSnapshot,
  folio: 'R-000123',
  templateBody: RECEIPT_BODY_V1,
  issuedAt: new Date('2026-10-19T18:05:00.000Z'),
  logoPath: null,
}

describe('layout RECEIPT v1 (I-05, CA-20)', () => {
  it('dos renders dan el mismo hash, y es el hash fijo del layout', async () => {
    const first = sha256(await renderIssued(input))
    const second = sha256(await renderIssued(input))
    expect(second).toBe(first)
    expect(first).toBe(RECEIPT_V1_SHA256)
  })

  it('con logo PNG el PDF cambia; con WebP no hay ruta de logo', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'citaagil-logo-'))
    const sha = sha256(PNG_1PX)
    await mkdir(path.join(dir, 'documents', 'assets'), { recursive: true })
    await writeFile(path.join(dir, 'documents', 'assets', `${sha}.png`), PNG_1PX)
    const logoPath = logoAssetPath(dir, { sha256: sha, ext: 'png' })
    expect(logoPath).toBe(path.join(dir, 'documents', 'assets', `${sha}.png`))
    const withLogo = sha256(await renderIssued({ ...input, logoPath }))
    expect(withLogo).not.toBe(sha256(await renderIssued(input)))
    expect(logoAssetPath(dir, { sha256: sha, ext: 'webp' })).toBeNull()
    expect(logoAssetPath(dir, null)).toBeNull()
  })

  it('un tipo o versión sin layout es un error', () => {
    expect(() => renderIssued({ ...input, layoutVersion: 2 })).toThrow(/Sin layout/)
  })
})
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `pnpm vitest run --project unit tests/unit/documents-layouts.test.ts`
Expected: FAIL — no existen `assets`, `layouts` ni `renderIssued`.

- [ ] **Step 3: Implementar**

`src/lib/theme/pdf.ts`:

```ts
/** Colores fijos de los PDF (D-25: los hex viven solo en src/lib/theme). La marca entra por el snapshot. */
export const PDF_INK = '#1A1A1A'
export const PDF_MUTED = '#5C5C5C'
export const PDF_RULE = '#C8C8C8'
```

`src/modules/documents/assets.ts`:

```ts
import path from 'node:path'
import type { LogoRef } from './domain/snapshot'

/** Copias del logo por contenido (decisión 12). Nunca se borran: un PDF viejo las sigue usando. */
export const ASSETS_DIR = path.join('documents', 'assets')

/** react-pdf no lee WebP: el PDF muestra solo el nombre de la empresa. */
export function logoAssetPath(filesDir: string, logo: LogoRef | null): string | null {
  if (!logo || logo.ext === 'webp') return null
  return path.join(filesDir, ASSETS_DIR, `${logo.sha256}.${logo.ext}`)
}
```

`src/modules/documents/layouts/types.ts`:

```ts
import type { DocumentSnapshot } from '../domain/snapshot'

/** `body` ya viene con los marcadores resueltos. */
export type LayoutProps<S extends DocumentSnapshot> = {
  snapshot: S
  folio: string
  body: string
  issuedAt: Date
  logoPath: string | null
}
```

`src/modules/documents/layouts/receipt.v1.tsx`:

```tsx
import { Document, Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import { formatMoney } from '@/lib/money'
import { PDF_INK, PDF_MUTED, PDF_RULE } from '@/lib/theme/pdf'
import { REVIEW_STATUS_LABEL } from '../domain/labels'
import type { ReceiptSnapshot } from '../domain/snapshot'
import { pdfMeta } from '../meta'
import type { LayoutProps } from './types'

// PUBLICADO. No editar: un cambio de diseño es `receipt.v2.tsx` y una plantilla nueva (I-05).

const money = (cents: string) => formatMoney(BigInt(cents))

const s = StyleSheet.create({
  page: {
    paddingTop: 30,
    paddingHorizontal: 40,
    fontFamily: 'Helvetica',
    fontSize: 10,
    color: PDF_INK,
  },
  // Media carta (decisión 7): la mitad superior de la hoja, con línea de corte.
  half: { height: 366 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottomWidth: 1,
    borderBottomColor: PDF_RULE,
    paddingBottom: 8,
  },
  brand: { flexDirection: 'row', alignItems: 'center', maxWidth: 330 },
  logo: { width: 44, height: 44, objectFit: 'contain', marginRight: 8 },
  company: { fontFamily: 'Helvetica-Bold', fontSize: 12 },
  muted: { color: PDF_MUTED, fontSize: 8 },
  folioBox: { alignItems: 'flex-end' },
  title: { fontFamily: 'Helvetica-Bold', fontSize: 14 },
  amount: { fontFamily: 'Helvetica-Bold', fontSize: 18, marginTop: 10 },
  words: { fontSize: 9, color: PDF_MUTED },
  body: { marginTop: 8, lineHeight: 1.4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 },
  cell: { width: '50%', marginBottom: 5, paddingRight: 8 },
  label: { color: PDF_MUTED, fontSize: 8 },
  review: { marginTop: 6, fontFamily: 'Helvetica-Bold' },
  cut: { marginTop: 10, borderBottomWidth: 1, borderBottomColor: PDF_RULE, borderStyle: 'dashed' },
})

function Cell({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.cell}>
      <Text style={s.label}>{label}</Text>
      <Text>{value}</Text>
    </View>
  )
}

export function ReceiptV1({ snapshot, folio, body, issuedAt, logoPath }: LayoutProps<ReceiptSnapshot>) {
  const r = snapshot.receipt
  const { company, customer, event, balance } = snapshot
  return (
    <Document {...pdfMeta(issuedAt, `Recibo ${folio}`)}>
      <Page size="LETTER" style={s.page}>
        <View style={s.half}>
          <View style={{ height: 4, backgroundColor: company.primaryColor, marginBottom: 10 }} />
          <View style={s.header}>
            <View style={s.brand}>
              {logoPath ? <Image src={logoPath} style={s.logo} /> : null}
              <View>
                <Text style={s.company}>{company.name}</Text>
                {company.address ? <Text style={s.muted}>{company.address}</Text> : null}
                {company.phone ? <Text style={s.muted}>Tel. {company.phone}</Text> : null}
              </View>
            </View>
            <View style={s.folioBox}>
              <Text style={s.title}>Recibo</Text>
              <Text>{folio}</Text>
              <Text style={s.muted}>Emitido el {snapshot.issuedAtLocal}</Text>
            </View>
          </View>
          <Text style={s.amount}>{money(r.amount)}</Text>
          <Text style={s.words}>{r.amountInWords}</Text>
          {body.split(/\n{2,}/).map((paragraph, i) => (
            <Text key={i} style={s.body}>
              {paragraph}
            </Text>
          ))}
          <View style={s.grid}>
            <Cell label="Cliente" value={customer.name} />
            <Cell label="Evento" value={`${event.dateLong} · ${event.venueName}`} />
            <Cell
              label="Método"
              value={r.reference ? `${r.methodLabel} · ${r.reference}` : r.methodLabel}
            />
            <Cell label="Fecha del abono" value={r.paidOnLong} />
            <Cell
              label="Saldo después del abono"
              value={`Pendiente ${money(balance.pending)} · A favor ${money(balance.credit)}`}
            />
            <Cell label="Registró" value={r.registeredByName} />
          </View>
          <Text style={s.review}>Revisión del abono: {REVIEW_STATUS_LABEL[r.reviewStatus]}</Text>
          <View style={s.cut} />
        </View>
      </Page>
    </Document>
  )
}
```

`src/modules/documents/layouts/index.tsx`:

```tsx
import type { ReactElement } from 'react'
import type { DocumentProps } from '@react-pdf/renderer'
import type { DocumentKind } from '@/generated/prisma/enums'
import { resolveMarkers } from '../domain/markers'
import type { DocumentSnapshot } from '../domain/snapshot'
import { ReceiptV1 } from './receipt.v1'

export type LayoutInput = {
  kind: DocumentKind
  layoutVersion: number
  snapshot: DocumentSnapshot
  folio: string
  templateBody: string
  issuedAt: Date
  logoPath: string | null
}

/** Registro de layouts publicados. Una versión nueva se agrega aquí; las viejas se quedan (I-05). */
export function documentElement(input: LayoutInput): ReactElement<DocumentProps> {
  const body = resolveMarkers(input.templateBody, { snapshot: input.snapshot, folio: input.folio })
  const common = { folio: input.folio, body, issuedAt: input.issuedAt, logoPath: input.logoPath }
  if (input.kind === 'RECEIPT' && input.layoutVersion === 1 && input.snapshot.kind === 'RECEIPT') {
    // Se llama como función: el resultado es el `<Document>` que espera `renderToBuffer`.
    return ReceiptV1({ snapshot: input.snapshot, ...common })
  }
  throw new Error(`Sin layout para ${input.kind} v${input.layoutVersion}`)
}
```

Reemplaza `src/modules/documents/render.ts`:

```ts
import type { ReactElement } from 'react'
import { renderToBuffer, type DocumentProps } from '@react-pdf/renderer'
import { documentElement, type LayoutInput } from './layouts'

/** Solo lo importan el worker y la CLI (§8.2 fase 2). La app web nunca carga react-pdf. */
export function renderPdf(element: ReactElement<DocumentProps>): Promise<Buffer> {
  return renderToBuffer(element)
}

/** Render exclusivamente desde snapshot + plantilla + layout (§8.2). Lanza si no hay layout. */
export function renderIssued(input: LayoutInput): Promise<Buffer> {
  return renderPdf(documentElement(input))
}
```

- [ ] **Step 4: Fijar el hash del layout**

Run: `pnpm vitest run --project unit tests/unit/documents-layouts.test.ts`
Expected: el primer caso falla solo en `expect(first).toBe(RECEIPT_V1_SHA256)` y muestra el hash recibido (64 hex). Copia **ese** valor en `RECEIPT_V1_SHA256`. Los otros dos casos pasan.

Run de nuevo: Expected: PASS 3/3. Repite una vez más la corrida para confirmar que el hash no cambia entre procesos.

- [ ] **Step 5: Sin hex fuera del tema y sin react-pdf en la app**

Run: `pnpm vitest run --project unit tests/unit/no-brand-hex.test.ts && ! grep -rn "@react-pdf/renderer\|modules/documents/render\|modules/documents/layouts" src/app`
Expected: PASS y ninguna coincidencia.

- [ ] **Step 6: Typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/lib/theme/pdf.ts src/modules/documents tests/unit/documents-layouts.test.ts
git commit -m "feat(documents): layout congelado del recibo v1 y render por versión

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: El abono emite su recibo en la misma transacción (fase 1)

**Req/CA:** §3.6, §5.4 (`registerPayment` → `IssuedDocument RECEIPT (PENDING)` + job vía `fromPrisma(tx)`), CA-4 (un solo recibo por clave), CA-20 (commit sin worker; una sola fila por pago), CA-21 (rollback sin trabajo), CA-23, I-09, decisión 5 (módulo apagado emite igual).

**Files:**
- Modify: `src/jobs/queues.ts`, `src/jobs/boss.ts`, `vitest.config.ts`, `next.config.ts`, `src/usecases/post-payment.ts`
- Create: `tests/helpers/boss-teardown.ts`, `src/modules/documents/service.ts`, `src/usecases/document-snapshot.ts`, `src/usecases/issue-document.ts`, `tests/helpers/documents-seed.ts`
- Test: `tests/db/receipt-issue.test.ts`

**Interfaces:**
- Consumes: `formatFolio`, `FOLIO_SEQUENCE`, `receiptSnapshotSchema`, `amountInWords`, `EVENT_STATUS_LABEL`, `METHOD_LABEL` (Task 2).
- Produces:
  - `QUEUES.documentsRender = 'documents.render'`; `getBoss()` deja las colas creadas; `stopBoss(): Promise<void>`.
  - `documentsService.insertIssued(tx: Tx, p: IssueRow): Promise<{ id: string; folio: string }>` con `IssueRow = { kind: DocumentKind; eventId: string; paymentId: string | null; issuedById: string; issuedAt: Date; snapshot: DocumentSnapshot; supersedesId: string | null; reason: string | null }`.
  - `commonSnapshot(tx, eventId, issuedAt): Promise<CommonSnapshot>`, `buildReceiptSnapshot(tx, { eventId, paymentId }, issuedAt): Promise<ReceiptSnapshot>`.
  - `issueReceiptInTx(tx, ctx, { eventId, paymentId }): Promise<{ documentId: string; folio: string }>`, `enqueueRender(tx, documentId): Promise<string | null>`.
  - `seedPaidReceipt(opts?)`, `renderJobs(documentId?)` en `tests/helpers/documents-seed.ts`.

- [ ] **Step 1: Cola y arranque de pg-boss para productores**

`src/jobs/queues.ts`, añade la cola:

```ts
export const QUEUES = {
  ping: 'ping',
  heartbeat: 'worker.heartbeat',
  holdsExpire: 'holds.expire',
  eventsComplete: 'events.complete',
  maintenanceCleanup: 'maintenance.cleanup',
  documentsRender: 'documents.render',
} as const
```

En `src/jobs/boss.ts`:

1. Dentro de `getBoss`, después de `await boss.start()`, añade `await ensureQueues(boss)` (la app web y la CLI encolan sin pasar por el worker; `createQueue` es idempotente).
2. Al final de `ensureQueues`:

```ts
  // §8.3: retryLimit 3 (4 intentos), backoff, 180 s por intento.
  await boss.createQueue(QUEUES.documentsRender, {
    retryLimit: 3,
    retryDelay: 5,
    retryBackoff: true,
    expireInSeconds: 180,
  })
```

3. Añade:

```ts
/** Detiene la instancia (si la hay) y permite crear otra. Pruebas y CLI; el worker usa su `stop`. */
export async function stopBoss(): Promise<void> {
  const current = instance
  instance = null
  if (!current) return
  try {
    await (await current).stop({ graceful: false })
  } catch {
    // Ya detenida por `worker.stop()` o nunca arrancó: no hay nada que cerrar.
  }
}
```

Crea `tests/helpers/boss-teardown.ts`:

```ts
// Primero la base de pruebas: `@/lib/config` lee DATABASE_URL al importarse.
import './db'
import { afterAll } from 'vitest'
import { stopBoss } from '@/jobs/boss'

// Desde V4a cada abono encola `documents.render`: cada archivo de BD cierra su pg-boss al final.
afterAll(stopBoss)
```

En `vitest.config.ts`, proyecto `db`, añade `setupFiles: ['tests/helpers/boss-teardown.ts'],` junto a `globalSetup`.

En `next.config.ts`, añade dentro de `nextConfig`:

```ts
  // pg-boss encola desde las Server Actions (V4a); se carga de node_modules, sin empaquetarlo.
  serverExternalPackages: ['pg-boss'],
```

- [ ] **Step 2: Ayudantes de prueba**

Crea `tests/helpers/documents-seed.ts`:

```ts
import { randomUUID } from 'node:crypto'
import type { Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { registerPayment } from '@/usecases/register-payment'
import { withPgClient } from './db'
import { owner, seedHeldEvent, seedVenue } from './scheduling-seed'

/** HOLD vigente con contratado 15 000.00 y un abono de 1 000.00; devuelve su recibo. */
export async function seedPaidReceipt(opts: { ctx?: (venueId: string) => Ctx; venueName?: string } = {}) {
  const venue = await seedVenue(opts.venueName ? { name: opts.venueName } : {})
  const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() + 3_600_000) })
  await prisma.eventLine.create({
    data: {
      eventId: event.id,
      kind: 'BASE',
      description: 'Renta',
      unitAmount: 1_500_000n,
      amount: 1_500_000n,
    },
  })
  const ctx = opts.ctx ? opts.ctx(venue.id) : owner
  const result = await registerPayment(ctx, event.id, {
    idempotencyKey: randomUUID(),
    amount: '1000.00',
    method: 'CASH',
  })
  const doc = await prisma.issuedDocument.findFirstOrThrow({
    where: { paymentId: result.paymentId, kind: 'RECEIPT' },
  })
  return { venue, event, paymentId: result.paymentId, doc }
}

/** Trabajos `documents.render` en pg-boss (todos, o los de un documento por `singletonKey`). */
export function renderJobs(documentId?: string): Promise<number> {
  return withPgClient(async (c) => {
    const r = documentId
      ? await c.query<{ n: number }>(
          `SELECT count(*)::int AS n FROM pgboss.job WHERE name = 'documents.render' AND singleton_key = $1`,
          [documentId],
        )
      : await c.query<{ n: number }>(
          `SELECT count(*)::int AS n FROM pgboss.job WHERE name = 'documents.render'`,
        )
    return r.rows[0]?.n ?? 0
  })
}
```

- [ ] **Step 3: Escribir la prueba que falla**

Crea `tests/db/receipt-issue.test.ts`:

```ts
import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { systemCtx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { resolveMarkers } from '@/modules/documents/domain/markers'
import { parseSnapshot } from '@/modules/documents/domain/snapshot'
import { lockEventInScope } from '@/modules/events/lock'
import { toPaymentDraft } from '@/modules/payments/schemas'
import { holdEvent } from '@/usecases/hold-event'
import { issueReceiptInTx } from '@/usecases/issue-document'
import { postPaymentInTx } from '@/usecases/post-payment'
import { registerPayment } from '@/usecases/register-payment'
import { renderJobs, seedPaidReceipt } from '../helpers/documents-seed'
import {
  owner,
  resetScheduling,
  seedEvent,
  seedHeldEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'

describe('recibo en la transacción del abono (§5.4, CA-4, CA-20)', () => {
  beforeEach(resetScheduling)

  it('el abono deja un RECEIPT PENDING con su snapshot y su trabajo, aunque no haya worker', async () => {
    const { event, paymentId, doc } = await seedPaidReceipt({ ctx: (v) => sellerOf(v) })
    expect(doc).toMatchObject({
      kind: 'RECEIPT',
      eventId: event.id,
      paymentId,
      renderStatus: 'PENDING',
      renderAttempts: 0,
      templateVersion: 1,
      layoutVersion: 1,
      issuedById: 'u-seller',
      originalOf: `RECEIPT:${paymentId}`,
      supersedesId: null,
    })
    expect(doc.folio).toMatch(/^R-\d{6}$/)
    const snapshot = parseSnapshot(doc.dataSnapshot)
    expect(snapshot.kind).toBe('RECEIPT')
    if (snapshot.kind !== 'RECEIPT') return
    expect(snapshot.receipt).toMatchObject({
      paymentId,
      amount: '100000',
      amountInWords: 'MIL PESOS 00/100 M.N.',
      methodLabel: 'Efectivo',
      registeredByName: 'Vendedora',
      reviewStatus: 'PENDING',
    })
    // Saldo después del abono, leído bajo el candado.
    expect(snapshot.balance).toMatchObject({
      contracted: '1500000',
      collected: '100000',
      pending: '1400000',
    })
    expect(snapshot.event.statusLabel).toBe('Apartado')
    expect(await renderJobs(doc.id)).toBe(1)
    const audit = await prisma.auditLog.findMany({ where: { entity: 'IssuedDocument', entityId: doc.id } })
    expect(audit.map((a) => a.action)).toEqual(['document.issue'])
  })

  it('CA-4: la misma clave no emite un segundo recibo', async () => {
    const venue = await seedVenue()
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() + 3_600_000) })
    const input = { idempotencyKey: randomUUID(), amount: '500.00', method: 'CASH' as const }
    const first = await registerPayment(owner, event.id, input)
    expect(await registerPayment(owner, event.id, input)).toEqual(first)
    expect(await prisma.issuedDocument.count({ where: { eventId: event.id } })).toBe(1)
  })

  it('folios crecientes: un recibo por abono', async () => {
    const venue = await seedVenue()
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() + 3_600_000) })
    for (const amount of ['100.00', '200.00']) {
      await registerPayment(owner, event.id, { idempotencyKey: randomUUID(), amount, method: 'CASH' })
    }
    const folios = (
      await prisma.issuedDocument.findMany({ where: { eventId: event.id }, orderBy: { folio: 'asc' } })
    ).map((d) => Number(d.folio.slice(2)))
    expect(folios).toHaveLength(2)
    expect(folios[1]).toBeGreaterThan(folios[0]!)
  })

  it('CA-21: si la transacción falla después del recibo, no queda ni fila ni trabajo', async () => {
    const venue = await seedVenue()
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() + 3_600_000) })
    const before = await renderJobs()
    await expect(
      withTx(async (tx) => {
        await lockEventInScope(tx, owner, event.id)
        await postPaymentInTx(tx, owner, event.id, toPaymentDraft({ amount: '100.00', method: 'CASH' }))
        throw new Error('rollback')
      }),
    ).rejects.toThrow('rollback')
    expect(await prisma.payment.count()).toBe(0)
    expect(await prisma.issuedDocument.count()).toBe(0)
    expect(await renderJobs()).toBe(before)
  })

  it('"Apartar y abonar" también emite el recibo', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id)
    await prisma.eventLine.create({
      data: { eventId: event.id, kind: 'BASE', description: 'Renta', unitAmount: 1_500_000n, amount: 1_500_000n },
    })
    const result = await holdEvent(sellerOf(venue.id), event.id, {
      idempotencyKey: randomUUID(),
      payment: { amount: '4500.00', method: 'TRANSFER', reference: 'SPEI 123' },
    })
    expect(result.payment).toMatchObject({ confirmed: true })
    const doc = await prisma.issuedDocument.findFirstOrThrow({ where: { eventId: event.id } })
    const snapshot = parseSnapshot(doc.dataSnapshot)
    expect(snapshot.event.statusLabel).toBe('Confirmado')
  })

  it('decisión 5: con el módulo de documentos apagado el recibo se emite igual', async () => {
    await prisma.settings.update({
      where: { id: 1 },
      data: { enabledModules: { commissions: true, expenses: true, notifications: true, documents: false } },
    })
    const { doc } = await seedPaidReceipt()
    expect(doc.renderStatus).toBe('PENDING')
  })

  it('CA-23: el actor de sistema no emite', async () => {
    const { event, paymentId } = await seedPaidReceipt()
    await expect(
      withTx((tx) => issueReceiptInTx(tx, systemCtx('worker:prueba'), { eventId: event.id, paymentId })),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })

  it('toda plantilla activa resuelve sus marcadores con un snapshot real', async () => {
    const { doc } = await seedPaidReceipt()
    const snapshot = parseSnapshot(doc.dataSnapshot)
    const templates = await prisma.documentTemplate.findMany({ where: { isActive: true } })
    expect(templates).toHaveLength(3)
    for (const t of templates) {
      const text = resolveMarkers(t.body, { snapshot, folio: 'X-000001' })
      expect(text).not.toContain('{{')
    }
  })
})
```

- [ ] **Step 4: Ejecutar y comprobar que falla**

Run: `pnpm vitest run --project db tests/db/receipt-issue.test.ts`
Expected: FAIL — no existen `@/usecases/issue-document` ni el recibo.

- [ ] **Step 5: Servicio del módulo**

Crea `src/modules/documents/service.ts`:

```ts
import type { DocumentKind } from '@/generated/prisma/enums'
import { Prisma, type Tx } from '@/lib/db'
import { AppError } from '@/lib/errors'
import { FOLIO_SEQUENCE, formatFolio } from './domain/folio'
import type { DocumentSnapshot } from './domain/snapshot'

export type IssueRow = {
  kind: DocumentKind
  eventId: string
  paymentId: string | null
  issuedById: string
  issuedAt: Date
  snapshot: DocumentSnapshot
  supersedesId: string | null
  reason: string | null
}

function originalOf(p: IssueRow): string | null {
  if (p.supersedesId !== null) return null
  if (p.kind === 'RECEIPT') return `RECEIPT:${p.paymentId}`
  if (p.kind === 'CONTRACT') return `CONTRACT:${p.eventId}`
  return null
}

/** Único escritor de `issued_documents` (§8.2). Siempre con la `tx` del caso de uso. */
export const documentsService = {
  /** Fase 1: plantilla activa, folio de su secuencia y fila PENDING. El trabajo lo encola el caso de uso. */
  async insertIssued(tx: Tx, p: IssueRow): Promise<{ id: string; folio: string }> {
    const template = await tx.documentTemplate.findUnique({ where: { activeKind: p.kind } })
    if (!template) {
      throw new AppError('TEMPLATE_MISSING', 'No hay plantilla activa para este documento', 500)
    }
    const rows = await tx.$queryRaw<{ n: bigint }[]>`
      SELECT nextval(${FOLIO_SEQUENCE[p.kind]}::regclass) AS n`
    const n = rows[0]?.n
    if (n === undefined) throw new Error('nextval sin resultado')
    return tx.issuedDocument.create({
      data: {
        kind: p.kind,
        eventId: p.eventId,
        paymentId: p.paymentId,
        templateId: template.id,
        templateVersion: template.version,
        layoutVersion: template.layoutVersion,
        dataSnapshot: p.snapshot as unknown as Prisma.InputJsonValue,
        folio: formatFolio(p.kind, n),
        issuedAt: p.issuedAt,
        issuedById: p.issuedById,
        supersedesId: p.supersedesId,
        reason: p.reason,
        originalOf: originalOf(p),
      },
      select: { id: true, folio: true },
    })
  },
}
```

- [ ] **Step 6: Snapshot y emisión (casos de uso)**

Crea `src/usecases/document-snapshot.ts`:

```ts
import { formatLongDate } from '@/lib/calendar-format'
import type { Tx } from '@/lib/db'
import { addLocalDays, instantToLocal } from '@/lib/time'
import { amountInWords } from '@/modules/documents/domain/amount-in-words'
import { EVENT_STATUS_LABEL, METHOD_LABEL } from '@/modules/documents/domain/labels'
import type { CommonSnapshot, LogoRef, ReceiptSnapshot } from '@/modules/documents/domain/snapshot'
import { balanceOf, contracted, depositRuleFor, minDeposit } from '@/modules/payments/domain/balance'
import { paymentsService } from '@/modules/payments/service'

function logoRef(logoPath: string | null, sha256: string | null): LogoRef | null {
  if (!logoPath || !sha256) return null
  const ext = logoPath.slice(logoPath.lastIndexOf('.') + 1)
  return ext === 'png' || ext === 'jpg' || ext === 'webp' ? { sha256, ext } : null
}

function timeLabel(e: { startLocal: string | null; endLocal: string | null; endsNextDay: boolean }): string {
  if (!e.startLocal || !e.endLocal) return 'día completo'
  return `${e.startLocal} a ${e.endLocal}${e.endsNextDay ? ' (termina al día siguiente)' : ''}`
}

/**
 * §8.2 fase 1: datos del PDF ya resueltos, leídos con la `tx` que tiene el candado del evento.
 * Fechas en la zona del evento; importes como cadena de centavos. El render no lee nada vivo.
 */
export async function commonSnapshot(tx: Tx, eventId: string, issuedAt: Date): Promise<CommonSnapshot> {
  const company = await tx.company.findUniqueOrThrow({ where: { id: 1 } })
  const settings = await tx.settings.findUniqueOrThrow({ where: { id: 1 } })
  const event = await tx.event.findUniqueOrThrow({
    where: { id: eventId },
    select: {
      status: true,
      eventDate: true,
      startLocal: true,
      endLocal: true,
      endsNextDay: true,
      timeZone: true,
      attendees: true,
      type: true,
      cancellationChargeAmount: true,
      customer: { select: { name: true, phone: true, email: true } },
      venue: { select: { name: true, depositRuleType: true, depositRuleValue: true } },
      seller: { select: { name: true } },
      lines: {
        where: { removedAt: null },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: { description: true, quantity: true, unitAmount: true, amount: true },
      },
    },
  })
  const contractedNow = contracted(event.lines)
  const balance = balanceOf({
    status: event.status,
    cancellationChargeAmount: event.cancellationChargeAmount,
    contracted: contractedNow,
    collected: await paymentsService.collectedFor(tx, eventId),
  })
  const min = minDeposit(depositRuleFor(event.venue, settings), contractedNow)
  const issued = instantToLocal(issuedAt, event.timeZone)
  return {
    snapshotVersion: 1,
    issuedAtLocal: `${formatLongDate(issued.date)}, ${issued.time}`,
    company: {
      name: company.name,
      legalName: company.legalName ?? company.name,
      taxId: company.taxId,
      address: company.address,
      phone: company.phone,
      email: company.email,
      primaryColor: company.primaryColor,
      logo: logoRef(company.logoPath, company.logoSha256),
    },
    customer: {
      name: event.customer.name,
      phone: event.customer.phone,
      email: event.customer.email,
    },
    event: {
      typeLabel: event.type,
      dateLong: formatLongDate(event.eventDate),
      timeLabel: timeLabel(event),
      venueName: event.venue.name,
      attendees: event.attendees,
      sellerName: event.seller.name,
      statusLabel: EVENT_STATUS_LABEL[event.status],
    },
    lines: event.lines.map((l) => ({
      description: l.description,
      quantity: l.quantity,
      unitAmount: l.unitAmount.toString(),
      amount: l.amount.toString(),
    })),
    balance: {
      contracted: balance.contracted.toString(),
      collected: balance.collected.toString(),
      pending: balance.pending.toString(),
      credit: balance.credit.toString(),
      minDeposit: min?.toString() ?? null,
      settleByLong: formatLongDate(addLocalDays(event.eventDate, -settings.settlementDaysBefore)),
    },
  }
}

export async function buildReceiptSnapshot(
  tx: Tx,
  p: { eventId: string; paymentId: string },
  issuedAt: Date,
): Promise<ReceiptSnapshot> {
  const payment = await tx.payment.findUniqueOrThrow({
    where: { id: p.paymentId },
    select: {
      eventId: true,
      amount: true,
      method: true,
      paidAt: true,
      reference: true,
      registeredBy: { select: { name: true } },
      event: { select: { timeZone: true } },
    },
  })
  if (payment.eventId !== p.eventId) throw new Error('El pago no pertenece a este evento')
  const common = await commonSnapshot(tx, p.eventId, issuedAt)
  return {
    ...common,
    kind: 'RECEIPT',
    receipt: {
      paymentId: p.paymentId,
      amount: payment.amount.toString(),
      amountInWords: amountInWords(payment.amount),
      methodLabel: METHOD_LABEL[payment.method],
      paidOnLong: formatLongDate(instantToLocal(payment.paidAt, payment.event.timeZone).date),
      reference: payment.reference,
      registeredByName: payment.registeredBy.name,
      reviewStatus: 'PENDING',
    },
  }
}
```

Crea `src/usecases/issue-document.ts`:

```ts
import { enqueueInTx, QUEUES } from '@/jobs/boss'
import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import type { Tx } from '@/lib/db'
import { ForbiddenError } from '@/lib/errors'
import { audit } from '@/modules/audit/service'
import { receiptSnapshotSchema } from '@/modules/documents/domain/snapshot'
import { documentsService } from '@/modules/documents/service'
import { buildReceiptSnapshot } from './document-snapshot'

/** §8.3: un trabajo por documento (`singletonKey`), en la misma transacción (`fromPrisma`). */
export function enqueueRender(tx: Tx, documentId: string): Promise<string | null> {
  return enqueueInTx(tx, QUEUES.documentsRender, { documentId }, { singletonKey: documentId })
}

/**
 * §5.4 `registerPayment`: recibo del abono recién registrado. El llamador ya tiene el candado del
 * evento y la idempotencia de la operación madre. Decisión 5 de V4: se emite aunque el módulo
 * `documents` esté apagado.
 */
export async function issueReceiptInTx(
  tx: Tx,
  ctx: Ctx,
  p: { eventId: string; paymentId: string },
): Promise<{ documentId: string; folio: string }> {
  if (ctx.actor.kind !== 'user') throw new ForbiddenError()
  authorize(ctx, 'document.issue')
  const issuedAt = new Date()
  const snapshot = receiptSnapshotSchema.parse(await buildReceiptSnapshot(tx, p, issuedAt))
  const doc = await documentsService.insertIssued(tx, {
    kind: 'RECEIPT',
    eventId: p.eventId,
    paymentId: p.paymentId,
    issuedById: ctx.actor.id,
    issuedAt,
    snapshot,
    supersedesId: null,
    reason: null,
  })
  await enqueueRender(tx, doc.id)
  // Entidad `IssuedDocument`: el historial del evento (entidad `Event`) no cambia.
  await audit.record(tx, {
    actorId: actorId(ctx),
    actorLabel: actorLabel(ctx),
    action: 'document.issue',
    entity: 'IssuedDocument',
    entityId: doc.id,
    after: { kind: 'RECEIPT', folio: doc.folio, eventId: p.eventId, paymentId: p.paymentId },
  })
  return { documentId: doc.id, folio: doc.folio }
}
```

En `src/usecases/post-payment.ts`:

1. Añade el import `import { issueReceiptInTx } from './issue-document'`.
2. Justo después de `await commissionsService.insert(tx, { … })` y antes del `audit.record` de `payment.register`, añade:

```ts
  // §5.4 y decisión 5 de V4: recibo PENDING + trabajo de render, en esta misma transacción.
  await issueReceiptInTx(tx, ctx, { eventId, paymentId: payment.id })
```

- [ ] **Step 7: Ejecutar y comprobar**

Run: `pnpm vitest run --project db tests/db/receipt-issue.test.ts`
Expected: PASS 8/8.

- [ ] **Step 8: Las suites de pagos siguen verdes**

Run: `pnpm vitest run --project db tests/db/register-payment.test.ts tests/db/hold-and-pay.test.ts tests/db/reverse-payment.test.ts tests/db/register-refund.test.ts tests/db/ca12-commissions.test.ts tests/db/idempotency-replay.test.ts tests/db/pgboss-tx.test.ts tests/db/worker-schedules.test.ts`
Expected: PASS. Ninguna aserción de auditoría del evento cambia (el recibo audita con entidad `IssuedDocument`). Si alguna prueba cuenta filas de una tabla que ahora crece, **no** cambies la prueba sin avisar al coordinador.

- [ ] **Step 9: Typecheck, lint, build y commit**

Run: `pnpm typecheck && pnpm lint && pnpm build`
Expected: exit 0.

```bash
git add src/jobs src/modules/documents/service.ts src/usecases next.config.ts vitest.config.ts tests/helpers tests/db/receipt-issue.test.ts
git commit -m "feat(documents): el abono emite su recibo PENDING y encola el render en la misma transacción

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Render en el worker con reintentos y limpieza (fase 2)

**Req/CA:** §8.2 fase 2 (render solo desde snapshot, `.tmp` → `fsync` → `rename`, hash, `UPDATE` condicional), §8.3 (`documents.render`, `maintenance.cleanup`), CA-20 (READY con hash; 4 fallos → FAILED), §4.4 (solo el sistema renderiza), decisión 15.

**Files:**
- Modify: `src/modules/documents/service.ts`, `src/jobs/worker.ts`, `src/jobs/handlers/maintenance-cleanup.ts`, `tests/db/maintenance-cleanup.test.ts`
- Create: `src/usecases/render-document.ts`, `src/jobs/handlers/documents-render.ts`
- Test: `tests/db/render-document.test.ts`

**Interfaces:**
- Consumes: `renderIssued`, `LayoutInput`, `logoAssetPath` (Task 3); `parseSnapshot`, `sha256` (Task 0/2); `seedPaidReceipt` (Task 4).
- Produces:
  - `documentsService.claimRenderAttempt(db, id): Promise<{ attempts: number; previousHash: string | null } | null>`, `markReady(db, id, { pdfPath, contentHash, readyAt }): Promise<boolean>`, `recordRenderError(db, id, message, final): Promise<void>`, `markMissing(db, id): Promise<boolean>`, `resetForRetry(db, id): Promise<boolean>`.
  - `RENDER_ACTOR = 'worker:documents.render'`, `MAX_RENDER_ATTEMPTS = 4`, `pdfRelativePath(id)`, `renderDocument(ctx, documentId, render?): Promise<'READY' | 'ALREADY_READY' | 'FAILED' | 'SKIPPED'>`.
  - `runDocumentsRender(jobs)`; `runMaintenanceCleanup` devuelve también `renderTemps: number`.

- [ ] **Step 1: Escribir la prueba que falla**

Crea `tests/db/render-document.test.ts`:

```ts
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { getBoss, QUEUES } from '@/jobs/boss'
import { systemCtx } from '@/lib/authz'
import { env } from '@/lib/config'
import { prisma } from '@/lib/db'
import { sha256 } from '@/modules/documents/domain/hash'
import { MAX_RENDER_ATTEMPTS, RENDER_ACTOR, renderDocument } from '@/usecases/render-document'
import { seedPaidReceipt } from '../helpers/documents-seed'
import { withPgClient } from '../helpers/db'
import { owner, resetScheduling } from '../helpers/scheduling-seed'

const sys = systemCtx(RENDER_ACTOR)
const failing = () => Promise.reject(new Error('falla de prueba'))

describe('render de documentos (§8.2 fase 2, CA-20)', () => {
  beforeEach(resetScheduling)

  it('la cola existe con la política de §8.3', async () => {
    const queue = await (await getBoss()).getQueue(QUEUES.documentsRender)
    expect(queue).toMatchObject({ retryLimit: 3, expireInSeconds: 180 })
  })

  it('deja READY con archivo y hash; un documento listo no se reescribe', async () => {
    const { doc } = await seedPaidReceipt()
    expect(await renderDocument(sys, doc.id)).toBe('READY')
    const ready = await prisma.issuedDocument.findUniqueOrThrow({ where: { id: doc.id } })
    expect(ready).toMatchObject({
      renderStatus: 'READY',
      renderAttempts: 1,
      pdfPath: path.join('documents', `${doc.id}.pdf`),
      lastRenderError: null,
    })
    const bytes = await readFile(path.join(env.FILES_DIR, ready.pdfPath!))
    expect(bytes.subarray(0, 4).toString()).toBe('%PDF')
    expect(ready.contentHash).toBe(sha256(bytes))
    expect(await renderDocument(sys, doc.id)).toBe('ALREADY_READY')
    const again = await prisma.issuedDocument.findUniqueOrThrow({ where: { id: doc.id } })
    expect(again.readyAt).toEqual(ready.readyAt)
  })

  it('los tres primeros fallos se reintentan; el cuarto deja FAILED con el error', async () => {
    const { doc } = await seedPaidReceipt()
    for (let i = 1; i < MAX_RENDER_ATTEMPTS; i += 1) {
      await expect(renderDocument(sys, doc.id, failing)).rejects.toThrow('falla de prueba')
      expect(
        await prisma.issuedDocument.findUniqueOrThrow({ where: { id: doc.id } }),
      ).toMatchObject({ renderStatus: 'PENDING', renderAttempts: i, lastRenderError: 'falla de prueba' })
    }
    expect(await renderDocument(sys, doc.id, failing)).toBe('FAILED')
    expect(await prisma.issuedDocument.findUniqueOrThrow({ where: { id: doc.id } })).toMatchObject({
      renderStatus: 'FAILED',
      renderAttempts: MAX_RENDER_ATTEMPTS,
      lastRenderError: 'falla de prueba',
    })
  })

  it('decisión 15: un re-render con otro hash guarda el nuevo y lo audita', async () => {
    const { doc } = await seedPaidReceipt()
    await renderDocument(sys, doc.id)
    await withPgClient((c) =>
      c.query(
        `UPDATE issued_documents SET render_status = 'MISSING', content_hash = repeat('0', 64) WHERE id = $1`,
        [doc.id],
      ),
    )
    expect(await renderDocument(sys, doc.id)).toBe('READY')
    const audit = await prisma.auditLog.findMany({ where: { entity: 'IssuedDocument', entityId: doc.id } })
    expect(audit.map((a) => a.action)).toEqual(['document.issue', 'document.rerender_hash_changed'])
    expect(audit[1]?.actorLabel).toBe(RENDER_ACTOR)
  })

  it('§4.4: solo el sistema renderiza', async () => {
    const { doc } = await seedPaidReceipt()
    await expect(renderDocument(owner, doc.id)).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })
})
```

En `tests/db/maintenance-cleanup.test.ts`:

1. Cambia la aserción existente a `.toEqual({ idempotency: 1, heartbeats: 1, renderTemps: 0 })`.
2. Añade el caso:

```ts
  it('§8.3: borra los temporales de render de más de un día y deja los recientes', async () => {
    const dir = path.join(env.FILES_DIR, 'documents')
    await mkdir(dir, { recursive: true })
    const old = path.join(dir, 'viejo.pdf.tmp')
    const fresh = path.join(dir, 'reciente.pdf.tmp')
    await writeFile(old, 'x')
    await writeFile(fresh, 'x')
    const twoDaysAgo = new Date(Date.now() - 2 * 86_400_000)
    await utimes(old, twoDaysAgo, twoDaysAgo)
    const result = await runMaintenanceCleanup(new Date())
    expect(result.renderTemps).toBe(1)
    await expect(stat(old)).rejects.toThrow()
    await expect(stat(fresh)).resolves.toBeTruthy()
    await rm(fresh)
  })
```

con los imports `import { mkdir, rm, stat, utimes, writeFile } from 'node:fs/promises'`, `import path from 'node:path'` e `import { env } from '@/lib/config'`.

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `pnpm vitest run --project db tests/db/render-document.test.ts tests/db/maintenance-cleanup.test.ts`
Expected: FAIL — no existe `@/usecases/render-document`, y `renderTemps` no se devuelve.

Si el caso "la cola existe" falla solo porque pg-boss 12.37.1 nombra distinto los campos que devuelve `getQueue`, cambia los nombres a los que devuelve: los valores tienen que seguir siendo 3 reintentos y 180 s.

- [ ] **Step 3: Estado técnico en el servicio**

Añade a `documentsService` en `src/modules/documents/service.ts`:

```ts
  /** Cuenta un intento. `null` si ya está READY (otro intento ganó). */
  async claimRenderAttempt(
    db: Tx,
    id: string,
  ): Promise<{ attempts: number; previousHash: string | null } | null> {
    const rows = await db.$queryRaw<{ render_attempts: number; content_hash: string | null }[]>`
      UPDATE issued_documents SET render_attempts = render_attempts + 1
      WHERE id = ${id} AND render_status IN ('PENDING', 'FAILED', 'MISSING')
      RETURNING render_attempts, content_hash`
    const row = rows[0]
    return row ? { attempts: row.render_attempts, previousHash: row.content_hash } : null
  },

  async markReady(
    db: Tx,
    id: string,
    p: { pdfPath: string; contentHash: string; readyAt: Date },
  ): Promise<boolean> {
    const r = await db.issuedDocument.updateMany({
      where: { id, renderStatus: { in: ['PENDING', 'FAILED', 'MISSING'] } },
      data: { renderStatus: 'READY', ...p, lastRenderError: null },
    })
    return r.count === 1
  },

  async recordRenderError(db: Tx, id: string, message: string, final: boolean): Promise<void> {
    await db.issuedDocument.updateMany({
      where: { id, renderStatus: { in: ['PENDING', 'FAILED', 'MISSING'] } },
      data: { lastRenderError: message.slice(0, 500), ...(final ? { renderStatus: 'FAILED' as const } : {}) },
    })
  },

  /** §8.2 descarga: archivo faltante o alterado → MISSING y cuatro intentos nuevos. */
  async markMissing(db: Tx, id: string): Promise<boolean> {
    const r = await db.issuedDocument.updateMany({
      where: { id, renderStatus: 'READY' },
      data: { renderStatus: 'MISSING', renderAttempts: 0 },
    })
    return r.count === 1
  },

  /** "Reintentar" (§4.3): FAILED o MISSING → PENDING con cuatro intentos nuevos. */
  async resetForRetry(db: Tx, id: string): Promise<boolean> {
    const r = await db.issuedDocument.updateMany({
      where: { id, renderStatus: { in: ['FAILED', 'MISSING'] } },
      data: { renderStatus: 'PENDING', renderAttempts: 0, lastRenderError: null },
    })
    return r.count === 1
  },
```

- [ ] **Step 4: Caso de uso de render**

Crea `src/usecases/render-document.ts`:

```ts
import { mkdir, open, rename } from 'node:fs/promises'
import path from 'node:path'
import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { env } from '@/lib/config'
import { prisma, withTx } from '@/lib/db'
import { logger } from '@/lib/logger'
import { audit } from '@/modules/audit/service'
import { logoAssetPath } from '@/modules/documents/assets'
import { sha256 } from '@/modules/documents/domain/hash'
import { parseSnapshot } from '@/modules/documents/domain/snapshot'
import type { LayoutInput } from '@/modules/documents/layouts'
import { renderIssued } from '@/modules/documents/render'
import { documentsService } from '@/modules/documents/service'

export const RENDER_ACTOR = 'worker:documents.render'
/** §8.3: retryLimit 3 → cuatro intentos; al cuarto fallo, FAILED con "Reintentar". */
export const MAX_RENDER_ATTEMPTS = 4

export type RenderOutcome = 'READY' | 'ALREADY_READY' | 'FAILED' | 'SKIPPED'
type Renderer = (input: LayoutInput) => Promise<Buffer>

export function pdfRelativePath(documentId: string): string {
  return path.join('documents', `${documentId}.pdf`)
}

/** §8.2: `.tmp` → `fsync` → `rename` atómico. Un lector nunca ve un PDF a medias. */
async function writeAtomically(target: string, bytes: Uint8Array): Promise<void> {
  await mkdir(path.dirname(target), { recursive: true })
  const tmp = `${target}.tmp`
  const handle = await open(tmp, 'w')
  try {
    await handle.writeFile(bytes)
    await handle.sync()
  } finally {
    await handle.close()
  }
  await rename(tmp, target)
}

/**
 * §8.2 fase 2, fuera de toda transacción: render exclusivamente desde el snapshot, la plantilla
 * `(id, version)` y el layout congelado. Lanza en los intentos 1–3 para que pg-boss reintente.
 */
export async function renderDocument(
  ctx: Ctx,
  documentId: string,
  render: Renderer = renderIssued,
): Promise<RenderOutcome> {
  authorize(ctx, 'system.renderDocument')
  const doc = await prisma.issuedDocument.findUnique({
    where: { id: documentId },
    include: { template: { select: { body: true } } },
  })
  if (!doc) {
    logger.warn({ documentId }, 'documents.render: documento inexistente')
    return 'SKIPPED'
  }
  if (doc.renderStatus === 'READY') return 'ALREADY_READY'
  const claim = await documentsService.claimRenderAttempt(prisma, documentId)
  if (!claim) return 'ALREADY_READY'
  try {
    const snapshot = parseSnapshot(doc.dataSnapshot)
    const bytes = await render({
      kind: doc.kind,
      layoutVersion: doc.layoutVersion,
      snapshot,
      folio: doc.folio,
      templateBody: doc.template.body,
      issuedAt: doc.issuedAt,
      logoPath: logoAssetPath(env.FILES_DIR, snapshot.company.logo),
    })
    const relative = pdfRelativePath(documentId)
    await writeAtomically(path.join(env.FILES_DIR, relative), bytes)
    const contentHash = sha256(bytes)
    await withTx(async (tx) => {
      const ready = await documentsService.markReady(tx, documentId, {
        pdfPath: relative,
        contentHash,
        readyAt: new Date(),
      })
      // Decisión 15: con la misma versión de la app el hash coincide; si no, queda la huella.
      if (ready && claim.previousHash !== null && claim.previousHash !== contentHash) {
        await audit.record(tx, {
          actorId: actorId(ctx),
          actorLabel: actorLabel(ctx),
          action: 'document.rerender_hash_changed',
          entity: 'IssuedDocument',
          entityId: documentId,
          before: { contentHash: claim.previousHash },
          after: { contentHash },
        })
      }
    })
    return 'READY'
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    const final = claim.attempts >= MAX_RENDER_ATTEMPTS
    await documentsService.recordRenderError(prisma, documentId, message, final)
    if (final) {
      logger.error({ err, documentId, folio: doc.folio }, 'documents.render: el PDF no se pudo generar')
      return 'FAILED'
    }
    throw err
  }
}
```

- [ ] **Step 5: Handler, worker y limpieza**

Crea `src/jobs/handlers/documents-render.ts`:

```ts
import { systemCtx } from '@/lib/authz'
import { RENDER_ACTOR, renderDocument } from '@/usecases/render-document'

/** §8.3: un error en los intentos 1–3 sube a pg-boss, que reintenta con backoff. */
export async function runDocumentsRender(
  jobs: readonly { data: { documentId: string } }[],
): Promise<void> {
  const ctx = systemCtx(RENDER_ACTOR)
  for (const job of jobs) await renderDocument(ctx, job.data.documentId)
}
```

En `src/jobs/worker.ts`, importa `runDocumentsRender` y, antes de `await recordHeartbeat('worker.heartbeat', true, 'arranque')`, añade:

```ts
  await boss.work<{ documentId: string }>(QUEUES.documentsRender, async (jobs) => {
    await runDocumentsRender(jobs)
  })
```

En `src/jobs/handlers/maintenance-cleanup.ts`:

1. Imports: `import { readdir, rm, stat } from 'node:fs/promises'`, `import path from 'node:path'`, `import { env } from '@/lib/config'`.
2. Añade:

```ts
const TEMP_RETENTION_MS = 86_400_000

/** I-10: temporales de render (`.tmp`) de más de un día en `documents/` y `documents/assets/`. */
async function removeStaleTemps(now: Date): Promise<number> {
  let removed = 0
  for (const dir of [path.join(env.FILES_DIR, 'documents'), path.join(env.FILES_DIR, 'documents', 'assets')]) {
    let names: string[]
    try {
      names = await readdir(dir)
    } catch {
      continue
    }
    for (const name of names.filter((n) => n.endsWith('.tmp'))) {
      const file = path.join(dir, name)
      const info = await stat(file).catch(() => null)
      if (info && now.getTime() - info.mtimeMs > TEMP_RETENTION_MS) {
        await rm(file, { force: true })
        removed += 1
      }
    }
  }
  return removed
}
```

3. Cambia la firma y el final de `runMaintenanceCleanup`:

```ts
export async function runMaintenanceCleanup(
  now = new Date(),
): Promise<{ idempotency: number; heartbeats: number; renderTemps: number }> {
  // … sin cambios hasta los dos deleteMany …
  const renderTemps = await removeStaleTemps(now)
  await recordHeartbeat(
    'maintenance.cleanup',
    true,
    `${idempotency.count}/${heartbeats.count}/${renderTemps}`,
  )
  return { idempotency: idempotency.count, heartbeats: heartbeats.count, renderTemps }
}
```

y actualiza el comentario de la función: "Los temporales de render se suman en V4" → "y los temporales de render de más de un día".

- [ ] **Step 6: Ejecutar y comprobar**

Run: `pnpm vitest run --project db tests/db/render-document.test.ts tests/db/maintenance-cleanup.test.ts tests/db/worker-schedules.test.ts`
Expected: PASS.

- [ ] **Step 7: Typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/modules/documents/service.ts src/usecases/render-document.ts src/jobs tests/db/render-document.test.ts tests/db/maintenance-cleanup.test.ts
git commit -m "feat(documents): render en el worker con escritura atómica, reintentos y FAILED (CA-20)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Descarga autorizada y "Reintentar" (MISSING, archivo alterado, CA-1)

**Req/CA:** §8.2 Descarga, CA-20 (borrar → MISSING → re-render con el mismo hash; alterado → MISSING + alerta en log; Reintentar), CA-1 (fuera de alcance `Forbidden` por Route Handler y acción), §4.3 "Reintentar render de PDF fallido", decisión 5 (módulo apagado).

**Files:**
- Create: `src/usecases/document-access.ts`, `src/app/api/documents/[id]/route.ts`
- Test: `tests/db/document-access.test.ts`

**Interfaces:**
- Consumes: `documentsService.markMissing`, `resetForRetry` (Task 5); `enqueueRender` (Task 4); `sha256`; `DOCUMENT_TITLE`; `assertModule` y `parseEnabledModules` de `appearance`.
- Produces:
  - `openDocument(ctx, documentId): Promise<DocumentDownload>` con `DocumentDownload = { kind: 'file'; bytes: Buffer; filename: string } | { kind: 'generating' | 'regenerating' | 'failed' }`.
  - `retryRender(ctx, documentId): Promise<{ documentId: string; eventId: string; requeued: boolean }>`.
  - `GET /api/documents/{id}` → `200 application/pdf` | `401` | `403` | `404` | `409`.

- [ ] **Step 1: Escribir la prueba que falla**

Crea `tests/db/document-access.test.ts`:

```ts
import { rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { systemCtx } from '@/lib/authz'
import { env } from '@/lib/config'
import { prisma } from '@/lib/db'
import { sha256 } from '@/modules/documents/domain/hash'
import { openDocument, retryRender } from '@/usecases/document-access'
import { RENDER_ACTOR, renderDocument } from '@/usecases/render-document'
import { renderJobs, seedPaidReceipt } from '../helpers/documents-seed'
import { withPgClient } from '../helpers/db'
import { owner, resetScheduling, sellerOf } from '../helpers/scheduling-seed'

const sys = systemCtx(RENDER_ACTOR)

async function readyReceipt() {
  const seeded = await seedPaidReceipt()
  await renderDocument(sys, seeded.doc.id)
  const doc = await prisma.issuedDocument.findUniqueOrThrow({ where: { id: seeded.doc.id } })
  return { ...seeded, doc, file: path.join(env.FILES_DIR, doc.pdfPath!) }
}

describe('descarga y reintento de documentos (§8.2, CA-20, CA-1)', () => {
  beforeEach(resetScheduling)

  it('READY: entrega el PDF con su nombre', async () => {
    const { doc } = await readyReceipt()
    const result = await openDocument(owner, doc.id)
    expect(result.kind).toBe('file')
    if (result.kind !== 'file') return
    expect(result.filename).toBe(`Recibo ${doc.folio}.pdf`)
    expect(sha256(result.bytes)).toBe(doc.contentHash)
  })

  it('CA-20: archivo borrado → MISSING, se encola y el re-render da el mismo hash', async () => {
    const { doc, file } = await readyReceipt()
    await rm(file)
    expect(await openDocument(owner, doc.id)).toEqual({ kind: 'regenerating' })
    expect(await prisma.issuedDocument.findUniqueOrThrow({ where: { id: doc.id } })).toMatchObject({
      renderStatus: 'MISSING',
      renderAttempts: 0,
    })
    expect(await renderJobs(doc.id)).toBeGreaterThanOrEqual(1)
    expect(await renderDocument(sys, doc.id)).toBe('READY')
    const again = await prisma.issuedDocument.findUniqueOrThrow({ where: { id: doc.id } })
    expect(again.contentHash).toBe(doc.contentHash)
    const audit = await prisma.auditLog.findMany({ where: { entity: 'IssuedDocument', entityId: doc.id } })
    expect(audit.map((a) => a.action)).toEqual(['document.issue', 'document.missing'])
  })

  it('CA-20: archivo alterado → MISSING', async () => {
    const { doc, file } = await readyReceipt()
    await writeFile(file, 'no es el PDF original')
    expect(await openDocument(owner, doc.id)).toEqual({ kind: 'regenerating' })
    expect(
      (await prisma.issuedDocument.findUniqueOrThrow({ where: { id: doc.id } })).renderStatus,
    ).toBe('MISSING')
  })

  it('PENDING → generando; FAILED → fallido', async () => {
    const { doc } = await seedPaidReceipt()
    expect(await openDocument(owner, doc.id)).toEqual({ kind: 'generating' })
    await withPgClient((c) =>
      c.query(`UPDATE issued_documents SET render_status = 'FAILED', render_attempts = 4 WHERE id = $1`, [doc.id]),
    )
    expect(await openDocument(owner, doc.id)).toEqual({ kind: 'failed' })
  })

  it('Reintentar: FAILED → PENDING con cuatro intentos nuevos; READY no cambia', async () => {
    const { doc } = await seedPaidReceipt()
    await withPgClient((c) =>
      c.query(
        `UPDATE issued_documents SET render_status = 'FAILED', render_attempts = 4, last_render_error = 'x' WHERE id = $1`,
        [doc.id],
      ),
    )
    const { venueId } = await prisma.event.findUniqueOrThrow({ where: { id: doc.eventId } })
    expect(await retryRender(sellerOf(venueId), doc.id)).toMatchObject({
      documentId: doc.id,
      requeued: true,
    })
    expect(await prisma.issuedDocument.findUniqueOrThrow({ where: { id: doc.id } })).toMatchObject({
      renderStatus: 'PENDING',
      renderAttempts: 0,
      lastRenderError: null,
    })
    await renderDocument(sys, doc.id)
    expect(await retryRender(owner, doc.id)).toMatchObject({ requeued: false })
  })

  it('CA-1: fuera de alcance no se descarga ni se reintenta; inexistente → 404', async () => {
    const a = await seedPaidReceipt({ venueName: 'Salón A' })
    const b = await readyReceipt()
    const sellerA = sellerOf(a.venue.id)
    await expect(openDocument(sellerA, b.doc.id)).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(retryRender(sellerA, b.doc.id)).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(openDocument(owner, 'no-existe')).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })

  it('decisión 5: con el módulo apagado no se descarga ni se reintenta', async () => {
    const { doc } = await readyReceipt()
    await prisma.settings.update({
      where: { id: 1 },
      data: { enabledModules: { commissions: true, expenses: true, notifications: true, documents: false } },
    })
    await expect(openDocument(owner, doc.id)).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(retryRender(owner, doc.id)).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })
})
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `pnpm vitest run --project db tests/db/document-access.test.ts`
Expected: FAIL — no existe `@/usecases/document-access`.

- [ ] **Step 3: Implementar el caso de uso**

Crea `src/usecases/document-access.ts`:

```ts
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { env } from '@/lib/config'
import { prisma, withTx } from '@/lib/db'
import { NotFoundError } from '@/lib/errors'
import { logger } from '@/lib/logger'
import { parseEnabledModules } from '@/modules/appearance/schemas'
import { assertModule } from '@/modules/appearance/service'
import { audit } from '@/modules/audit/service'
import { sha256 } from '@/modules/documents/domain/hash'
import { DOCUMENT_TITLE } from '@/modules/documents/domain/labels'
import { documentsService } from '@/modules/documents/service'
import { lockEventInScope } from '@/modules/events/lock'
import { enqueueRender } from './issue-document'

export type DocumentDownload =
  | { kind: 'file'; bytes: Buffer; filename: string }
  | { kind: 'generating' | 'regenerating' | 'failed' }

/** Decisión 5 de V4: módulo apagado → la descarga y el reintento se rechazan; la emisión sigue. */
async function assertDocumentsOn(): Promise<void> {
  const row = await prisma.settings.findUniqueOrThrow({
    where: { id: 1 },
    select: { enabledModules: true },
  })
  assertModule(parseEnabledModules(row.enabledModules), 'documents')
}

async function markMissing(ctx: Ctx, documentId: string, reason: string): Promise<void> {
  await withTx(async (tx) => {
    if (!(await documentsService.markMissing(tx, documentId))) return
    await enqueueRender(tx, documentId)
    await audit.record(tx, {
      actorId: actorId(ctx),
      actorLabel: actorLabel(ctx),
      action: 'document.missing',
      entity: 'IssuedDocument',
      entityId: documentId,
      reason,
    })
  })
}

/**
 * §8.2 Descarga: solo READY, con el alcance del salón del evento (CA-1). Archivo faltante o con otro
 * hash → MISSING y render nuevo desde el snapshot (mismo contenido, mismo folio).
 */
export async function openDocument(ctx: Ctx, documentId: string): Promise<DocumentDownload> {
  authorize(ctx, 'venue.read')
  await assertDocumentsOn()
  const doc = await prisma.issuedDocument.findUnique({
    where: { id: documentId },
    select: {
      id: true,
      kind: true,
      folio: true,
      renderStatus: true,
      pdfPath: true,
      contentHash: true,
      event: { select: { venueId: true } },
    },
  })
  if (!doc) throw new NotFoundError('Documento')
  authorize(ctx, 'venue.read', doc.event.venueId)
  if (doc.renderStatus === 'PENDING') return { kind: 'generating' }
  if (doc.renderStatus === 'MISSING') return { kind: 'regenerating' }
  if (doc.renderStatus === 'FAILED' || !doc.pdfPath || !doc.contentHash) return { kind: 'failed' }
  let bytes: Buffer
  try {
    bytes = await readFile(path.join(env.FILES_DIR, doc.pdfPath))
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err
    await markMissing(ctx, doc.id, 'archivo faltante')
    return { kind: 'regenerating' }
  }
  if (sha256(bytes) !== doc.contentHash) {
    // §10 Observabilidad: alerta de archivo alterado (el webhook llega en V9).
    logger.error({ documentId: doc.id, folio: doc.folio }, 'documento alterado: el hash no coincide')
    await markMissing(ctx, doc.id, 'hash distinto')
    return { kind: 'regenerating' }
  }
  return { kind: 'file', bytes, filename: `${DOCUMENT_TITLE[doc.kind]} ${doc.folio}.pdf` }
}

/** §4.3 "Reintentar render de PDF fallido": P, A, V en alcance. Idempotente por estado. */
export async function retryRender(
  ctx: Ctx,
  documentId: string,
): Promise<{ documentId: string; eventId: string; requeued: boolean }> {
  authorize(ctx, 'document.issue')
  await assertDocumentsOn()
  const doc = await prisma.issuedDocument.findUnique({
    where: { id: documentId },
    select: { eventId: true, folio: true },
  })
  if (!doc) throw new NotFoundError('Documento')
  return withTx(async (tx) => {
    await lockEventInScope(tx, ctx, doc.eventId)
    const requeued = await documentsService.resetForRetry(tx, documentId)
    if (requeued) {
      await enqueueRender(tx, documentId)
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'document.retry',
        entity: 'IssuedDocument',
        entityId: documentId,
        after: { folio: doc.folio },
      })
    }
    return { documentId, eventId: doc.eventId, requeued }
  })
}
```

- [ ] **Step 4: Route Handler**

Crea `src/app/api/documents/[id]/route.ts`:

```ts
import { NextResponse } from 'next/server'
import { getCtx } from '@/lib/authz/server'
import { isAppError } from '@/lib/errors'
import { openDocument } from '@/usecases/document-access'

const NOT_READY = {
  generating: 'Se está generando',
  regenerating: 'Se está regenerando',
  failed: 'No se pudo generar',
} as const

/** §6.4: descarga con `authorize`. El `ctx` sale de la sesión; el id es lo único del cliente. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getCtx()
  if (!ctx) return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 })
  try {
    const result = await openDocument(ctx, (await params).id)
    if (result.kind !== 'file') {
      return NextResponse.json(
        { error: result.kind.toUpperCase(), message: NOT_READY[result.kind] },
        { status: 409 },
      )
    }
    return new Response(new Uint8Array(result.bytes), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${result.filename}"`,
        'Cache-Control': 'private, no-store',
      },
    })
  } catch (error) {
    if (isAppError(error)) {
      return NextResponse.json({ error: error.code, message: error.message }, { status: error.status })
    }
    throw error
  }
}
```

- [ ] **Step 5: Ejecutar y comprobar**

Run: `pnpm vitest run --project db tests/db/document-access.test.ts`
Expected: PASS 7/7.

- [ ] **Step 6: Typecheck, lint, build y commit**

Run: `pnpm typecheck && pnpm lint && pnpm build`
Expected: exit 0; la ruta `/api/documents/[id]` aparece en la salida del build.

```bash
git add src/usecases/document-access.ts src/app/api/documents tests/db/document-access.test.ts
git commit -m "feat(documents): descarga autorizada con MISSING y Reintentar (CA-20, CA-1)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Logo inmutable por contenido para los PDF

**Req/CA:** decisión 12 del alcance (copia por hash, `Company.logoSha256`, relleno al arrancar el worker, aviso de WebP), I-05 (el snapshot no cambia si cambia el logo).

**Files:**
- Modify: `src/modules/appearance/logo.ts`, `src/modules/appearance/service.ts`, `src/jobs/worker.ts`, `src/app/(app)/(v0)/configuracion/apariencia/appearance-form.tsx`
- Test: `tests/db/appearance-logo-asset.test.ts`

**Interfaces:**
- Consumes: `ASSETS_DIR` (Task 3), `sha256` (Task 0).
- Produces: `publishLogoAsset(root: string, bytes: Uint8Array, ext: LogoExt): Promise<string>` (devuelve el sha256); `appearanceService.save` escribe `logoSha256`; `appearanceService.reset` lo deja en `null`; `appearanceService.ensureLogoAsset(ctx): Promise<string | null>`.

- [ ] **Step 1: Escribir la prueba que falla**

Crea `tests/db/appearance-logo-asset.test.ts`:

```ts
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { systemCtx } from '@/lib/authz'
import { env } from '@/lib/config'
import { prisma } from '@/lib/db'
import { appearanceService } from '@/modules/appearance/service'
import { sha256 } from '@/modules/documents/domain/hash'
import { owner, resetScheduling } from '../helpers/scheduling-seed'

const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)
const png = (bytes: Uint8Array) => ({ type: 'image/png', size: bytes.length, bytes })
const assetOf = (sha: string) => path.join(env.FILES_DIR, 'documents', 'assets', `${sha}.png`)

describe('logo por contenido para los PDF (decisión 12)', () => {
  beforeEach(resetScheduling)

  it('guardar un logo deja su copia por hash y el hash en Company; la copia vieja se queda', async () => {
    await appearanceService.save(owner, {}, {}, png(PNG_1PX))
    const first = sha256(PNG_1PX)
    expect((await prisma.company.findUniqueOrThrow({ where: { id: 1 } })).logoSha256).toBe(first)
    expect(await readFile(assetOf(first))).toEqual(PNG_1PX)

    const other = Buffer.concat([PNG_1PX, Buffer.from([0])])
    await appearanceService.save(owner, {}, {}, png(other))
    expect((await prisma.company.findUniqueOrThrow({ where: { id: 1 } })).logoSha256).toBe(sha256(other))
    expect(await readFile(assetOf(first))).toEqual(PNG_1PX)
  })

  it('restablecer quita el hash', async () => {
    await appearanceService.save(owner, {}, {}, png(PNG_1PX))
    await appearanceService.reset(owner)
    expect((await prisma.company.findUniqueOrThrow({ where: { id: 1 } })).logoSha256).toBeNull()
  })

  it('el worker rellena el hash de un logo anterior a V4; solo el sistema puede', async () => {
    await mkdir(path.join(env.FILES_DIR, 'brand'), { recursive: true })
    await writeFile(path.join(env.FILES_DIR, 'brand', 'logo.png'), PNG_1PX)
    await prisma.company.update({ where: { id: 1 }, data: { logoPath: 'brand/logo.png', logoSha256: null } })
    await expect(appearanceService.ensureLogoAsset(owner)).rejects.toMatchObject({ code: 'FORBIDDEN' })
    expect(await appearanceService.ensureLogoAsset(systemCtx('worker:startup'))).toBe(sha256(PNG_1PX))
    expect((await prisma.company.findUniqueOrThrow({ where: { id: 1 } })).logoSha256).toBe(sha256(PNG_1PX))
    expect(await readFile(assetOf(sha256(PNG_1PX)))).toEqual(PNG_1PX)
  })
})
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `pnpm vitest run --project db tests/db/appearance-logo-asset.test.ts`
Expected: FAIL — `logoSha256` queda nulo y `ensureLogoAsset` no existe.

- [ ] **Step 3: Copia por contenido**

En `src/modules/appearance/logo.ts`, añade los imports `import { createHash } from 'node:crypto'` (junto al de `randomUUID`) e `import { ASSETS_DIR } from '@/modules/documents/assets'`, y la función:

```ts
/**
 * Decisión 12 de V4: copia del logo por contenido para los PDF. No se borra nunca; un documento
 * emitido sigue apuntando a su hash aunque el logo vigente cambie. Devuelve el sha256.
 */
export async function publishLogoAsset(root: string, bytes: Uint8Array, ext: LogoExt): Promise<string> {
  const sha = createHash('sha256').update(bytes).digest('hex')
  const dir = path.join(root, ASSETS_DIR)
  await mkdir(dir, { recursive: true })
  const target = path.join(dir, `${sha}.${ext}`)
  const tmp = `${target}.${randomUUID()}.tmp`
  await writeFile(tmp, bytes)
  await rename(tmp, target)
  return sha
}
```

(`appearance` importa una constante de `documents/assets.ts`, que solo usa `node:path`: no arrastra react-pdf.)

- [ ] **Step 4: Servicio de apariencia**

En `src/modules/appearance/service.ts`:

1. Imports: añade `publishLogoAsset` al import de `./logo`; añade `import { readFile } from 'node:fs/promises'`, `import path from 'node:path'` e `import { logger } from '@/lib/logger'`.
2. En `type AppearanceInput`, añade `logoSha256?: string | null | undefined`.
3. En `writeAppearance`, el `data` pasa a:

```ts
    data: definedFields({
      name: input.name,
      primaryColor: input.primaryColor,
      menuScheme: input.menuScheme,
      logoPath: input.logoPath,
      // Un logo nuevo sin hash (vía `update`) deja el hash vacío; el worker lo rellena al arrancar.
      logoSha256:
        input.logoSha256 !== undefined
          ? input.logoSha256
          : input.logoPath !== undefined
            ? null
            : undefined,
    }),
```

4. En `save`, declara `let logoSha256: string | null = null` junto a `staged`; después de `if (staged) await publishStagedLogo(env.FILES_DIR, staged)`, añade `if (logo && ext) logoSha256 = await publishLogoAsset(env.FILES_DIR, logo.bytes, ext)`; y el argumento de `writeAppearance` pasa a:

```ts
          ext ? { ...appearance, logoPath: `brand/logo.${ext}`, logoSha256 } : appearance,
```

5. En `reset`, el `data` de `company.update` añade `logoSha256: null`.
6. Añade a `appearanceService`:

```ts
  /**
   * Decisión 12 de V4: un logo guardado antes de V4 no tiene hash. El worker lo calcula al arrancar.
   * Sin auditoría: no cambia la marca, solo completa un dato técnico derivado del archivo.
   */
  async ensureLogoAsset(ctx: Ctx): Promise<string | null> {
    authorize(ctx, 'system.renderDocument')
    const company = await prisma.company.findUniqueOrThrow({
      where: { id: 1 },
      select: { logoPath: true, logoSha256: true },
    })
    if (!company.logoPath || company.logoSha256) return company.logoSha256
    const ext = company.logoPath.slice(company.logoPath.lastIndexOf('.') + 1)
    if (ext !== 'png' && ext !== 'jpg' && ext !== 'webp') return null
    let bytes: Buffer
    try {
      bytes = await readFile(path.join(env.FILES_DIR, company.logoPath))
    } catch (err) {
      logger.warn({ err, logoPath: company.logoPath }, 'logo sin archivo: los PDF saldrán sin logo')
      return null
    }
    const sha = await publishLogoAsset(env.FILES_DIR, bytes, ext)
    await prisma.company.updateMany({
      where: { id: 1, logoPath: company.logoPath, logoSha256: null },
      data: { logoSha256: sha },
    })
    return sha
  },
```

- [ ] **Step 5: Worker y aviso en Apariencia**

En `src/jobs/worker.ts`, importa `systemCtx` de `@/lib/authz` y `appearanceService` de `@/modules/appearance/service`; antes de `await recordHeartbeat('worker.heartbeat', true, 'arranque')`, añade:

```ts
  await appearanceService
    .ensureLogoAsset(systemCtx('worker:startup'))
    .catch((err: unknown) => logger.error({ err }, 'no se pudo preparar el logo de los documentos'))
```

En `src/app/(app)/(v0)/configuracion/apariencia/appearance-form.tsx`, dentro del `<div className="grid gap-2">` del logo, después del `<input id="logo" … />`, añade:

```tsx
          <p className="text-sm text-muted-foreground">
            Usa PNG o JPEG para que el logo salga en los recibos y contratos. Un logo WebP solo se
            ve en la app.
          </p>
```

- [ ] **Step 6: Ejecutar y comprobar**

Run: `pnpm vitest run --project db tests/db/appearance-logo-asset.test.ts tests/db/appearance.test.ts tests/db/appearance-logo-failure.test.ts tests/db/appearance-schema.test.ts && pnpm vitest run --project unit tests/unit/appearance-logo.test.ts`
Expected: PASS.

- [ ] **Step 7: Typecheck, lint, build y commit**

Run: `pnpm typecheck && pnpm lint && pnpm build`

```bash
git add src/modules/appearance src/jobs/worker.ts "src/app/(app)/(v0)/configuracion/apariencia/appearance-form.tsx" tests/db/appearance-logo-asset.test.ts
git commit -m "feat(appearance): copia del logo por contenido para los PDF y aviso de WebP

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: El recibo en la pestaña Pagos (Descargar, Compartir, Reintentar)

**Req/CA:** §7.2 Registrar abono ("Generando…" hasta READY; "Recibo de pago anulado el <fecha>"), decisión 6 (compartir nativo con respaldo), decisión 5 (módulo apagado oculta), decisión 14 ("Sin recibo"), §4.3 Reintentar, CA-1 (lectura con alcance), D-25.

**Files:**
- Create: `src/modules/documents/queries.ts`, `src/app/(app)/eventos/[id]/receipt-chip.tsx`, `src/app/(app)/eventos/[id]/share-document.ts`, `src/app/(app)/eventos/[id]/use-refresh-while.ts`
- Modify: `src/app/(app)/eventos/[id]/{page.tsx,event-detail-view.tsx,payments-tab.tsx,actions.ts}`
- Test: `tests/db/documents-queries.test.ts`

**Interfaces:**
- Consumes: `retryRender` (Task 6), `receiptStatusText`, `shareText`, `waLink` (Task 2), `appearanceQueries.getModules`.
- Produces:
  - `documentsQueries.receiptsForEvent(ctx, eventId): Promise<Map<string, ReceiptRow>>` con `ReceiptRow = { id: string; folio: string; renderStatus: RenderStatusName }`; `documentsQueries.pendingRenderIds(): Promise<string[]>` (interna, CLI).
  - `ReceiptView = { id: string; folio: string; status: RenderStatusName }`; `PaymentView.receipt: ReceiptView | null`; `DocumentsView = { enabled: boolean; companyName: string; customerPhone: string | null }`.
  - `retryRenderAction(eventId: string, documentId: string): Promise<Result<{ requeued: boolean }>>`.

- [ ] **Step 1: Escribir la prueba que falla (consultas)**

Crea `tests/db/documents-queries.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { documentsQueries } from '@/modules/documents/queries'
import { seedPaidReceipt } from '../helpers/documents-seed'
import { owner, resetScheduling, sellerOf } from '../helpers/scheduling-seed'

describe('recibos del evento (§7.2, CA-1)', () => {
  beforeEach(resetScheduling)

  it('devuelve el recibo por pago', async () => {
    const { event, paymentId, doc } = await seedPaidReceipt()
    const receipts = await documentsQueries.receiptsForEvent(owner, event.id)
    expect(receipts.get(paymentId)).toEqual({ id: doc.id, folio: doc.folio, renderStatus: 'PENDING' })
    expect(await documentsQueries.pendingRenderIds()).toEqual([doc.id])
  })

  it('fuera de alcance no revela nada', async () => {
    const a = await seedPaidReceipt({ venueName: 'Salón A' })
    const b = await seedPaidReceipt({ venueName: 'Salón B' })
    await expect(
      documentsQueries.receiptsForEvent(sellerOf(a.venue.id), b.event.id),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })
})
```

Run: `pnpm vitest run --project db tests/db/documents-queries.test.ts`
Expected: FAIL — no existe `@/modules/documents/queries`.

- [ ] **Step 2: Consultas**

Crea `src/modules/documents/queries.ts`:

```ts
import { authorize, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { NotFoundError } from '@/lib/errors'
import type { RenderStatusName } from './domain/labels'

export type ReceiptRow = { id: string; folio: string; renderStatus: RenderStatusName }

export const documentsQueries = {
  /** Recibo por pago para la pestaña Pagos, con el alcance del salón del evento (CA-1). */
  async receiptsForEvent(ctx: Ctx, eventId: string): Promise<Map<string, ReceiptRow>> {
    authorize(ctx, 'venue.read')
    const event = await prisma.event.findUnique({ where: { id: eventId }, select: { venueId: true } })
    if (!event) throw new NotFoundError('Evento')
    authorize(ctx, 'venue.read', event.venueId)
    const rows = await prisma.issuedDocument.findMany({
      where: { eventId, kind: 'RECEIPT' },
      orderBy: [{ issuedAt: 'asc' }, { id: 'asc' }],
      select: { id: true, folio: true, renderStatus: true, paymentId: true },
    })
    const out = new Map<string, ReceiptRow>()
    // Orden de emisión: si V6 emite una versión nueva del recibo, la última gana.
    for (const r of rows) {
      if (r.paymentId) out.set(r.paymentId, { id: r.id, folio: r.folio, renderStatus: r.renderStatus })
    }
    return out
  },

  /** Interna (CLI `render-pending`): documentos que esperan render. */
  async pendingRenderIds(): Promise<string[]> {
    const rows = await prisma.issuedDocument.findMany({
      where: { renderStatus: { in: ['PENDING', 'MISSING'] } },
      orderBy: [{ issuedAt: 'asc' }, { id: 'asc' }],
      select: { id: true },
    })
    return rows.map((r) => r.id)
  },
}
```

Run: `pnpm vitest run --project db tests/db/documents-queries.test.ts`
Expected: PASS 2/2.

- [ ] **Step 3: Acción de servidor**

En `src/app/(app)/eventos/[id]/actions.ts`, importa `retryRender` de `@/usecases/document-access` y añade al final:

```ts
export async function retryRenderAction(
  eventId: string,
  documentId: string,
): Promise<Result<{ requeued: boolean }>> {
  try {
    const ctx = await requireCtx()
    const result = await retryRender(ctx, documentId)
    revalidateEvent(result.eventId)
    return ok({ requeued: result.requeued })
  } catch (e) {
    return formError(e)
  }
}
```

(`eventId` queda en la firma para que el componente no tenga que adivinar; la revalidación usa el evento que devuelve el caso de uso.)

- [ ] **Step 4: Utilidades del cliente**

Crea `src/app/(app)/eventos/[id]/use-refresh-while.ts`:

```ts
'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

export const REFRESH_EVERY_MS = 3_000
export const REFRESH_LIMIT = 20

/** §7.2 "Generando…": vuelve a pedir la página cada 3 s mientras haga falta, un minuto como máximo. */
export function useRefreshWhile(active: boolean): { timedOut: boolean; refresh: () => void } {
  const router = useRouter()
  const [ticks, setTicks] = useState(0)
  useEffect(() => {
    if (!active || ticks >= REFRESH_LIMIT) return
    const timer = setTimeout(() => {
      setTicks((n) => n + 1)
      router.refresh()
    }, REFRESH_EVERY_MS)
    return () => clearTimeout(timer)
  }, [active, ticks, router])
  return {
    timedOut: active && ticks >= REFRESH_LIMIT,
    refresh: () => {
      setTicks(0)
      router.refresh()
    },
  }
}
```

Crea `src/app/(app)/eventos/[id]/share-document.ts`:

```ts
'use client'

import { waLink } from '@/modules/documents/domain/share'

/**
 * Decisión 6 de V4: hoja nativa del teléfono con el PDF adjunto. Sin soporte de archivos: descarga
 * el PDF y abre wa.me con el mensaje (si hay teléfono). Cancelar la hoja no es un error.
 */
export async function shareDocument(p: {
  url: string
  filename: string
  text: string
  phone: string | null
}): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const res = await fetch(p.url, { credentials: 'same-origin' })
  if (!res.ok) throw new Error('No se pudo obtener el PDF')
  const blob = await res.blob()
  const file = new File([blob], p.filename, { type: 'application/pdf' })
  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text: p.text, title: p.filename })
      return 'shared'
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
      throw error
    }
  }
  const href = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = href
  link.download = p.filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(href), 10_000)
  if (p.phone) window.open(waLink(p.phone, p.text), '_blank', 'noopener')
  return 'downloaded'
}
```

- [ ] **Step 5: Componente del recibo**

Crea `src/app/(app)/eventos/[id]/receipt-chip.tsx`:

```tsx
'use client'

import { useState } from 'react'
import { formatShortDate } from '@/lib/calendar-format'
import type { LocalDate } from '@/lib/time'
import { receiptStatusText, type RenderStatusName } from '@/modules/documents/domain/labels'
import { retryRenderAction } from './actions'
import { shareDocument } from './share-document'

export type ReceiptView = { id: string; folio: string; status: RenderStatusName }
export type DocumentsView = { enabled: boolean; companyName: string; customerPhone: string | null }

const actionButton = 'inline-flex min-h-11 items-center border border-border px-3.5'

/** §7.2: el recibo de un abono. Éxito solo con la respuesta del servidor. */
export function ReceiptChip({
  eventId,
  receipt,
  reversedOn,
  shareText,
  phone,
}: {
  eventId: string
  receipt: ReceiptView
  reversedOn: string | null
  shareText: string
  phone: string | null
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const url = `/api/documents/${receipt.id}`
  const filename = `Recibo ${receipt.folio}.pdf`
  const status = receiptStatusText(receipt.status)
  const heading = reversedOn
    ? `Recibo de pago anulado el ${formatShortDate(reversedOn as LocalDate)} · ${receipt.folio}`
    : `Recibo ${receipt.folio}`

  async function share() {
    setError(null)
    setBusy(true)
    try {
      await shareDocument({ url, filename, text: shareText, phone })
    } catch {
      setError('No se pudo compartir. Usa Descargar.')
    } finally {
      setBusy(false)
    }
  }

  async function retry() {
    setError(null)
    setBusy(true)
    try {
      const result = await retryRenderAction(eventId, receipt.id)
      if (!result.ok) setError(result.error.message)
    } catch {
      setError('No se pudo reintentar. Revisa tu conexión.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-2 grid gap-1 border-l-2 border-border pl-3">
      <p className="text-sm font-semibold" style={{ overflowWrap: 'anywhere' }}>
        {heading}
      </p>
      {status ? <p className="text-sm text-muted-foreground">{status}</p> : null}
      <div className="flex flex-wrap gap-2">
        {receipt.status === 'READY' ? (
          <>
            <a href={url} target="_blank" rel="noopener" className={actionButton}>
              Descargar
            </a>
            <button type="button" className={actionButton} onClick={share} disabled={busy}>
              {busy ? 'Preparando…' : 'Compartir'}
            </button>
          </>
        ) : null}
        {receipt.status === 'FAILED' ? (
          <button type="button" className={actionButton} onClick={retry} disabled={busy}>
            {busy ? 'Reintentando…' : 'Reintentar'}
          </button>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
```

- [ ] **Step 6: Pestaña Pagos, Detalle y página**

En `src/app/(app)/eventos/[id]/payments-tab.tsx`:

1. Imports: `import { shareText } from '@/modules/documents/domain/share'`, `import { ReceiptChip, type DocumentsView, type ReceiptView } from './receipt-chip'`, `import { useRefreshWhile } from './use-refresh-while'`. Reexporta los tipos: `export type { DocumentsView, ReceiptView }`.
2. En `PaymentView`, añade `receipt: ReceiptView | null`.
3. `PaymentItem` recibe `documents: DocumentsView`. Después del bloque `{payment.reversal ? … : null}` y antes de las devoluciones, añade:

```tsx
      {documents.enabled ? (
        payment.receipt ? (
          <ReceiptChip
            eventId={eventId}
            receipt={payment.receipt}
            reversedOn={payment.reversal?.on ?? null}
            shareText={shareText(
              'RECEIPT',
              payment.receipt.folio,
              documents.companyName,
              formatMoney(BigInt(payment.amount)),
            )}
            phone={documents.customerPhone}
          />
        ) : (
          <p className="mt-1 text-sm text-muted-foreground">Sin recibo</p>
        )
      ) : null}
```

4. `PaymentsTab` recibe `documents: DocumentsView`, lo pasa a cada `PaymentItem`, y al inicio del cuerpo:

```tsx
  const waiting =
    documents.enabled &&
    payments.some((p) => p.receipt?.status === 'PENDING' || p.receipt?.status === 'MISSING')
  const { timedOut, refresh } = useRefreshWhile(waiting)
```

y, justo después de la lista de abonos:

```tsx
      {timedOut ? (
        <p className="mt-2 text-sm">
          El recibo tarda más de lo normal.{' '}
          <button type="button" className="min-h-11 px-2 underline" onClick={refresh}>
            Actualizar
          </button>
        </p>
      ) : null}
```

5. Cambia el comentario de `PaymentsTab`: "Sin recibos hasta V4." → "Cada abono muestra su recibo (V4a)."

En `src/app/(app)/eventos/[id]/event-detail-view.tsx`: importa `type DocumentsView` desde `./payments-tab`, añade `documents: DocumentsView` a las props de `EventDetailView` y pásalo a `<PaymentsTab … documents={documents} />`.

En `src/app/(app)/eventos/[id]/page.tsx`:

1. Imports: `import { appearanceQueries } from '@/modules/appearance/queries'` y `import { documentsQueries, type ReceiptRow } from '@/modules/documents/queries'`.
2. Añade `appearanceQueries.getModules(ctx)` como sexto elemento del segundo `Promise.all` (desestructurado como `modules`) y, después de ese `Promise.all`:

```ts
  const receipts = modules.documents
    ? await documentsQueries.receiptsForEvent(ctx, event.id)
    : new Map<string, ReceiptRow>()
```

3. En el `map` de `payments`, añade:

```ts
          receipt: (() => {
            const r = receipts.get(p.id)
            return r ? { id: r.id, folio: r.folio, status: r.renderStatus } : null
          })(),
```

4. Pasa a `EventDetailView`:

```tsx
        documents={{
          enabled: modules.documents,
          companyName: company.name,
          customerPhone: event.customer.phone,
        }}
```

- [ ] **Step 7: Typecheck, lint, build y unitarias**

Run: `pnpm typecheck && pnpm lint && pnpm build && pnpm test`
Expected: exit 0; unitarias en verde (incluida `no-brand-hex`). Comprueba que `src/app` no importa react-pdf: `! grep -rn "@react-pdf/renderer\|modules/documents/render\|modules/documents/layouts" src/app`.

- [ ] **Step 8: Commit**

```bash
git add src/modules/documents/queries.ts "src/app/(app)/eventos/[id]" tests/db/documents-queries.test.ts
git commit -m "feat(eventos): el recibo de cada abono en la pestaña Pagos con Descargar, Compartir y Reintentar

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: `cli render-pending` y recorrido e2e del recibo

**Req/CA:** §8.2 (render recuperable sin worker), §4.4 (actor `cli:*`), CA-20 (READY descargado), CA-1 (404 de un id inexistente por la ruta), tramo de CA-11 (abono → recibo descargable).

**Precisión:** el alcance dice que el `webServer` de Playwright levanta el worker. En su lugar, el e2e corre `cli render-pending`: es determinista, no deja procesos huérfanos y el mismo comando sirve al operador si el worker estuvo caído. Anotarlo en el cierre.

**Files:**
- Create: `src/cli/commands/render-pending.ts`, `tests/e2e/v4a-recibos.spec.ts`
- Modify: `src/cli/index.ts`, `tests/db/render-document.test.ts`

**Interfaces:**
- Consumes: `renderDocument` (Task 5), `documentsQueries.pendingRenderIds` (Task 8).
- Produces: `renderPending({ operator }): Promise<{ ready: number; failed: number }>`; comando `pnpm cli render-pending`.

- [ ] **Step 1: Escribir la prueba que falla**

En `tests/db/render-document.test.ts`, importa `renderPending` de `@/cli/commands/render-pending` y añade:

```ts
  it('cli render-pending deja listos los pendientes con actor cli', async () => {
    const a = await seedPaidReceipt({ venueName: 'Salón A' })
    const b = await seedPaidReceipt({ venueName: 'Salón B' })
    expect(await renderPending({ operator: 'prueba' })).toEqual({ ready: 2, failed: 0 })
    for (const id of [a.doc.id, b.doc.id]) {
      expect((await prisma.issuedDocument.findUniqueOrThrow({ where: { id } })).renderStatus).toBe('READY')
    }
    expect(await renderPending({ operator: 'prueba' })).toEqual({ ready: 0, failed: 0 })
  })
```

Run: `pnpm vitest run --project db tests/db/render-document.test.ts`
Expected: FAIL — no existe el comando.

- [ ] **Step 2: Implementar el comando**

Crea `src/cli/commands/render-pending.ts`:

```ts
import { systemCtx } from '@/lib/authz'
import { logger } from '@/lib/logger'
import { documentsQueries } from '@/modules/documents/queries'
import { renderDocument } from '@/usecases/render-document'

/** Operación: genera los PDF que esperan (PENDING o MISSING), por ejemplo tras un worker caído. */
export async function renderPending(p: { operator: string }): Promise<{ ready: number; failed: number }> {
  const ctx = systemCtx('cli:render-pending', p.operator)
  let ready = 0
  let failed = 0
  for (const id of await documentsQueries.pendingRenderIds()) {
    try {
      const outcome = await renderDocument(ctx, id)
      if (outcome === 'READY') ready += 1
      if (outcome === 'FAILED') failed += 1
    } catch (err) {
      failed += 1
      logger.error({ err, documentId: id }, 'render-pending: intento fallido')
    }
  }
  return { ready, failed }
}
```

En `src/cli/index.ts`:

1. Importa `renderPending`.
2. Antes de `default:`, añade:

```ts
    case 'render-pending': {
      const r = await renderPending({ operator: values.operator })
      console.log(`Documentos listos: ${r.ready} · fallidos: ${r.failed}`)
      if (r.failed > 0) process.exit(2)
      break
    }
```

3. En el mensaje de uso, cambia `<create-owner|reset-access|verify-restore>` por `<create-owner|reset-access|verify-restore|render-pending>`.

Run: `pnpm vitest run --project db tests/db/render-document.test.ts`
Expected: PASS.

- [ ] **Step 3: E2E del recibo**

Crea `tests/e2e/v4a-recibos.spec.ts`:

```ts
import { execSync } from 'node:child_process'
import { expect } from '@playwright/test'
import { withPgClient } from '../helpers/db'
import { addFreeLine, createDraftAndOpen, login, test } from './helpers'

/** El worker no corre en e2e: el mismo render lo hace la CLI, contra la base y FILES_DIR de la app. */
function renderPending(): void {
  execSync('node --import tsx src/cli/index.ts render-pending', {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL ?? '', OPERATOR: 'e2e' },
  })
}

test('V4a: el abono emite su recibo → Generando… → Descargar el PDF', async ({ page }) => {
  await login(page)
  await createDraftAndOpen(page, { name: 'Cliente Recibo', phone: '6645550401', date: '2026-12-26' })
  await addFreeLine(page, 'Renta del salón', '15000.00')
  await page.getByRole('tab', { name: 'Datos' }).click()
  await page.getByRole('button', { name: 'Apartar', exact: true }).click()
  await expect(page.getByRole('main').getByText('Apartado', { exact: true })).toBeVisible()

  await page.getByRole('tab', { name: 'Pagos' }).click()
  await page.getByLabel('Importe').fill('1000.00')
  await page.getByRole('button', { name: 'Registrar abono' }).click()
  await expect(page.getByText(/^Recibo R-\d{6}$/)).toBeVisible()
  await expect(page.getByText('Generando…')).toBeVisible()

  renderPending()
  const download = page.getByRole('link', { name: 'Descargar' })
  await expect(download).toBeVisible({ timeout: 15_000 })
  await expect(page.getByRole('button', { name: 'Compartir' })).toBeVisible()

  const href = await download.getAttribute('href')
  expect(href).toMatch(/^\/api\/documents\//)
  const res = await page.request.get(String(href))
  expect(res.status()).toBe(200)
  expect(res.headers()['content-type']).toBe('application/pdf')
  expect((await res.body()).subarray(0, 4).toString()).toBe('%PDF')
  expect((await page.request.get('/api/documents/no-existe')).status()).toBe(404)

  const rows = await withPgClient(async (c) => {
    const r = await c.query<{ status: string; hashed: boolean }>(
      `SELECT d.render_status::text AS status, d.content_hash IS NOT NULL AS hashed
         FROM issued_documents d JOIN events e ON e.id = d.event_id
         JOIN customers cu ON cu.id = e.customer_id
        WHERE cu.phone = '6645550401'`,
    )
    return r.rows
  })
  expect(rows).toEqual([{ status: 'READY', hashed: true }])
})
```

- [ ] **Step 4: Ejecutar el e2e completo**

Run: `pnpm test:e2e`
Expected: todas en verde, incluidas las de V3a y V3b (sus abonos ahora muestran "Recibo R-…" y "Generando…", pero ninguna aserción existente depende de que no estén). Si alguna falla por un texto duplicado (por ejemplo, `getByText` que ahora encuentra dos elementos), **no** cambies esa prueba: avisa al coordinador con la salida.

- [ ] **Step 5: Typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/cli tests/db/render-document.test.ts tests/e2e/v4a-recibos.spec.ts
git commit -m "feat(cli): render-pending y e2e del recibo descargable (CA-20, tramo CA-11)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10: Puerta de V4a y revisión renderizada con los tres roles (CA-25)

**Req/CA:** puerta del alcance ("Puerta de cada plan"), CA-25 (DoD de pantalla: móvil y escritorio; carga, error, vacío, contenido extenso), CA-1, CA-20.

**Files:** ninguno de código. El ejecutor **no** edita `docs/status.md`: entrega el informe al coordinador.

- [ ] **Step 1: Verificación automática completa**

Run, en este orden y sin correr e2e y db a la vez:

```bash
pnpm check:versions
pnpm typecheck
pnpm lint
pnpm test
pnpm test:db
pnpm build
pnpm test:e2e
pnpm prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma
```

Expected: todo exit 0 (warning previo de `prettier.config.mjs`); `migrate diff` → `No difference detected.` Anota los conteos exactos (`N/N`) de cada suite.

- [ ] **Step 2: Comprobaciones de alcance**

Run:

```bash
ls prisma/migrations | grep -c v4a_documents
! grep -rn "@react-pdf/renderer\|modules/documents/render\|modules/documents/layouts" src/app
git diff --stat 2562b8a..HEAD -- AGENTS.md docs/status.md docs/decisions.md docs/agent docs/superpowers/specs docs/superpowers/plans
```

Expected: `1`; ninguna coincidencia; el `diff --stat` vacío.

- [ ] **Step 3: Datos para el recorrido**

Con `pnpm dev` y `pnpm worker` en marcha contra la base de desarrollo, y con un propietario, una administradora y una vendedora asignadas al mismo salón (crea los usuarios desde Configuración → Equipo y entra con `pnpm cli reset-access --email <correo>`), prepara un evento apartado con nombre largo de cliente ("María Fernanda de la Garza Villarreal y Familia") y estos abonos:

1. Un abono con recibo `READY` (deja correr el worker).
2. Un abono con recibo en `PENDING`: detén el worker antes de registrarlo.
3. Un recibo `FAILED`: `UPDATE issued_documents SET render_status = 'FAILED', render_attempts = 4, last_render_error = 'prueba' WHERE id = '<id>'`.
4. Un recibo `MISSING`: borra su archivo en `files/documents/<id>.pdf` y abre su enlace Descargar.
5. Un abono anulado con su recibo.
6. Otro evento con 12 abonos (contenido extenso).
7. Un logo PNG guardado en Apariencia, y luego uno WebP.

- [ ] **Step 4: Recorrido renderizado**

En Chromium, a 390×844 y a 1280×900, con cada uno de los tres roles:

- Pestaña Pagos: "Generando…" pasa sola a Descargar cuando arranca el worker (consulta cada 3 s); al minuto sin worker aparece "El recibo tarda más de lo normal" con Actualizar.
- Descargar abre el PDF. Revisa el PDF: media carta, logo PNG, folio, importe con letra, saldo después del abono y "Revisión del abono: Pendiente".
- Compartir: en escritorio descarga el PDF y abre wa.me con el teléfono del cliente y el texto. Si tienes un teléfono a mano, ábrelo con la URL de desarrollo y comprueba la hoja nativa.
- FAILED → Reintentar → "Generando…". MISSING → "Se está regenerando".
- Abono anulado: "Recibo de pago anulado el … · R-…".
- Con el módulo Documentos apagado en Apariencia: no aparece ningún recibo y `GET /api/documents/<id>` responde 403. Al encenderlo, los recibos siguen ahí.
- Nada se desborda a 390 px con el nombre largo y los 12 abonos; botones de al menos 44 px.
- Apariencia muestra el aviso de PNG/JPEG. Con el logo WebP, un recibo nuevo sale sin logo y con el nombre.

- [ ] **Step 5: Informe al coordinador**

Entrega: commits de la rama (`git log --oneline 2562b8a..HEAD`), migración nueva, resultados exactos del Step 1, salida del Step 2, observaciones del Step 4 por rol y tamaño (con capturas si las hay), y desviaciones: la unicidad con `original_of`/`active_kind` en vez de índices parciales, y `cli render-pending` en el e2e en vez del worker en `webServer`. No marques V4a como terminada: la cierra el coordinador.
