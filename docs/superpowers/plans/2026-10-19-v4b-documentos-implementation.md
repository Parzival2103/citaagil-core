# V4b Documentos: contrato, estado de cuenta y pestaña Documentos — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** El contrato se emite solo al confirmar (O-02), se puede emitir a mano si falta y sustituir por una versión nueva con motivo (CA-6); el estado de cuenta se genera bajo pedido; la pestaña Documentos del Detalle reúne contrato, estados de cuenta y recibos; el propietario apaga o enciende el contrato automático en Configuración.

**Architecture:** Se apoya por completo en V4a: misma tabla `issued_documents`, mismo folio, mismo render en el worker, misma descarga y mismo "Reintentar". V4b agrega al snapshot los tipos `CONTRACT` y `STATEMENT`, dos layouts congelados (`contract.v1.tsx`, `statement.v1.tsx`), los casos de uso `issueContract`, `reissueContract` e `issueStatement`, la emisión automática dentro de `postPaymentInTx` y `confirmWithoutDeposit`, y la pantalla.

**Tech Stack:** El de V4a. Sin paquetes nuevos. **Sin migración**: las plantillas `CONTRACT v1` y `STATEMENT v1`, las secuencias y `autoIssueContract = true` ya los sembró la migración de V4a.

**Spec:** `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` (§3.2 `HOLD → CONFIRMED` "solicita contrato si `autoIssueContract`", §4.3 filas de documentos, §5.4 `issueDocument`, §5.5 scopes, §7.2 Detalle y Configuración, §8.2 Emisión, §9.2 CA-1/CA-6/CA-11/CA-16/CA-20/CA-23/CA-25). **Alcance aprobado:** `docs/superpowers/plans/2026-10-19-v4-documentos-scope.md` (decisiones 3, 5, 6, 7, 9, 10, 11; secciones "Casos de uso" V4b, "Pantallas", "Pruebas" V4b). **Base:** `docs/superpowers/plans/2026-10-19-v4a-documentos-implementation.md`, que este plan da por implementado tal cual (ver "Contrato con V4a").

## Contrato con V4a

Este plan asume que el código de V4a coincide con su plan. La Task 0 lo comprueba; si algo falta o tiene otro nombre, **se detiene** y se informa al coordinador con la lista de diferencias. No se "arregla" V4a desde aquí.

| Pieza de V4a | Ruta | Lo que este plan usa |
|---|---|---|
| Modelos Prisma | `prisma/schema.prisma` | `DocumentTemplate { activeKind }`, `IssuedDocument { originalOf, supersedesId, supersededBy, reason, renderStatus, issuedAt, dataSnapshot, paymentId }`, enums `DocumentKind`, `RenderStatus` |
| Plantillas sembradas | migración `*_v4a_documents` | `CONTRACT v1` y `STATEMENT v1` activas, `layoutVersion` 1, texto exacto del plan V4a |
| Snapshot | `src/modules/documents/domain/snapshot.ts` | objeto `common` (no exportado), `receiptSnapshotSchema`, `documentSnapshotSchema` (`discriminatedUnion('kind', …)`), `parseSnapshot`, tipos `ReceiptSnapshot`, `DocumentSnapshot`, `CommonSnapshot` |
| Etiquetas | `src/modules/documents/domain/labels.ts` | `METHOD_LABEL`, `DOCUMENT_TITLE`, `receiptStatusText`, `RenderStatusName` |
| Compartir | `src/modules/documents/domain/share.ts` | `shareText` |
| Metadatos y layouts | `src/modules/documents/{meta.ts,layouts/index.tsx,layouts/types.ts}` | `pdfMeta`, `documentElement`, `LayoutInput`, `LayoutProps` |
| Colores de PDF | `src/lib/theme/pdf.ts` | `PDF_INK`, `PDF_MUTED`, `PDF_RULE` |
| Servicio | `src/modules/documents/service.ts` | `documentsService.insertIssued(tx, IssueRow)` (calcula `originalOf`) |
| Consultas | `src/modules/documents/queries.ts` | `documentsQueries.receiptsForEvent`, `pendingRenderIds`, tipo `ReceiptRow` |
| Snapshot (caso de uso) | `src/usecases/document-snapshot.ts` | `commonSnapshot(tx, eventId, issuedAt)`, `buildReceiptSnapshot` |
| Emisión | `src/usecases/issue-document.ts` | `issueReceiptInTx`, `enqueueRender` |
| Render | `src/usecases/render-document.ts` | `renderDocument`, `RENDER_ACTOR` |
| Descarga | `src/usecases/document-access.ts` | `openDocument`, `retryRender`, la función local `assertDocumentsOn` (este plan la exporta) |
| Abono | `src/usecases/post-payment.ts` | llamada a `issueReceiptInTx` después del `ACCRUAL`; variable `confirmed` |
| Pantalla | `src/app/(app)/eventos/[id]/{receipt-chip.tsx,share-document.ts,use-refresh-while.ts,actions.ts}` | `ReceiptChip`, `DocumentsView`, `ReceiptView`, `shareDocument`, `useRefreshWhile`, `retryRenderAction` |
| Página del Detalle | `src/app/(app)/eventos/[id]/page.tsx` | `modules` (de `appearanceQueries.getModules`) y la prop `documents` de `EventDetailView` |
| Ayudantes de prueba | `tests/helpers/{receipt-snapshot,documents-seed,boss-teardown}.ts` | `receiptSnapshot`, `seedPaidReceipt`, `renderJobs`, cierre de pg-boss |
| Pruebas de layout | `tests/unit/documents-layouts.test.ts` | patrón de hash fijo por layout |
| CLI | `src/cli/commands/render-pending.ts` | `pnpm cli render-pending` |
| E2E | `tests/e2e/v4a-recibos.spec.ts` | su función local `renderPending()` (este plan la mueve a `helpers.ts`) |

## Global Constraints

- **Predecesor:** V4a fusionado en `main`. Rama de trabajo: `v4b-documentos`. Ver Task 0.
- Las de V4a siguen vigentes: dinero en `bigint` y cadenas de centavos; tiempo solo en `src/lib/time` y `src/lib/calendar-format`; `authorize` en toda vía; candado del evento antes de la idempotencia; render fuera de transacción; `@react-pdf/renderer` solo en `meta.ts`, `render.ts` y `layouts/**`; colores de PDF solo de `src/lib/theme/pdf.ts` y del snapshot.
- **Layouts publicados no se editan.** `receipt.v1.tsx` no se toca. `contract.v1.tsx` y `statement.v1.tsx` son autocontenidos a propósito: no comparten piezas con otros layouts, porque editar una pieza compartida cambiaría un PDF ya publicado.
- Idempotencia (I-11): scopes `document.issue` (contrato manual y estado de cuenta; el `request` incluye `kind`) y `document.reissue` (versión nueva). El contrato automático hereda la idempotencia de la operación madre (`payment.register`, `event.hold`, `event.extend`) o corre dentro de `confirmWithoutDeposit` (sin clave, como hoy).
- Permisos: `document.issue` (V+) para emitir contrato si falta y estado de cuenta; `document.reissue` (A+) para la versión nueva. Módulo `documents` apagado: los manuales reciben `Forbidden`; el automático se emite igual (decisión 5).
- **Sin migración.** No editar migraciones aplicadas.
- UI: español, tokens semánticos, `min-h-11`, etiquetas además de color, confirmación con resumen en la acción irreversible (versión nueva), nunca éxito antes de la respuesta del servidor; en el Detalle, formularios con `useSubmit` (`{ idempotent: true }`); en Configuración, el patrón local `useActionState`.
- Cierre de cada tarea: prueba del riesgo en verde + `pnpm typecheck` + `pnpm lint`; `pnpm build` si toca `src/app`. Antes de cualquier comando: `export PATH="/Users/ingbrandonmtz/.local/node/bin:$PATH"` y `pnpm db:up` si Postgres no corre. No correr `pnpm test:db` y `pnpm test:e2e` a la vez.
- Commits por tarea, `feat|fix|test|chore|docs(scope): …`, terminando con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. El ejecutor **no** edita `AGENTS.md`, `docs/status.md`, `docs/decisions.md`, `docs/agent/*`, el spec, el alcance, el plan de V4a ni el plan maestro.

---

## File Structure

**Nuevos**

| Archivo | Responsabilidad |
|---|---|
| `src/modules/documents/domain/statement.ts` | `statementMovements` (movimientos del estado de cuenta) |
| `src/modules/documents/schemas.ts` | `issueDocumentSchema`, `reissueContractSchema` |
| `src/modules/documents/layouts/contract.v1.tsx` | layout congelado del contrato |
| `src/modules/documents/layouts/statement.v1.tsx` | layout congelado del estado de cuenta |
| `src/usecases/issue-contract.ts` | `issueContract`, `reissueContract` |
| `src/usecases/issue-statement.ts` | `issueStatement` |
| `src/app/(app)/eventos/[id]/document-actions.tsx` | estado, Descargar, Compartir y Reintentar de un documento |
| `src/app/(app)/eventos/[id]/documents-tab.tsx` | pestaña Documentos |
| `src/app/(app)/(v0)/configuracion/empresa/document-settings-form.tsx` | interruptor del contrato automático |
| `tests/helpers/document-snapshots.ts` | snapshots de contrato y estado de cuenta, textos v1 |
| `tests/unit/documents-statement.test.ts` | movimientos |
| `tests/db/auto-contract.test.ts` | contrato automático |
| `tests/db/contract-statement.test.ts` | contrato manual, versión nueva, estado de cuenta |
| `tests/e2e/v4b-documentos.spec.ts` | recorrido |

**Modificados:** `src/modules/documents/domain/snapshot.ts`, `src/modules/documents/layouts/index.tsx`, `src/modules/documents/queries.ts`, `src/usecases/{document-snapshot,issue-document,document-access,post-payment,confirm-without-deposit}.ts`, `src/app/(app)/eventos/[id]/{page.tsx,event-detail-view.tsx,receipt-chip.tsx,actions.ts}`, `src/app/(app)/(v0)/configuracion/empresa/{page.tsx,actions.ts}`, `tests/unit/documents-layouts.test.ts`, `tests/db/documents-queries.test.ts`, `tests/e2e/{helpers.ts,v4a-recibos.spec.ts}`.

---

### Task 0: Comprobar que V4a está como dice su plan

**Req/CA:** "Contrato con V4a" de este plan. Sin código.

- [ ] **Step 1: Predecesor y migración**

Run:

```bash
git log --oneline main | grep -c "feat(cli): render-pending y e2e del recibo descargable"
ls prisma/migrations | tail -2
```

Expected: `1`; la penúltima carpeta termina en `_v4a_documents`. Si no, detente.

- [ ] **Step 2: Interfaces que este plan consume**

Run:

```bash
grep -n "activeKind\|originalOf\|supersededBy" prisma/schema.prisma
grep -n "^const common\|export const receiptSnapshotSchema\|export const documentSnapshotSchema\|export function parseSnapshot\|export type CommonSnapshot" src/modules/documents/domain/snapshot.ts
grep -n "export const METHOD_LABEL\|export const DOCUMENT_TITLE\|export function receiptStatusText\|export type RenderStatusName" src/modules/documents/domain/labels.ts
grep -n "export function shareText" src/modules/documents/domain/share.ts
grep -n "export function pdfMeta" src/modules/documents/meta.ts
grep -n "export function documentElement\|export type LayoutInput" src/modules/documents/layouts/index.tsx
grep -n "export type LayoutProps" src/modules/documents/layouts/types.ts
grep -n "PDF_INK\|PDF_MUTED\|PDF_RULE" src/lib/theme/pdf.ts
grep -n "async insertIssued\|function originalOf" src/modules/documents/service.ts
grep -n "async receiptsForEvent\|async pendingRenderIds\|export type ReceiptRow" src/modules/documents/queries.ts
grep -n "export async function commonSnapshot\|export async function buildReceiptSnapshot" src/usecases/document-snapshot.ts
grep -n "export async function issueReceiptInTx\|export function enqueueRender" src/usecases/issue-document.ts
grep -n "export async function renderDocument\|export const RENDER_ACTOR" src/usecases/render-document.ts
grep -n "export async function openDocument\|export async function retryRender\|async function assertDocumentsOn" src/usecases/document-access.ts
grep -n "issueReceiptInTx" src/usecases/post-payment.ts
grep -n "export function ReceiptChip\|export type DocumentsView\|export type ReceiptView" "src/app/(app)/eventos/[id]/receipt-chip.tsx"
grep -n "export async function shareDocument" "src/app/(app)/eventos/[id]/share-document.ts"
grep -n "export function useRefreshWhile" "src/app/(app)/eventos/[id]/use-refresh-while.ts"
grep -n "export async function retryRenderAction" "src/app/(app)/eventos/[id]/actions.ts"
grep -n "export async function seedPaidReceipt\|export function renderJobs" tests/helpers/documents-seed.ts
grep -n "export const receiptSnapshot" tests/helpers/receipt-snapshot.ts
grep -n "function renderPending" tests/e2e/v4a-recibos.spec.ts
```

Expected: cada comando imprime al menos una línea. Anota cualquiera que no imprima nada: si hay al menos una, **detente** y entrega la lista al coordinador.

- [ ] **Step 3: Los textos sembrados son los del plan de V4a**

Run: `psql "$TEST_DATABASE_URL" -Atc "SELECT kind, left(body, 40) FROM document_templates WHERE is_active ORDER BY kind"` (si `psql` no está, usa `pnpm prisma studio` o una consulta con `node -e` sobre `pg`).
Expected:

```
CONTRACT|Contrato que celebran, por una parte, {{e
RECEIPT|Recibimos de {{cliente.nombre}} la canti
STATEMENT|Estado de cuenta del evento de {{client
```

- [ ] **Step 4: Suites de V4a en verde antes de empezar**

Run: `pnpm test && pnpm vitest run --project db tests/db/receipt-issue.test.ts tests/db/render-document.test.ts tests/db/document-access.test.ts tests/db/documents-queries.test.ts`
Expected: PASS. Si algo falla, detente: V4b no empieza sobre un V4a rojo.

---

### Task 1: Snapshot de contrato y estado de cuenta, y sus movimientos (dominio puro)

**Req/CA:** §8.2 (snapshot inmutable de cada tipo), §3.4 (cobrado = pagos POSTED − devoluciones POSTED), decisión 11 (estado de cuenta), decisión 10 (contrato con la versión que reemplaza).

**Files:**
- Modify: `src/modules/documents/domain/snapshot.ts`
- Create: `src/modules/documents/domain/statement.ts`, `tests/helpers/document-snapshots.ts`
- Test: `tests/unit/documents-statement.test.ts`

**Interfaces:**
- Consumes: `common`, `receiptSnapshotSchema`, `METHOD_LABEL` (V4a).
- Produces:
  - `contractSnapshotSchema`, `statementSnapshotSchema`; `documentSnapshotSchema` con los tres tipos; tipos `ContractSnapshot` (`supersedes: { folio: string; issuedAtLocal: string } | null`) y `StatementSnapshot` (`movements: StatementMovement[]`).
  - `statementMovements(payments: StatementPayment[], refunds: StatementRefund[], timeZone: string): StatementMovement[]` con `StatementPayment = { amount: bigint; method: 'CASH' | 'TRANSFER' | 'OTHER'; paidAt: Date; reference: string | null; reversal: { at: Date } | null }`, `StatementRefund = { amount: bigint; refundedAt: Date; void: { at: Date } | null }`, `StatementMovement = { dateLabel: string; concept: string; amount: string }`.
  - Fixtures `contractSnapshot`, `statementSnapshot`, `CONTRACT_BODY_V1`, `STATEMENT_BODY_V1`.

- [ ] **Step 1: Escribir la prueba que falla**

Crea `tests/unit/documents-statement.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { statementMovements } from '@/modules/documents/domain/statement'
import { parseSnapshot } from '@/modules/documents/domain/snapshot'
import { contractSnapshot, statementSnapshot } from '../helpers/document-snapshots'

const at = (iso: string) => new Date(iso)

describe('movimientos del estado de cuenta (§3.4)', () => {
  it('cada anulación compensa su hecho; la suma es el cobrado', () => {
    const movements = statementMovements(
      [
        { amount: 500_000n, method: 'CASH', paidAt: at('2026-01-10T20:00:00Z'), reference: 'A1', reversal: null },
        {
          amount: 100_000n,
          method: 'TRANSFER',
          paidAt: at('2026-01-11T20:00:00Z'),
          reference: null,
          reversal: { at: at('2026-01-12T20:00:00Z') },
        },
      ],
      [
        { amount: 50_000n, refundedAt: at('2026-01-13T20:00:00Z'), void: { at: at('2026-01-14T20:00:00Z') } },
        { amount: 20_000n, refundedAt: at('2026-01-15T20:00:00Z'), void: null },
      ],
      'America/Tijuana',
    )
    expect(movements).toEqual([
      { dateLabel: '10 ene 2026', concept: 'Abono · Efectivo · A1', amount: '500000' },
      { dateLabel: '11 ene 2026', concept: 'Abono · Transferencia', amount: '100000' },
      { dateLabel: '12 ene 2026', concept: 'Abono anulado', amount: '-100000' },
      { dateLabel: '13 ene 2026', concept: 'Devolución', amount: '-50000' },
      { dateLabel: '14 ene 2026', concept: 'Devolución anulada', amount: '50000' },
      { dateLabel: '15 ene 2026', concept: 'Devolución', amount: '-20000' },
    ])
    // Cobrado = 500 000 − 20 000 (el abono anulado y la devolución anulada se compensan).
    expect(movements.reduce((sum, m) => sum + BigInt(m.amount), 0n)).toBe(480_000n)
  })

  it('la fecha es la del evento, no la de UTC', () => {
    // 2026-01-11 05:00 UTC = 10 de enero, 21:00 en Tijuana.
    const [m] = statementMovements(
      [{ amount: 1n, method: 'CASH', paidAt: at('2026-01-11T05:00:00Z'), reference: null, reversal: null }],
      [],
      'America/Tijuana',
    )
    expect(m?.dateLabel).toBe('10 ene 2026')
  })

  it('sin movimientos, lista vacía', () => {
    expect(statementMovements([], [], 'America/Tijuana')).toEqual([])
  })
})

describe('snapshots de contrato y estado de cuenta', () => {
  it('pasan el esquema y conservan su tipo', () => {
    expect(parseSnapshot(JSON.parse(JSON.stringify(contractSnapshot)))).toEqual(contractSnapshot)
    expect(parseSnapshot(JSON.parse(JSON.stringify(statementSnapshot)))).toEqual(statementSnapshot)
  })

  it('un contrato sin `supersedes` no pasa', () => {
    const withoutSupersedes: Record<string, unknown> = { ...contractSnapshot }
    delete withoutSupersedes.supersedes
    expect(() => parseSnapshot(withoutSupersedes)).toThrow()
  })
})
```

- [ ] **Step 2: Fixtures**

Crea `tests/helpers/document-snapshots.ts`:

```ts
import type {
  CommonSnapshot,
  ContractSnapshot,
  StatementSnapshot,
} from '@/modules/documents/domain/snapshot'
import { receiptSnapshot } from './receipt-snapshot'

/** Mismo texto que la plantilla CONTRACT v1 sembrada en la migración de V4a. */
export const CONTRACT_BODY_V1 = `Contrato que celebran, por una parte, {{empresa.razonSocial}} (en adelante, "el Salón"), con domicilio en {{empresa.direccion}}, y por la otra, {{cliente.nombre}} (en adelante, "el Cliente"), con teléfono {{cliente.telefono}}.

PRIMERA. Objeto. El Salón pone a disposición del Cliente las instalaciones de {{evento.salon}} el {{evento.fecha}}, horario: {{evento.horario}}, para un evento de tipo {{evento.tipo}} con {{evento.asistentes}} asistentes.

SEGUNDA. Precio. El precio total contratado es de {{saldo.contratado}}, según el desglose de este documento. A la fecha de emisión el Cliente ha pagado {{saldo.cobrado}} y queda un pendiente de {{saldo.pendiente}}.

TERCERA. Anticipo y liquidación. El anticipo mínimo es de {{saldo.anticipoMinimo}}. El Cliente liquidará el pendiente a más tardar el {{saldo.liquidarAntesDel}}.

CUARTA. Cancelación. Si el Cliente cancela, el Salón podrá retener como cargo por cancelación hasta el total contratado, según lo acuerden las partes por escrito al cancelar. Lo pagado por encima de ese cargo se devolverá al Cliente.

QUINTA. Cambio de fecha. Cualquier cambio de fecha, horario o salón está sujeto a disponibilidad y se hará constar en una nueva versión de este contrato.

SEXTA. Responsabilidad. El Cliente responde por los daños que él o sus invitados causen a las instalaciones o al mobiliario durante el evento.

Atiende: {{evento.vendedor}}. Folio {{documento.folio}}, emitido el {{documento.emitido}}.`

/** Mismo texto que la plantilla STATEMENT v1 sembrada en la migración de V4a. */
export const STATEMENT_BODY_V1 =
  'Estado de cuenta del evento de {{cliente.nombre}} del {{evento.fecha}} en {{evento.salon}}. Importes en pesos mexicanos al {{documento.emitido}}.'

const common: CommonSnapshot = {
  snapshotVersion: 1,
  issuedAtLocal: receiptSnapshot.issuedAtLocal,
  company: receiptSnapshot.company,
  customer: receiptSnapshot.customer,
  event: receiptSnapshot.event,
  lines: receiptSnapshot.lines,
  balance: receiptSnapshot.balance,
}

export const contractSnapshot: ContractSnapshot = {
  ...common,
  kind: 'CONTRACT',
  supersedes: { folio: 'C-000041', issuedAtLocal: 'jueves 15 de octubre de 2026, 10:30' },
}

export const statementSnapshot: StatementSnapshot = {
  ...common,
  kind: 'STATEMENT',
  movements: [
    { dateLabel: '10 oct 2026', concept: 'Abono · Efectivo', amount: '500000' },
    { dateLabel: '19 oct 2026', concept: 'Abono · Transferencia · SPEI 778', amount: '1000000' },
  ],
}
```

- [ ] **Step 3: Ejecutar y comprobar que falla**

Run: `pnpm vitest run --project unit tests/unit/documents-statement.test.ts`
Expected: FAIL — no existen `statement.ts` ni los tipos.

- [ ] **Step 4: Implementar**

En `src/modules/documents/domain/snapshot.ts`, reemplaza el bloque desde `export const documentSnapshotSchema` hasta el final por:

```ts
/** Decisión 10 de V4: la versión nueva guarda qué contrato sustituye. */
export const contractSnapshotSchema = z.object({
  ...common,
  kind: z.literal('CONTRACT'),
  supersedes: z.object({ folio: z.string(), issuedAtLocal: z.string() }).nullable(),
})

/** Decisión 11 de V4: movimientos a la fecha; Σ amount = cobrado (§3.4). */
export const statementSnapshotSchema = z.object({
  ...common,
  kind: z.literal('STATEMENT'),
  movements: z.array(z.object({ dateLabel: z.string(), concept: z.string(), amount: money })),
})

export const documentSnapshotSchema = z.discriminatedUnion('kind', [
  receiptSnapshotSchema,
  contractSnapshotSchema,
  statementSnapshotSchema,
])

export type ReceiptSnapshot = z.infer<typeof receiptSnapshotSchema>
export type ContractSnapshot = z.infer<typeof contractSnapshotSchema>
export type StatementSnapshot = z.infer<typeof statementSnapshotSchema>
export type DocumentSnapshot = z.infer<typeof documentSnapshotSchema>
export type CommonSnapshot = Omit<ReceiptSnapshot, 'kind' | 'receipt'>
export type LogoRef = z.infer<typeof logoRef>

export function parseSnapshot(json: unknown): DocumentSnapshot {
  return documentSnapshotSchema.parse(json)
}
```

Cambia también el comentario de `receiptSnapshotSchema`: "V4b agrega CONTRACT y STATEMENT a la unión." → "La unión de abajo junta los tres tipos."

Crea `src/modules/documents/domain/statement.ts`:

```ts
import { formatShortDate } from '@/lib/calendar-format'
import type { Cents } from '@/lib/money'
import { instantToLocal } from '@/lib/time'
import { METHOD_LABEL } from './labels'

export type StatementPayment = {
  amount: Cents
  method: 'CASH' | 'TRANSFER' | 'OTHER'
  paidAt: Date
  reference: string | null
  reversal: { at: Date } | null
}
export type StatementRefund = { amount: Cents; refundedAt: Date; void: { at: Date } | null }
export type StatementMovement = { dateLabel: string; concept: string; amount: string }

/**
 * Movimientos del estado de cuenta, cada uno en su fecha efectiva y en la zona del evento. Una
 * anulación es su propio renglón con signo contrario, así Σ amount = cobrado (§3.4).
 */
export function statementMovements(
  payments: readonly StatementPayment[],
  refunds: readonly StatementRefund[],
  timeZone: string,
): StatementMovement[] {
  const rows: { at: Date; order: number; concept: string; amount: Cents }[] = []
  for (const p of payments) {
    const method = METHOD_LABEL[p.method]
    rows.push({
      at: p.paidAt,
      order: rows.length,
      concept: `Abono · ${method}${p.reference ? ` · ${p.reference}` : ''}`,
      amount: p.amount,
    })
    if (p.reversal) {
      rows.push({ at: p.reversal.at, order: rows.length, concept: 'Abono anulado', amount: -p.amount })
    }
  }
  for (const r of refunds) {
    rows.push({ at: r.refundedAt, order: rows.length, concept: 'Devolución', amount: -r.amount })
    if (r.void) {
      rows.push({ at: r.void.at, order: rows.length, concept: 'Devolución anulada', amount: r.amount })
    }
  }
  rows.sort((a, b) => a.at.getTime() - b.at.getTime() || a.order - b.order)
  return rows.map((r) => {
    const date = instantToLocal(r.at, timeZone).date
    return {
      dateLabel: `${formatShortDate(date)} ${date.slice(0, 4)}`,
      concept: r.concept,
      amount: r.amount.toString(),
    }
  })
}
```

- [ ] **Step 5: Ejecutar y comprobar**

Run: `pnpm vitest run --project unit tests/unit/documents-statement.test.ts tests/unit/documents-domain.test.ts`
Expected: PASS (las de V4a siguen verdes).

Si `formatShortDate` de `src/lib/calendar-format.ts` no abrevia "enero" como `ene`, no cambies la función: ajusta solo las cadenas esperadas de la prueba a lo que devuelve y anótalo en el informe.

- [ ] **Step 6: Typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/modules/documents/domain tests/helpers/document-snapshots.ts tests/unit/documents-statement.test.ts
git commit -m "feat(documents): snapshot de contrato y estado de cuenta con movimientos (dominio)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Layouts congelados del contrato y del estado de cuenta (v1)

**Req/CA:** decisión 2 (layout congelado), decisión 7 (carta), §8.2 (texto con marcadores sobre layout fijo), CA-6 (el PDF no cambia si cambia lo vivo), CA-20 (mismo hash).

**Files:**
- Create: `src/modules/documents/layouts/contract.v1.tsx`, `src/modules/documents/layouts/statement.v1.tsx`
- Modify: `src/modules/documents/layouts/index.tsx`, `tests/unit/documents-layouts.test.ts`

**Interfaces:**
- Consumes: `pdfMeta`, `LayoutProps`, `ContractSnapshot`, `StatementSnapshot`, fixtures de la Task 1.
- Produces: `ContractV1`, `StatementV1`; `documentElement` acepta `CONTRACT v1` y `STATEMENT v1`.

- [ ] **Step 1: Escribir la prueba que falla**

En `tests/unit/documents-layouts.test.ts` (de V4a), importa `{ CONTRACT_BODY_V1, STATEMENT_BODY_V1, contractSnapshot, statementSnapshot }` de `../helpers/document-snapshots` y añade:

```ts
/** Hashes fijos de los layouts v1 de V4b. Si cambian, alguien editó un layout publicado (I-05). */
const CONTRACT_V1_SHA256 = ''
const STATEMENT_V1_SHA256 = ''

const contractInput: LayoutInput = {
  kind: 'CONTRACT',
  layoutVersion: 1,
  snapshot: contractSnapshot,
  folio: 'C-000042',
  templateBody: CONTRACT_BODY_V1,
  issuedAt: new Date('2026-10-19T18:05:00.000Z'),
  logoPath: null,
}

const statementInput: LayoutInput = {
  kind: 'STATEMENT',
  layoutVersion: 1,
  snapshot: statementSnapshot,
  folio: 'E-000007',
  templateBody: STATEMENT_BODY_V1,
  issuedAt: new Date('2026-10-19T18:05:00.000Z'),
  logoPath: null,
}

describe('layouts CONTRACT v1 y STATEMENT v1 (I-05, CA-20)', () => {
  it('contrato: dos renders, mismo hash, y el hash fijo del layout', async () => {
    const first = sha256(await renderIssued(contractInput))
    expect(sha256(await renderIssued(contractInput))).toBe(first)
    expect(first).toBe(CONTRACT_V1_SHA256)
  })

  it('estado de cuenta: dos renders, mismo hash, y el hash fijo del layout', async () => {
    const first = sha256(await renderIssued(statementInput))
    expect(sha256(await renderIssued(statementInput))).toBe(first)
    expect(first).toBe(STATEMENT_V1_SHA256)
  })

  it('un estado de cuenta largo pasa a varias páginas sin perder el hash reproducible', async () => {
    const long: LayoutInput = {
      ...statementInput,
      snapshot: {
        ...statementSnapshot,
        movements: Array.from({ length: 80 }, (_, i) => ({
          dateLabel: '19 oct 2026',
          concept: `Abono · Efectivo · ref ${i + 1}`,
          amount: '10000',
        })),
      },
    }
    const bytes = await renderIssued(long)
    expect(bytes.toString('latin1').match(/\/Type \/Page\b/g)?.length ?? 0).toBeGreaterThan(1)
    expect(sha256(await renderIssued(long))).toBe(sha256(bytes))
  })

  it('el tipo del snapshot tiene que coincidir con el del documento', () => {
    expect(() => renderIssued({ ...contractInput, snapshot: statementSnapshot })).toThrow(/Sin layout/)
  })
})
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `pnpm vitest run --project unit tests/unit/documents-layouts.test.ts`
Expected: FAIL — `Sin layout para CONTRACT v1`.

- [ ] **Step 3: Layout del contrato**

Crea `src/modules/documents/layouts/contract.v1.tsx`:

```tsx
import { Document, Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import { formatMoney } from '@/lib/money'
import { PDF_INK, PDF_MUTED, PDF_RULE } from '@/lib/theme/pdf'
import type { ContractSnapshot } from '../domain/snapshot'
import { pdfMeta } from '../meta'
import type { LayoutProps } from './types'

// PUBLICADO. No editar: un cambio de diseño es `contract.v2.tsx` y una plantilla nueva (I-05).
// Autocontenido a propósito: no comparte piezas con otros layouts.

const money = (cents: string) => formatMoney(BigInt(cents))

const s = StyleSheet.create({
  page: {
    paddingTop: 30,
    paddingBottom: 48,
    paddingHorizontal: 44,
    fontFamily: 'Helvetica',
    fontSize: 10,
    color: PDF_INK,
  },
  bar: { height: 4, marginBottom: 10 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottomWidth: 1,
    borderBottomColor: PDF_RULE,
    paddingBottom: 8,
  },
  brand: { flexDirection: 'row', alignItems: 'center', maxWidth: 320 },
  logo: { width: 44, height: 44, objectFit: 'contain', marginRight: 8 },
  company: { fontFamily: 'Helvetica-Bold', fontSize: 12 },
  muted: { color: PDF_MUTED, fontSize: 8 },
  folioBox: { alignItems: 'flex-end' },
  title: { fontFamily: 'Helvetica-Bold', fontSize: 14 },
  notice: { marginTop: 8, fontFamily: 'Helvetica-Bold' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 },
  cell: { width: '50%', marginBottom: 5, paddingRight: 8 },
  label: { color: PDF_MUTED, fontSize: 8 },
  para: { marginTop: 8, lineHeight: 1.45, textAlign: 'justify' },
  table: { marginTop: 12, borderTopWidth: 1, borderTopColor: PDF_RULE },
  row: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: PDF_RULE, paddingVertical: 4 },
  head: { fontFamily: 'Helvetica-Bold' },
  colDesc: { width: '52%', paddingRight: 6 },
  colQty: { width: '10%', textAlign: 'right' },
  colUnit: { width: '19%', textAlign: 'right' },
  colAmount: { width: '19%', textAlign: 'right' },
  totals: { marginTop: 8, alignSelf: 'flex-end', width: '55%' },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 2 },
  bold: { fontFamily: 'Helvetica-Bold' },
  signatures: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 56 },
  signature: {
    width: '44%',
    borderTopWidth: 1,
    borderTopColor: PDF_INK,
    paddingTop: 4,
    textAlign: 'center',
  },
  footer: {
    position: 'absolute',
    bottom: 24,
    left: 44,
    right: 44,
    fontSize: 8,
    color: PDF_MUTED,
    textAlign: 'center',
  },
})

function Cell({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.cell}>
      <Text style={s.label}>{label}</Text>
      <Text>{value}</Text>
    </View>
  )
}

function Total({ label, value, bold = false }: { label: string; value: string; bold?: boolean }) {
  return (
    <View style={s.totalRow}>
      <Text style={bold ? s.bold : {}}>{label}</Text>
      <Text style={bold ? s.bold : {}}>{value}</Text>
    </View>
  )
}

export function ContractV1({ snapshot, folio, body, issuedAt, logoPath }: LayoutProps<ContractSnapshot>) {
  const { company, customer, event, balance } = snapshot
  return (
    <Document {...pdfMeta(issuedAt, `Contrato ${folio}`)}>
      <Page size="LETTER" style={s.page}>
        <View style={[s.bar, { backgroundColor: company.primaryColor }]} />
        <View style={s.header}>
          <View style={s.brand}>
            {logoPath ? <Image src={logoPath} style={s.logo} /> : null}
            <View>
              <Text style={s.company}>{company.name}</Text>
              <Text style={s.muted}>{company.legalName}</Text>
              {company.taxId ? <Text style={s.muted}>RFC {company.taxId}</Text> : null}
              {company.address ? <Text style={s.muted}>{company.address}</Text> : null}
              {company.phone ? <Text style={s.muted}>Tel. {company.phone}</Text> : null}
            </View>
          </View>
          <View style={s.folioBox}>
            <Text style={s.title}>Contrato</Text>
            <Text>{folio}</Text>
            <Text style={s.muted}>Emitido el {snapshot.issuedAtLocal}</Text>
          </View>
        </View>
        {snapshot.supersedes ? (
          <Text style={s.notice}>
            Sustituye al contrato {snapshot.supersedes.folio} emitido el{' '}
            {snapshot.supersedes.issuedAtLocal}.
          </Text>
        ) : null}
        <View style={s.grid}>
          <Cell label="Cliente" value={customer.name} />
          <Cell label="Teléfono" value={customer.phone} />
          <Cell label="Fecha del evento" value={event.dateLong} />
          <Cell label="Horario" value={event.timeLabel} />
          <Cell label="Salón" value={event.venueName} />
          <Cell label="Asistentes" value={event.attendees === null ? '—' : String(event.attendees)} />
          <Cell label="Tipo de evento" value={event.typeLabel ?? '—'} />
          <Cell label="Atiende" value={event.sellerName} />
        </View>
        {body.split(/\n{2,}/).map((paragraph, i) => (
          <Text key={i} style={s.para}>
            {paragraph}
          </Text>
        ))}
        <View style={s.table}>
          <View style={[s.row, s.head]} fixed>
            <Text style={s.colDesc}>Concepto</Text>
            <Text style={s.colQty}>Cant.</Text>
            <Text style={s.colUnit}>Unitario</Text>
            <Text style={s.colAmount}>Importe</Text>
          </View>
          {snapshot.lines.map((line, i) => (
            <View key={i} style={s.row} wrap={false}>
              <Text style={s.colDesc}>{line.description}</Text>
              <Text style={s.colQty}>{line.quantity}</Text>
              <Text style={s.colUnit}>{money(line.unitAmount)}</Text>
              <Text style={s.colAmount}>{money(line.amount)}</Text>
            </View>
          ))}
        </View>
        <View style={s.totals} wrap={false}>
          <Total label="Total contratado" value={money(balance.contracted)} bold />
          <Total label="Pagado a la fecha" value={money(balance.collected)} />
          <Total label="Pendiente" value={money(balance.pending)} />
          {balance.minDeposit ? <Total label="Anticipo mínimo" value={money(balance.minDeposit)} /> : null}
          <Total label="Liquidar antes del" value={balance.settleByLong} />
        </View>
        <View style={s.signatures} wrap={false}>
          <Text style={s.signature}>El Salón{'\n'}{company.legalName}</Text>
          <Text style={s.signature}>El Cliente{'\n'}{customer.name}</Text>
        </View>
        <Text
          style={s.footer}
          fixed
          render={({ pageNumber, totalPages }) => `${folio} · Página ${pageNumber} de ${totalPages}`}
        />
      </Page>
    </Document>
  )
}
```

- [ ] **Step 4: Layout del estado de cuenta**

Crea `src/modules/documents/layouts/statement.v1.tsx`:

```tsx
import { Document, Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import { formatMoney } from '@/lib/money'
import { PDF_INK, PDF_MUTED, PDF_RULE } from '@/lib/theme/pdf'
import type { StatementSnapshot } from '../domain/snapshot'
import { pdfMeta } from '../meta'
import type { LayoutProps } from './types'

// PUBLICADO. No editar: un cambio de diseño es `statement.v2.tsx` y una plantilla nueva (I-05).
// Autocontenido a propósito: no comparte piezas con otros layouts.

const money = (cents: string) => formatMoney(BigInt(cents))

const s = StyleSheet.create({
  page: {
    paddingTop: 30,
    paddingBottom: 48,
    paddingHorizontal: 44,
    fontFamily: 'Helvetica',
    fontSize: 10,
    color: PDF_INK,
  },
  bar: { height: 4, marginBottom: 10 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottomWidth: 1,
    borderBottomColor: PDF_RULE,
    paddingBottom: 8,
  },
  brand: { flexDirection: 'row', alignItems: 'center', maxWidth: 320 },
  logo: { width: 44, height: 44, objectFit: 'contain', marginRight: 8 },
  company: { fontFamily: 'Helvetica-Bold', fontSize: 12 },
  muted: { color: PDF_MUTED, fontSize: 8 },
  folioBox: { alignItems: 'flex-end' },
  title: { fontFamily: 'Helvetica-Bold', fontSize: 14 },
  para: { marginTop: 8, lineHeight: 1.4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 },
  cell: { width: '50%', marginBottom: 5, paddingRight: 8 },
  label: { color: PDF_MUTED, fontSize: 8 },
  section: { marginTop: 14, fontFamily: 'Helvetica-Bold' },
  table: { marginTop: 4, borderTopWidth: 1, borderTopColor: PDF_RULE },
  row: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: PDF_RULE, paddingVertical: 4 },
  head: { fontFamily: 'Helvetica-Bold' },
  colDate: { width: '20%' },
  colConcept: { width: '55%', paddingRight: 6 },
  colAmount: { width: '25%', textAlign: 'right' },
  colDesc: { width: '52%', paddingRight: 6 },
  colQty: { width: '10%', textAlign: 'right' },
  colUnit: { width: '19%', textAlign: 'right' },
  colLine: { width: '19%', textAlign: 'right' },
  empty: { marginTop: 4, color: PDF_MUTED },
  totals: { marginTop: 10, alignSelf: 'flex-end', width: '55%' },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 2 },
  bold: { fontFamily: 'Helvetica-Bold' },
  footer: {
    position: 'absolute',
    bottom: 24,
    left: 44,
    right: 44,
    fontSize: 8,
    color: PDF_MUTED,
    textAlign: 'center',
  },
})

function Cell({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.cell}>
      <Text style={s.label}>{label}</Text>
      <Text>{value}</Text>
    </View>
  )
}

function Total({ label, value, bold = false }: { label: string; value: string; bold?: boolean }) {
  return (
    <View style={s.totalRow}>
      <Text style={bold ? s.bold : {}}>{label}</Text>
      <Text style={bold ? s.bold : {}}>{value}</Text>
    </View>
  )
}

export function StatementV1({ snapshot, folio, body, issuedAt, logoPath }: LayoutProps<StatementSnapshot>) {
  const { company, customer, event, balance } = snapshot
  return (
    <Document {...pdfMeta(issuedAt, `Estado de cuenta ${folio}`)}>
      <Page size="LETTER" style={s.page}>
        <View style={[s.bar, { backgroundColor: company.primaryColor }]} />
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
            <Text style={s.title}>Estado de cuenta</Text>
            <Text>{folio}</Text>
            <Text style={s.muted}>Emitido el {snapshot.issuedAtLocal}</Text>
          </View>
        </View>
        {body.split(/\n{2,}/).map((paragraph, i) => (
          <Text key={i} style={s.para}>
            {paragraph}
          </Text>
        ))}
        <View style={s.grid}>
          <Cell label="Cliente" value={customer.name} />
          <Cell label="Fecha del evento" value={event.dateLong} />
          <Cell label="Salón" value={event.venueName} />
          <Cell label="Estado del evento" value={event.statusLabel} />
        </View>

        <Text style={s.section}>Desglose</Text>
        <View style={s.table}>
          <View style={[s.row, s.head]}>
            <Text style={s.colDesc}>Concepto</Text>
            <Text style={s.colQty}>Cant.</Text>
            <Text style={s.colUnit}>Unitario</Text>
            <Text style={s.colLine}>Importe</Text>
          </View>
          {snapshot.lines.map((line, i) => (
            <View key={i} style={s.row} wrap={false}>
              <Text style={s.colDesc}>{line.description}</Text>
              <Text style={s.colQty}>{line.quantity}</Text>
              <Text style={s.colUnit}>{money(line.unitAmount)}</Text>
              <Text style={s.colLine}>{money(line.amount)}</Text>
            </View>
          ))}
        </View>

        <Text style={s.section}>Movimientos</Text>
        {snapshot.movements.length === 0 ? (
          <Text style={s.empty}>Sin movimientos a la fecha.</Text>
        ) : (
          <View style={s.table}>
            <View style={[s.row, s.head]} fixed>
              <Text style={s.colDate}>Fecha</Text>
              <Text style={s.colConcept}>Concepto</Text>
              <Text style={s.colAmount}>Importe</Text>
            </View>
            {snapshot.movements.map((m, i) => (
              <View key={i} style={s.row} wrap={false}>
                <Text style={s.colDate}>{m.dateLabel}</Text>
                <Text style={s.colConcept}>{m.concept}</Text>
                <Text style={s.colAmount}>{money(m.amount)}</Text>
              </View>
            ))}
          </View>
        )}

        <View style={s.totals} wrap={false}>
          <Total label="Total contratado" value={money(balance.contracted)} bold />
          <Total label="Cobrado" value={money(balance.collected)} />
          <Total label="Pendiente" value={money(balance.pending)} bold />
          <Total label="Saldo a favor" value={money(balance.credit)} />
          <Total label="Liquidar antes del" value={balance.settleByLong} />
        </View>
        <Text
          style={s.footer}
          fixed
          render={({ pageNumber, totalPages }) => `${folio} · Página ${pageNumber} de ${totalPages}`}
        />
      </Page>
    </Document>
  )
}
```

- [ ] **Step 5: Registro de layouts**

En `src/modules/documents/layouts/index.tsx`, importa `ContractV1` y `StatementV1`, y antes del `throw` final añade:

```tsx
  if (input.kind === 'CONTRACT' && input.layoutVersion === 1 && input.snapshot.kind === 'CONTRACT') {
    return ContractV1({ snapshot: input.snapshot, ...common })
  }
  if (input.kind === 'STATEMENT' && input.layoutVersion === 1 && input.snapshot.kind === 'STATEMENT') {
    return StatementV1({ snapshot: input.snapshot, ...common })
  }
```

- [ ] **Step 6: Fijar los hashes**

Run: `pnpm vitest run --project unit tests/unit/documents-layouts.test.ts`
Expected: los dos casos "hash fijo" fallan solo en la comparación con la constante vacía y muestran el hash recibido. Copia cada valor en `CONTRACT_V1_SHA256` y `STATEMENT_V1_SHA256`. `RECEIPT_V1_SHA256` **no cambia**: si su caso falla, editaste algo que no debías (I-05); revierte.

Run dos veces más: Expected: PASS en todas, mismo hash entre procesos.

- [ ] **Step 7: Sin hex fuera del tema, typecheck, lint y commit**

Run: `pnpm vitest run --project unit tests/unit/no-brand-hex.test.ts && pnpm typecheck && pnpm lint`

```bash
git add src/modules/documents/layouts tests/unit/documents-layouts.test.ts
git commit -m "feat(documents): layouts congelados del contrato y del estado de cuenta (v1)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: El contrato se emite solo al confirmar (O-02)

**Req/CA:** §3.2 (`HOLD → CONFIRMED` "solicita contrato si `autoIssueContract`"), §5.4 (`registerPayment` → "si `autoIssueContract` y acaba de confirmarse: `IssuedDocument CONTRACT (PENDING)`"), decisiones 3, 5 y 10, CA-16 (a) (una sola confirmación → un solo contrato), CA-23.

**Files:**
- Modify: `src/usecases/document-snapshot.ts`, `src/usecases/issue-document.ts`, `src/usecases/post-payment.ts`, `src/usecases/confirm-without-deposit.ts`
- Test: `tests/db/auto-contract.test.ts`

**Interfaces:**
- Consumes: `commonSnapshot`, `documentsService.insertIssued`, `enqueueRender` (V4a); `statementMovements`, `contractSnapshotSchema`, `statementSnapshotSchema` (Task 1).
- Produces:
  - `buildContractSnapshot(tx, { eventId, supersedes }, issuedAt): Promise<ContractSnapshot>`, `buildStatementSnapshot(tx, eventId, issuedAt): Promise<StatementSnapshot>`.
  - `IssuedRef = { documentId: string; folio: string }`; `issueContractInTx(tx, ctx, { eventId, supersedes: { id: string; folio: string; issuedAtLocal: string } | null, reason: string | null }): Promise<IssuedRef>`; `issueStatementInTx(tx, ctx, eventId): Promise<IssuedRef>`; `autoIssueContractInTx(tx, ctx, eventId): Promise<IssuedRef | null>`. `issueReceiptInTx` conserva su firma.

- [ ] **Step 1: Escribir la prueba que falla**

Crea `tests/db/auto-contract.test.ts`:

```ts
import { randomUUID } from 'node:crypto'
import pg from 'pg'
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { parseSnapshot } from '@/modules/documents/domain/snapshot'
import { settingsService } from '@/modules/settings/service'
import { confirmWithoutDeposit } from '@/usecases/confirm-without-deposit'
import { registerPayment } from '@/usecases/register-payment'
import { testDatabaseUrl } from '../helpers/db'
import { CONTRACT_BODY_V1, STATEMENT_BODY_V1 } from '../helpers/document-snapshots'
import { renderJobs } from '../helpers/documents-seed'
import {
  adminOf,
  owner,
  resetScheduling,
  seedHeldEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'
import { waitForLockWait } from '../helpers/sync'

const pay = (amount: string) => ({ idempotencyKey: randomUUID(), amount, method: 'CASH' as const })

/** HOLD vigente, contratado 15 000.00, anticipo 30 % = 4 500.00. */
async function heldEvent() {
  const venue = await seedVenue()
  const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() + 3_600_000) })
  await prisma.eventLine.create({
    data: { eventId: event.id, kind: 'BASE', description: 'Renta', unitAmount: 1_500_000n, amount: 1_500_000n },
  })
  return { venue, event }
}

const contractsOf = (eventId: string) =>
  prisma.issuedDocument.findMany({ where: { eventId, kind: 'CONTRACT' }, orderBy: { issuedAt: 'asc' } })

describe('contrato automático al confirmar (O-02, §3.2)', () => {
  beforeEach(resetScheduling)

  it('las plantillas sembradas son las de los fixtures', async () => {
    const active = await prisma.documentTemplate.findMany({ where: { isActive: true } })
    expect(active.find((t) => t.kind === 'CONTRACT')?.body).toBe(CONTRACT_BODY_V1)
    expect(active.find((t) => t.kind === 'STATEMENT')?.body).toBe(STATEMENT_BODY_V1)
  })

  it('el abono que confirma emite recibo y contrato PENDING en la misma transacción', async () => {
    const { venue, event } = await heldEvent()
    const result = await registerPayment(sellerOf(venue.id), event.id, pay('4500.00'))
    expect(result.confirmed).toBe(true)
    const [contract, ...rest] = await contractsOf(event.id)
    expect(rest).toHaveLength(0)
    expect(contract).toMatchObject({
      renderStatus: 'PENDING',
      originalOf: `CONTRACT:${event.id}`,
      supersedesId: null,
      issuedById: 'u-seller',
      paymentId: null,
    })
    expect(contract?.folio).toMatch(/^C-\d{6}$/)
    const snapshot = parseSnapshot(contract?.dataSnapshot)
    expect(snapshot).toMatchObject({ kind: 'CONTRACT', supersedes: null })
    expect(snapshot.event.statusLabel).toBe('Confirmado')
    expect(snapshot.balance.collected).toBe('450000')
    expect(await renderJobs(contract!.id)).toBe(1)
    expect(await prisma.issuedDocument.count({ where: { eventId: event.id, kind: 'RECEIPT' } })).toBe(1)
  })

  it('un abono que no confirma no emite contrato', async () => {
    const { event } = await heldEvent()
    await registerPayment(owner, event.id, pay('1000.00'))
    expect(await contractsOf(event.id)).toHaveLength(0)
  })

  it('"Confirmar sin anticipo" también lo emite', async () => {
    const { venue, event } = await heldEvent()
    await confirmWithoutDeposit(adminOf(venue.id), event.id, { reason: 'Confirmado por teléfono' })
    const contracts = await contractsOf(event.id)
    expect(contracts.map((c) => [c.issuedById, c.renderStatus])).toEqual([['u-admin', 'PENDING']])
  })

  it('con el interruptor apagado no se emite; solo el propietario lo cambia', async () => {
    const { venue, event } = await heldEvent()
    await expect(
      settingsService.updateSettings(adminOf(venue.id), { autoIssueContract: false }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await settingsService.updateSettings(owner, { autoIssueContract: false })
    await registerPayment(owner, event.id, pay('4500.00'))
    expect(await contractsOf(event.id)).toHaveLength(0)
  })

  it('decisión 5: con el módulo apagado se emite igual', async () => {
    await prisma.settings.update({
      where: { id: 1 },
      data: { enabledModules: { commissions: true, expenses: true, notifications: true, documents: false } },
    })
    const { event } = await heldEvent()
    await registerPayment(owner, event.id, pay('4500.00'))
    expect(await contractsOf(event.id)).toHaveLength(1)
  })

  it('CA-16 (a): dos abonos simultáneos que confirman → un solo contrato', async () => {
    const { event } = await heldEvent()
    await prisma.settings.update({
      where: { id: 1 },
      data: { depositRuleType: 'FIXED', depositRuleValue: 500_000n },
    })
    const holder = new pg.Client({ connectionString: testDatabaseUrl })
    const observer = new pg.Client({ connectionString: testDatabaseUrl })
    await holder.connect()
    await observer.connect()
    try {
      await holder.query('BEGIN')
      await holder.query('SELECT id FROM events WHERE id = $1 FOR UPDATE', [event.id])
      const a = registerPayment(owner, event.id, pay('3000.00'))
      await waitForLockWait(observer, 1)
      const b = registerPayment(owner, event.id, pay('3000.00'))
      await waitForLockWait(observer, 2)
      await holder.query('COMMIT')
      expect([await a, await b].map((r) => r.confirmed)).toEqual([false, true])
    } finally {
      await holder.end()
      await observer.end()
    }
    expect(await contractsOf(event.id)).toHaveLength(1)
    expect(await prisma.issuedDocument.count({ where: { eventId: event.id, kind: 'RECEIPT' } })).toBe(2)
  })
})
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `pnpm vitest run --project db tests/db/auto-contract.test.ts`
Expected: FAIL — no se emite contrato (los dos primeros casos pasan solo si los textos coinciden; el resto falla).

- [ ] **Step 3: Snapshots de contrato y estado de cuenta**

En `src/usecases/document-snapshot.ts`:

1. Imports: añade `ContractSnapshot` y `StatementSnapshot` al import de tipos de `@/modules/documents/domain/snapshot`, e `import { statementMovements } from '@/modules/documents/domain/statement'`.
2. Añade al final:

```ts
export async function buildContractSnapshot(
  tx: Tx,
  p: { eventId: string; supersedes: { folio: string; issuedAtLocal: string } | null },
  issuedAt: Date,
): Promise<ContractSnapshot> {
  const common = await commonSnapshot(tx, p.eventId, issuedAt)
  return { ...common, kind: 'CONTRACT', supersedes: p.supersedes }
}

/** Decisión 11 de V4: movimientos de abonos y devoluciones a la fecha, en la zona del evento. */
export async function buildStatementSnapshot(
  tx: Tx,
  eventId: string,
  issuedAt: Date,
): Promise<StatementSnapshot> {
  const event = await tx.event.findUniqueOrThrow({ where: { id: eventId }, select: { timeZone: true } })
  const payments = await tx.payment.findMany({
    where: { eventId },
    orderBy: [{ paidAt: 'asc' }, { id: 'asc' }],
    select: {
      amount: true,
      method: true,
      paidAt: true,
      reference: true,
      reversal: { select: { at: true } },
    },
  })
  const refunds = await tx.refund.findMany({
    where: { eventId },
    orderBy: [{ refundedAt: 'asc' }, { id: 'asc' }],
    select: { amount: true, refundedAt: true, void: { select: { at: true } } },
  })
  const common = await commonSnapshot(tx, eventId, issuedAt)
  return {
    ...common,
    kind: 'STATEMENT',
    movements: statementMovements(payments, refunds, event.timeZone),
  }
}
```

- [ ] **Step 4: Emisión común y contrato automático**

Reemplaza `src/usecases/issue-document.ts` por:

```ts
import type { DocumentKind } from '@/generated/prisma/enums'
import { enqueueInTx, QUEUES } from '@/jobs/boss'
import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import type { Tx } from '@/lib/db'
import { ForbiddenError } from '@/lib/errors'
import { audit } from '@/modules/audit/service'
import {
  contractSnapshotSchema,
  receiptSnapshotSchema,
  statementSnapshotSchema,
  type DocumentSnapshot,
} from '@/modules/documents/domain/snapshot'
import { documentsService } from '@/modules/documents/service'
import { buildContractSnapshot, buildReceiptSnapshot, buildStatementSnapshot } from './document-snapshot'

export type IssuedRef = { documentId: string; folio: string }

/** §8.3: un trabajo por documento (`singletonKey`), en la misma transacción (`fromPrisma`). */
export function enqueueRender(tx: Tx, documentId: string): Promise<string | null> {
  return enqueueInTx(tx, QUEUES.documentsRender, { documentId }, { singletonKey: documentId })
}

/** Emite solo una persona con `document.issue` (CA-23: el sistema no emite). */
function issuerId(ctx: Ctx): string {
  if (ctx.actor.kind !== 'user') throw new ForbiddenError()
  authorize(ctx, 'document.issue')
  return ctx.actor.id
}

/** §5.4 `issueDocument` fase 1. El llamador ya tiene el candado del evento. */
async function issueInTx(
  tx: Tx,
  ctx: Ctx,
  p: {
    kind: DocumentKind
    eventId: string
    paymentId: string | null
    snapshot: DocumentSnapshot
    supersedesId: string | null
    reason: string | null
    issuedAt: Date
  },
): Promise<IssuedRef> {
  const doc = await documentsService.insertIssued(tx, { ...p, issuedById: issuerId(ctx) })
  await enqueueRender(tx, doc.id)
  // Entidad `IssuedDocument`: el historial del evento (entidad `Event`) no cambia.
  await audit.record(tx, {
    actorId: actorId(ctx),
    actorLabel: actorLabel(ctx),
    action: 'document.issue',
    entity: 'IssuedDocument',
    entityId: doc.id,
    after: {
      kind: p.kind,
      folio: doc.folio,
      eventId: p.eventId,
      paymentId: p.paymentId,
      supersedesId: p.supersedesId,
    },
    ...(p.reason ? { reason: p.reason } : {}),
  })
  return { documentId: doc.id, folio: doc.folio }
}

/** §5.4 `registerPayment`: recibo del abono. Decisión 5 de V4: aunque el módulo esté apagado. */
export async function issueReceiptInTx(
  tx: Tx,
  ctx: Ctx,
  p: { eventId: string; paymentId: string },
): Promise<IssuedRef> {
  issuerId(ctx)
  const issuedAt = new Date()
  const snapshot = receiptSnapshotSchema.parse(await buildReceiptSnapshot(tx, p, issuedAt))
  return issueInTx(tx, ctx, {
    kind: 'RECEIPT',
    eventId: p.eventId,
    paymentId: p.paymentId,
    snapshot,
    supersedesId: null,
    reason: null,
    issuedAt,
  })
}

/** Contrato original (`supersedes` nulo) o versión nueva que sustituye al vigente (decisión 10). */
export async function issueContractInTx(
  tx: Tx,
  ctx: Ctx,
  p: {
    eventId: string
    supersedes: { id: string; folio: string; issuedAtLocal: string } | null
    reason: string | null
  },
): Promise<IssuedRef> {
  issuerId(ctx)
  const issuedAt = new Date()
  const snapshot = contractSnapshotSchema.parse(
    await buildContractSnapshot(
      tx,
      {
        eventId: p.eventId,
        supersedes: p.supersedes
          ? { folio: p.supersedes.folio, issuedAtLocal: p.supersedes.issuedAtLocal }
          : null,
      },
      issuedAt,
    ),
  )
  return issueInTx(tx, ctx, {
    kind: 'CONTRACT',
    eventId: p.eventId,
    paymentId: null,
    snapshot,
    supersedesId: p.supersedes?.id ?? null,
    reason: p.reason,
    issuedAt,
  })
}

export async function issueStatementInTx(tx: Tx, ctx: Ctx, eventId: string): Promise<IssuedRef> {
  issuerId(ctx)
  const issuedAt = new Date()
  const snapshot = statementSnapshotSchema.parse(await buildStatementSnapshot(tx, eventId, issuedAt))
  return issueInTx(tx, ctx, {
    kind: 'STATEMENT',
    eventId,
    paymentId: null,
    snapshot,
    supersedesId: null,
    reason: null,
    issuedAt,
  })
}

/**
 * O-02 (decisión 3 de V4): al quedar CONFIRMED, si `autoIssueContract` está encendido y el evento no
 * tiene contrato original. Bajo el candado del evento: dos confirmaciones no pueden ocurrir, y
 * `original_of` único es la última línea. Decisión 5: aunque el módulo esté apagado.
 */
export async function autoIssueContractInTx(
  tx: Tx,
  ctx: Ctx,
  eventId: string,
): Promise<IssuedRef | null> {
  const settings = await tx.settings.findUniqueOrThrow({
    where: { id: 1 },
    select: { autoIssueContract: true },
  })
  if (!settings.autoIssueContract) return null
  const existing = await tx.issuedDocument.findUnique({
    where: { originalOf: `CONTRACT:${eventId}` },
    select: { id: true },
  })
  if (existing) return null
  return issueContractInTx(tx, ctx, { eventId, supersedes: null, reason: null })
}
```

- [ ] **Step 5: Conectar con las dos confirmaciones**

En `src/usecases/post-payment.ts`:

1. Cambia el import a `import { autoIssueContractInTx, issueReceiptInTx } from './issue-document'`.
2. Justo después de `await issueReceiptInTx(tx, ctx, { eventId, paymentId: payment.id })`, añade:

```ts
  // §3.2 / O-02: el evento acaba de quedar confirmado por anticipo.
  if (confirmed) await autoIssueContractInTx(tx, ctx, eventId)
```

En `src/usecases/confirm-without-deposit.ts`:

1. Importa `import { autoIssueContractInTx } from './issue-document'`.
2. Dentro de `withTx`, después del `audit.record` de `event.confirmWithoutDeposit`, añade:

```ts
    // §3.2 / O-02: confirmar por excepción también solicita el contrato.
    await autoIssueContractInTx(tx, ctx, eventId)
```

- [ ] **Step 6: Ejecutar y comprobar**

Run: `pnpm vitest run --project db tests/db/auto-contract.test.ts tests/db/receipt-issue.test.ts tests/db/register-payment.test.ts tests/db/hold-and-pay.test.ts tests/db/hold-lifecycle.test.ts tests/db/cancel-event.test.ts tests/db/complete-event.test.ts tests/db/ca12-commissions.test.ts`
Expected: PASS. Si una prueba de V3 o V4a falla porque ahora existe un contrato además del recibo (por ejemplo, un `findFirst` por evento), **no** cambies esa prueba sin anotarlo en el informe con la razón.

- [ ] **Step 7: Typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/usecases tests/db/auto-contract.test.ts
git commit -m "feat(documents): contrato automático al confirmar por anticipo o por excepción (O-02)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Contrato manual, versión nueva y estado de cuenta (CA-6)

**Req/CA:** CA-6, §4.3 ("Emitir contrato (primera versión), estado de cuenta" P/A/V; "Emitir nueva versión de contrato (motivo)" P/A en `CONFIRMED`), §5.5 (`document.issue`, `document.reissue` [spec]), decisiones 5, 9, 10, 11, CA-1, CA-23.

**Files:**
- Create: `src/modules/documents/schemas.ts`, `src/usecases/issue-contract.ts`, `src/usecases/issue-statement.ts`
- Modify: `src/usecases/document-access.ts`
- Test: `tests/db/contract-statement.test.ts`

**Interfaces:**
- Consumes: `issueContractInTx`, `issueStatementInTx` (Task 3); `openDocument`, `renderDocument`, `RENDER_ACTOR` (V4a); `idempotencyKeySchema`, `reasonSchema`, `parseInput` de `@/modules/scheduling/schemas`.
- Produces:
  - `issueDocumentSchema`, `reissueContractSchema` y sus tipos `IssueDocumentInput`, `ReissueContractInput`.
  - `issueContract(ctx, eventId, raw: IssueDocumentInput): Promise<IssuedRef & { eventId: string }>`; `reissueContract(ctx, eventId, raw: ReissueContractInput): Promise<IssuedRef & { eventId: string }>`; `issueStatement(ctx, eventId, raw: IssueDocumentInput): Promise<IssuedRef & { eventId: string }>`.
  - `export async function assertDocumentsOn(): Promise<void>` en `document-access.ts`.
  - Errores: `CONTRACT_NOT_ALLOWED_IN_STATE`, `CONTRACT_ALREADY_ISSUED`, `CONTRACT_NOT_ISSUED`, `STATEMENT_NOT_ALLOWED_IN_STATE` (todos 409).

- [ ] **Step 1: Escribir la prueba que falla**

Crea `tests/db/contract-statement.test.ts`:

```ts
import { randomUUID } from 'node:crypto'
import { rm } from 'node:fs/promises'
import path from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { systemCtx } from '@/lib/authz'
import { env } from '@/lib/config'
import { prisma } from '@/lib/db'
import { parseSnapshot } from '@/modules/documents/domain/snapshot'
import { settingsService } from '@/modules/settings/service'
import { openDocument } from '@/usecases/document-access'
import { issueContract, reissueContract } from '@/usecases/issue-contract'
import { issueStatement } from '@/usecases/issue-statement'
import { registerPayment } from '@/usecases/register-payment'
import { registerRefund } from '@/usecases/register-refund'
import { RENDER_ACTOR, renderDocument } from '@/usecases/render-document'
import { reversePayment } from '@/usecases/reverse-payment'
import { voidRefund } from '@/usecases/void-refund'
import {
  adminOf,
  owner,
  resetScheduling,
  seedEvent,
  seedHeldEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'

const sys = systemCtx(RENDER_ACTOR)
const key = () => ({ idempotencyKey: randomUUID() })
const pay = (amount: string) => ({ idempotencyKey: randomUUID(), amount, method: 'CASH' as const })

/** Confirmado por anticipo (4 500.00 de 15 000.00) en su propio salón. */
async function confirmedEvent(venueName = 'Salón Jardín') {
  const venue = await seedVenue({ name: venueName })
  const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() + 3_600_000) })
  const line = await prisma.eventLine.create({
    data: { eventId: event.id, kind: 'BASE', description: 'Renta', unitAmount: 1_500_000n, amount: 1_500_000n },
  })
  await registerPayment(owner, event.id, pay('4500.00'))
  return { venue, event, line }
}

const contractsOf = (eventId: string) =>
  prisma.issuedDocument.findMany({ where: { eventId, kind: 'CONTRACT' }, orderBy: { issuedAt: 'asc' } })

describe('contrato: versión nueva (CA-6)', () => {
  beforeEach(resetScheduling)

  it('lo vivo cambia y el contrato no; la versión nueva sustituye y la anterior se sigue descargando', async () => {
    const { venue, event, line } = await confirmedEvent()
    const [v1] = await contractsOf(event.id)
    await renderDocument(sys, v1!.id)
    const ready = await prisma.issuedDocument.findUniqueOrThrow({ where: { id: v1!.id } })

    // Cambia lo vivo: precio de catálogo y línea del evento.
    const pkg = await prisma.package.create({ data: { name: 'Boda', price: 4_000_000n } })
    await prisma.package.update({ where: { id: pkg.id }, data: { price: 4_500_000n } })
    await prisma.eventLine.update({ where: { id: line.id }, data: { unitAmount: 1_800_000n, amount: 1_800_000n } })

    const after = await prisma.issuedDocument.findUniqueOrThrow({ where: { id: v1!.id } })
    expect(after.dataSnapshot).toEqual(ready.dataSnapshot)
    expect(after.templateVersion).toBe(1)
    // Re-render desde el snapshot: mismo hash (CA-6 + CA-20).
    await rm(path.join(env.FILES_DIR, ready.pdfPath!))
    expect(await openDocument(owner, v1!.id)).toEqual({ kind: 'regenerating' })
    await renderDocument(sys, v1!.id)
    expect((await prisma.issuedDocument.findUniqueOrThrow({ where: { id: v1!.id } })).contentHash).toBe(
      ready.contentHash,
    )

    const input = { ...key(), reason: 'Cambió el precio de la renta' }
    const v2 = await reissueContract(adminOf(venue.id), event.id, input)
    expect(await reissueContract(adminOf(venue.id), event.id, input)).toEqual(v2)
    const row = await prisma.issuedDocument.findUniqueOrThrow({ where: { id: v2.documentId } })
    expect(row).toMatchObject({
      supersedesId: v1!.id,
      reason: 'Cambió el precio de la renta',
      originalOf: null,
      renderStatus: 'PENDING',
    })
    expect(row.folio).not.toBe(v1!.folio)
    const snapshot = parseSnapshot(row.dataSnapshot)
    const v1Snapshot = parseSnapshot(ready.dataSnapshot)
    expect(snapshot).toMatchObject({
      kind: 'CONTRACT',
      supersedes: { folio: v1!.folio, issuedAtLocal: v1Snapshot.issuedAtLocal },
    })
    expect(snapshot.balance.contracted).toBe('1800000')
    expect(await contractsOf(event.id)).toHaveLength(2)

    // v1 sigue descargable.
    const download = await openDocument(owner, v1!.id)
    expect(download.kind).toBe('file')

    // Una tercera versión sustituye a la vigente (v2), no a la original.
    const v3 = await reissueContract(owner, event.id, { ...key(), reason: 'Cambió el horario' })
    expect(
      (await prisma.issuedDocument.findUniqueOrThrow({ where: { id: v3.documentId } })).supersedesId,
    ).toBe(v2.documentId)
  })

  it('solo P/A, solo confirmado, con motivo y con contrato previo', async () => {
    const { venue, event } = await confirmedEvent()
    await expect(
      reissueContract(sellerOf(venue.id), event.id, { ...key(), reason: 'No puedo' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(reissueContract(owner, event.id, { ...key(), reason: '' })).rejects.toMatchObject({
      code: 'VALIDATION',
    })
    await prisma.event.update({ where: { id: event.id }, data: { status: 'COMPLETED' } })
    await expect(
      reissueContract(owner, event.id, { ...key(), reason: 'Ya pasó el evento' }),
    ).rejects.toMatchObject({ code: 'CONTRACT_NOT_ALLOWED_IN_STATE' })

    await settingsService.updateSettings(owner, { autoIssueContract: false })
    const other = await confirmedEvent('Salón Terraza')
    await expect(
      reissueContract(owner, other.event.id, { ...key(), reason: 'Sin contrato aún' }),
    ).rejects.toMatchObject({ code: 'CONTRACT_NOT_ISSUED' })
  })
})

describe('contrato manual si falta (§4.3)', () => {
  beforeEach(resetScheduling)

  it('V lo emite en confirmado sin contrato; una sola vez; también en realizado', async () => {
    await settingsService.updateSettings(owner, { autoIssueContract: false })
    const { venue, event } = await confirmedEvent()
    expect(await contractsOf(event.id)).toHaveLength(0)
    const input = key()
    const first = await issueContract(sellerOf(venue.id), event.id, input)
    expect(await issueContract(sellerOf(venue.id), event.id, input)).toEqual(first)
    expect(first.folio).toMatch(/^C-\d{6}$/)
    await expect(issueContract(owner, event.id, key())).rejects.toMatchObject({
      code: 'CONTRACT_ALREADY_ISSUED',
    })

    const done = await confirmedEvent('Salón Terraza')
    await prisma.event.update({ where: { id: done.event.id }, data: { status: 'COMPLETED' } })
    await expect(issueContract(owner, done.event.id, key())).resolves.toMatchObject({
      eventId: done.event.id,
    })
  })

  it('en apartado no se emite', async () => {
    const venue = await seedVenue()
    const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() + 3_600_000) })
    await expect(issueContract(owner, event.id, key())).rejects.toMatchObject({
      code: 'CONTRACT_NOT_ALLOWED_IN_STATE',
    })
  })
})

describe('estado de cuenta (decisión 11)', () => {
  beforeEach(resetScheduling)

  it('movimientos con anulaciones; Σ = cobrado; misma clave, mismo documento', async () => {
    const { venue, event } = await confirmedEvent()
    const second = await registerPayment(owner, event.id, pay('1000.00'))
    await reversePayment(owner, second.paymentId, { ...key(), reason: 'Capturado dos veces' })
    const first = await prisma.payment.findFirstOrThrow({ where: { eventId: event.id, status: 'POSTED' } })
    const refund = await registerRefund(owner, first.id, {
      ...key(),
      amount: '500.00',
      method: 'CASH',
      reason: 'Ajuste',
    })
    await voidRefund(owner, refund.refundId, { ...key(), reason: 'No se entregó' })
    await registerRefund(owner, first.id, { ...key(), amount: '200.00', method: 'CASH', reason: 'Ajuste' })

    const input = key()
    const statement = await issueStatement(sellerOf(venue.id), event.id, input)
    expect(await issueStatement(sellerOf(venue.id), event.id, input)).toEqual(statement)
    expect(statement.folio).toMatch(/^E-\d{6}$/)
    const row = await prisma.issuedDocument.findUniqueOrThrow({ where: { id: statement.documentId } })
    expect(row).toMatchObject({ kind: 'STATEMENT', originalOf: null, supersedesId: null })
    const snapshot = parseSnapshot(row.dataSnapshot)
    expect(snapshot.kind).toBe('STATEMENT')
    if (snapshot.kind !== 'STATEMENT') return
    expect(snapshot.movements.map((m) => m.concept)).toEqual([
      'Abono · Efectivo',
      'Abono · Efectivo',
      'Abono anulado',
      'Devolución',
      'Devolución anulada',
      'Devolución',
    ])
    const sum = snapshot.movements.reduce((total, m) => total + BigInt(m.amount), 0n)
    expect(sum).toBe(430_000n)
    expect(snapshot.balance.collected).toBe('430000')

    const another = await issueStatement(owner, event.id, key())
    expect(another.folio).not.toBe(statement.folio)
  })

  it('en cotizado sale sin movimientos; en borrador no se emite', async () => {
    const venue = await seedVenue()
    const quoted = await seedEvent(venue.id, { status: 'QUOTED' })
    const doc = await issueStatement(owner, quoted.id, key())
    const snapshot = parseSnapshot(
      (await prisma.issuedDocument.findUniqueOrThrow({ where: { id: doc.documentId } })).dataSnapshot,
    )
    expect(snapshot.kind === 'STATEMENT' && snapshot.movements).toEqual([])
    const draft = await seedEvent(venue.id, { eventDate: '2030-04-01' })
    await expect(issueStatement(owner, draft.id, key())).rejects.toMatchObject({
      code: 'STATEMENT_NOT_ALLOWED_IN_STATE',
    })
  })
})

describe('alcance, sistema y módulo apagado (CA-1, CA-23, decisión 5)', () => {
  beforeEach(resetScheduling)

  it('fuera de alcance, actor de sistema o módulo apagado → Forbidden', async () => {
    const a = await confirmedEvent('Salón A')
    const b = await confirmedEvent('Salón B')
    const sellerA = sellerOf(a.venue.id)
    await expect(issueStatement(sellerA, b.event.id, key())).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(issueContract(sellerA, b.event.id, key())).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(
      reissueContract(adminOf(a.venue.id), b.event.id, { ...key(), reason: 'Fuera de alcance' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(issueStatement(systemCtx('worker:prueba'), a.event.id, key())).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })

    await prisma.settings.update({
      where: { id: 1 },
      data: { enabledModules: { commissions: true, expenses: true, notifications: true, documents: false } },
    })
    await expect(issueStatement(owner, a.event.id, key())).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(
      reissueContract(owner, a.event.id, { ...key(), reason: 'Módulo apagado' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })
})
```

- [ ] **Step 2: Ejecutar y comprobar que falla**

Run: `pnpm vitest run --project db tests/db/contract-statement.test.ts`
Expected: FAIL — no existen `@/usecases/issue-contract` ni `@/usecases/issue-statement`.

- [ ] **Step 3: Esquemas y exportar la comprobación del módulo**

Crea `src/modules/documents/schemas.ts`:

```ts
import { z } from 'zod'
import { idempotencyKeySchema, reasonSchema } from '@/modules/scheduling/schemas'

/** Contrato si falta y estado de cuenta: solo la clave del formulario (§5.5). */
export const issueDocumentSchema = z.object({ idempotencyKey: idempotencyKeySchema })
export type IssueDocumentInput = z.input<typeof issueDocumentSchema>

/** Versión nueva del contrato: P/A con motivo (§4.3). */
export const reissueContractSchema = z.object({
  idempotencyKey: idempotencyKeySchema,
  reason: reasonSchema,
})
export type ReissueContractInput = z.input<typeof reissueContractSchema>
```

En `src/usecases/document-access.ts`, cambia `async function assertDocumentsOn()` por `export async function assertDocumentsOn()`.

- [ ] **Step 4: Casos de uso**

Crea `src/usecases/issue-contract.ts`:

```ts
import { actorId, authorize, type Ctx } from '@/lib/authz'
import { withTx, type Tx } from '@/lib/db'
import { ConflictError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { parseSnapshot } from '@/modules/documents/domain/snapshot'
import {
  issueDocumentSchema,
  reissueContractSchema,
  type IssueDocumentInput,
  type ReissueContractInput,
} from '@/modules/documents/schemas'
import { lockEventInScope } from '@/modules/events/lock'
import { parseInput } from '@/modules/scheduling/schemas'
import { assertDocumentsOn } from './document-access'
import { issueContractInTx, type IssuedRef } from './issue-document'

const notAllowed = (message: string) => new ConflictError('CONTRACT_NOT_ALLOWED_IN_STATE', message)

/** El contrato vigente: el último de la cadena, el que ningún otro sustituye. */
async function currentContract(tx: Tx, eventId: string) {
  return tx.issuedDocument.findFirst({
    where: { eventId, kind: 'CONTRACT', supersededBy: { is: null } },
    select: { id: true, folio: true, dataSnapshot: true },
  })
}

/** §4.3: P, A, V emiten la primera versión si falta, en confirmado o realizado. */
export async function issueContract(
  ctx: Ctx,
  eventId: string,
  raw: IssueDocumentInput,
): Promise<IssuedRef & { eventId: string }> {
  authorize(ctx, 'document.issue')
  const input = parseInput(issueDocumentSchema, raw)
  await assertDocumentsOn()
  return withTx(async (tx) => {
    const locked = await lockEventInScope(tx, ctx, eventId)
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'document.issue',
        key: input.idempotencyKey,
        actorId: actorId(ctx),
        request: { eventId, kind: 'CONTRACT' },
      },
      async () => {
        if (locked.status !== 'CONFIRMED' && locked.status !== 'COMPLETED') {
          throw notAllowed('El contrato se emite cuando el evento está confirmado o realizado')
        }
        const existing = await tx.issuedDocument.findUnique({
          where: { originalOf: `CONTRACT:${eventId}` },
          select: { id: true },
        })
        if (existing) {
          throw new ConflictError(
            'CONTRACT_ALREADY_ISSUED',
            'Este evento ya tiene contrato. Para cambiarlo, emite una nueva versión.',
          )
        }
        return { ...(await issueContractInTx(tx, ctx, { eventId, supersedes: null, reason: null })), eventId }
      },
    )
    return data
  })
}

/** §4.3 / CA-6: P/A, solo en confirmado, con motivo. Sustituye al vigente con folio nuevo. */
export async function reissueContract(
  ctx: Ctx,
  eventId: string,
  raw: ReissueContractInput,
): Promise<IssuedRef & { eventId: string }> {
  authorize(ctx, 'document.reissue')
  const input = parseInput(reissueContractSchema, raw)
  await assertDocumentsOn()
  return withTx(async (tx) => {
    const locked = await lockEventInScope(tx, ctx, eventId)
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'document.reissue',
        key: input.idempotencyKey,
        actorId: actorId(ctx),
        request: { eventId, reason: input.reason },
      },
      async () => {
        if (locked.status !== 'CONFIRMED') {
          throw notAllowed('Una nueva versión del contrato solo se emite con el evento confirmado')
        }
        const current = await currentContract(tx, eventId)
        if (!current) {
          throw new ConflictError('CONTRACT_NOT_ISSUED', 'Este evento aún no tiene contrato. Emítelo primero.')
        }
        const ref = await issueContractInTx(tx, ctx, {
          eventId,
          supersedes: {
            id: current.id,
            folio: current.folio,
            issuedAtLocal: parseSnapshot(current.dataSnapshot).issuedAtLocal,
          },
          reason: input.reason,
        })
        return { ...ref, eventId }
      },
    )
    return data
  })
}
```

Crea `src/usecases/issue-statement.ts`:

```ts
import { actorId, authorize, type Ctx } from '@/lib/authz'
import { withTx } from '@/lib/db'
import { ConflictError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { issueDocumentSchema, type IssueDocumentInput } from '@/modules/documents/schemas'
import { lockEventInScope } from '@/modules/events/lock'
import { parseInput } from '@/modules/scheduling/schemas'
import { assertDocumentsOn } from './document-access'
import { issueStatementInTx, type IssuedRef } from './issue-document'

/** §8.2 / decisión 11 de V4: un documento nuevo por solicitud; la misma clave devuelve el mismo. */
export async function issueStatement(
  ctx: Ctx,
  eventId: string,
  raw: IssueDocumentInput,
): Promise<IssuedRef & { eventId: string }> {
  authorize(ctx, 'document.issue')
  const input = parseInput(issueDocumentSchema, raw)
  await assertDocumentsOn()
  return withTx(async (tx) => {
    const locked = await lockEventInScope(tx, ctx, eventId)
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'document.issue',
        key: input.idempotencyKey,
        actorId: actorId(ctx),
        request: { eventId, kind: 'STATEMENT' },
      },
      async () => {
        if (locked.status === 'DRAFT') {
          throw new ConflictError(
            'STATEMENT_NOT_ALLOWED_IN_STATE',
            'Agrega el precio del evento antes de emitir el estado de cuenta',
          )
        }
        return { ...(await issueStatementInTx(tx, ctx, eventId)), eventId }
      },
    )
    return data
  })
}
```

- [ ] **Step 5: Ejecutar y comprobar**

Run: `pnpm vitest run --project db tests/db/contract-statement.test.ts tests/db/document-access.test.ts tests/db/auto-contract.test.ts`
Expected: PASS.

- [ ] **Step 6: Typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add src/modules/documents/schemas.ts src/usecases tests/db/contract-statement.test.ts
git commit -m "feat(documents): contrato si falta, versión nueva con motivo y estado de cuenta (CA-6)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Pestaña Documentos del Detalle

**Req/CA:** §7.2 Detalle (pestaña Documentos), alcance "Pantallas" V4b, §4.3 (quién ve cada botón), decisión 5 (pestaña oculta con el módulo apagado), decisión 6 (Compartir), CA-1, D-25.

**Files:**
- Modify: `src/modules/documents/queries.ts`, `tests/db/documents-queries.test.ts`, `src/app/(app)/eventos/[id]/{receipt-chip.tsx,actions.ts,event-detail-view.tsx,page.tsx}`
- Create: `src/app/(app)/eventos/[id]/document-actions.tsx`, `src/app/(app)/eventos/[id]/documents-tab.tsx`

**Interfaces:**
- Consumes: `issueContract`, `reissueContract`, `issueStatement` (Task 4); `ReceiptChip`, `DocumentsView`, `shareDocument`, `useRefreshWhile`, `retryRenderAction` (V4a); `useSubmit`, `FormError`, `fieldClass`, `primaryButton` de `./scheduling-actions`.
- Produces:
  - `documentsQueries.forEvent(ctx, eventId): Promise<DocumentRow[]>` con `DocumentRow = { id: string; kind: DocumentKind; folio: string; renderStatus: RenderStatusName; issuedAt: Date; reason: string | null; supersededByFolio: string | null; paymentId: string | null }`.
  - `DocumentActions({ eventId, documentId, filename, status, shareText, phone })`.
  - `DocumentView = { id: string; kind: 'CONTRACT' | 'RECEIPT' | 'STATEMENT'; folio: string; status: RenderStatusName; issuedLabel: string; reason: string | null; supersededByFolio: string | null; version: number | null }`; `DocumentsTabView = { rows: DocumentView[]; canIssueContract: boolean; canReissueContract: boolean; canIssueStatement: boolean; autoIssueContract: boolean; currentContractFolio: string | null }`.
  - `issueContractAction`, `reissueContractAction`, `issueStatementAction` (`(eventId: string, fd: FormData) => Promise<Result<{ documentId: string; folio: string }>>`).

- [ ] **Step 1: Escribir la prueba que falla (consulta)**

En `tests/db/documents-queries.test.ts` (de V4a), importa `{ randomUUID } from 'node:crypto'`, `{ adminOf }` y `{ reissueContract } from '@/usecases/issue-contract'`, `{ registerPayment } from '@/usecases/register-payment'`, `{ prisma } from '@/lib/db'`, y añade:

```ts
describe('documentos del evento (§7.2)', () => {
  beforeEach(resetScheduling)

  it('lista la cadena de contratos con quién sustituye a quién, más recibos', async () => {
    const { venue, event } = await seedPaidReceipt()
    await registerPayment(owner, event.id, {
      idempotencyKey: randomUUID(),
      amount: '3500.00',
      method: 'CASH',
    })
    const v2 = await reissueContract(adminOf(venue.id), event.id, {
      idempotencyKey: randomUUID(),
      reason: 'Cambió el horario',
    })
    const rows = await documentsQueries.forEvent(owner, event.id)
    const contracts = rows.filter((r) => r.kind === 'CONTRACT')
    expect(contracts).toHaveLength(2)
    expect(contracts[0]?.supersededByFolio).toBe(v2.folio)
    expect(contracts[1]).toMatchObject({ folio: v2.folio, supersededByFolio: null, reason: 'Cambió el horario' })
    expect(rows.filter((r) => r.kind === 'RECEIPT')).toHaveLength(2)
    expect(rows.every((r, i) => i === 0 || r.issuedAt >= rows[i - 1]!.issuedAt)).toBe(true)
  })

  it('fuera de alcance no revela nada', async () => {
    const a = await seedPaidReceipt({ venueName: 'Salón A' })
    const b = await seedPaidReceipt({ venueName: 'Salón B' })
    await expect(documentsQueries.forEvent(sellerOf(a.venue.id), b.event.id)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
  })
})
```

(`seedPaidReceipt` abona 1 000.00 de 15 000.00; el segundo abono de 3 500.00 completa el anticipo y emite el contrato automático.)

Run: `pnpm vitest run --project db tests/db/documents-queries.test.ts`
Expected: FAIL — `forEvent` no existe.

- [ ] **Step 2: Consulta**

En `src/modules/documents/queries.ts`, importa `type { DocumentKind } from '@/generated/prisma/enums'` y añade:

```ts
export type DocumentRow = {
  id: string
  kind: DocumentKind
  folio: string
  renderStatus: RenderStatusName
  issuedAt: Date
  reason: string | null
  supersededByFolio: string | null
  paymentId: string | null
}
```

y dentro de `documentsQueries`:

```ts
  /** Pestaña Documentos: todo lo emitido del evento, en orden de emisión, con alcance (CA-1). */
  async forEvent(ctx: Ctx, eventId: string): Promise<DocumentRow[]> {
    authorize(ctx, 'venue.read')
    const event = await prisma.event.findUnique({ where: { id: eventId }, select: { venueId: true } })
    if (!event) throw new NotFoundError('Evento')
    authorize(ctx, 'venue.read', event.venueId)
    const rows = await prisma.issuedDocument.findMany({
      where: { eventId },
      orderBy: [{ issuedAt: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        kind: true,
        folio: true,
        renderStatus: true,
        issuedAt: true,
        reason: true,
        paymentId: true,
        supersededBy: { select: { folio: true } },
      },
    })
    return rows.map(({ supersededBy, ...r }) => ({ ...r, supersededByFolio: supersededBy?.folio ?? null }))
  },
```

Run: `pnpm vitest run --project db tests/db/documents-queries.test.ts`
Expected: PASS.

- [ ] **Step 3: Acciones de servidor**

En `src/app/(app)/eventos/[id]/actions.ts`, importa `issueContract`, `reissueContract` de `@/usecases/issue-contract` e `issueStatement` de `@/usecases/issue-statement`, y añade:

```ts
export async function issueContractAction(
  eventId: string,
  fd: FormData,
): Promise<Result<{ documentId: string; folio: string }>> {
  try {
    const ctx = await requireCtx()
    const result = await issueContract(ctx, eventId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
    })
    revalidateEvent(result.eventId)
    return ok({ documentId: result.documentId, folio: result.folio })
  } catch (e) {
    return formError(e)
  }
}

export async function reissueContractAction(
  eventId: string,
  fd: FormData,
): Promise<Result<{ documentId: string; folio: string }>> {
  try {
    const ctx = await requireCtx()
    const result = await reissueContract(ctx, eventId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
      reason: String(fd.get('reason') ?? ''),
    })
    revalidateEvent(result.eventId)
    return ok({ documentId: result.documentId, folio: result.folio })
  } catch (e) {
    return formError(e)
  }
}

export async function issueStatementAction(
  eventId: string,
  fd: FormData,
): Promise<Result<{ documentId: string; folio: string }>> {
  try {
    const ctx = await requireCtx()
    const result = await issueStatement(ctx, eventId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
    })
    revalidateEvent(result.eventId)
    return ok({ documentId: result.documentId, folio: result.folio })
  } catch (e) {
    return formError(e)
  }
}
```

- [ ] **Step 4: Acciones de un documento (extraídas del recibo)**

Crea `src/app/(app)/eventos/[id]/document-actions.tsx`:

```tsx
'use client'

import { useState } from 'react'
import { receiptStatusText, type RenderStatusName } from '@/modules/documents/domain/labels'
import { retryRenderAction } from './actions'
import { shareDocument } from './share-document'

const actionButton = 'inline-flex min-h-11 items-center border border-border px-3.5'

/** Estado técnico, Descargar, Compartir y Reintentar de cualquier documento (§7.2, §4.3). */
export function DocumentActions({
  eventId,
  documentId,
  filename,
  status,
  shareText,
  phone,
}: {
  eventId: string
  documentId: string
  filename: string
  status: RenderStatusName
  shareText: string
  phone: string | null
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const url = `/api/documents/${documentId}`
  const statusText = receiptStatusText(status)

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
      const result = await retryRenderAction(eventId, documentId)
      if (!result.ok) setError(result.error.message)
    } catch {
      setError('No se pudo reintentar. Revisa tu conexión.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {statusText ? <p className="text-sm text-muted-foreground">{statusText}</p> : null}
      <div className="flex flex-wrap gap-2">
        {status === 'READY' ? (
          <>
            <a href={url} target="_blank" rel="noopener" className={actionButton}>
              Descargar
            </a>
            <button type="button" className={actionButton} onClick={share} disabled={busy}>
              {busy ? 'Preparando…' : 'Compartir'}
            </button>
          </>
        ) : null}
        {status === 'FAILED' ? (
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
    </>
  )
}
```

Reemplaza el cuerpo de `ReceiptChip` en `src/app/(app)/eventos/[id]/receipt-chip.tsx` para que use `DocumentActions` (mismo marcado visible que V4a; los textos de las pruebas de V4a no cambian):

```tsx
'use client'

import { formatShortDate } from '@/lib/calendar-format'
import type { LocalDate } from '@/lib/time'
import type { RenderStatusName } from '@/modules/documents/domain/labels'
import { DocumentActions } from './document-actions'

export type ReceiptView = { id: string; folio: string; status: RenderStatusName }
export type DocumentsView = { enabled: boolean; companyName: string; customerPhone: string | null }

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
  const heading = reversedOn
    ? `Recibo de pago anulado el ${formatShortDate(reversedOn as LocalDate)} · ${receipt.folio}`
    : `Recibo ${receipt.folio}`
  return (
    <div className="mt-2 grid gap-1 border-l-2 border-border pl-3">
      <p className="text-sm font-semibold" style={{ overflowWrap: 'anywhere' }}>
        {heading}
      </p>
      <DocumentActions
        eventId={eventId}
        documentId={receipt.id}
        filename={`Recibo ${receipt.folio}.pdf`}
        status={receipt.status}
        shareText={shareText}
        phone={phone}
      />
    </div>
  )
}
```

- [ ] **Step 5: Pestaña Documentos**

Crea `src/app/(app)/eventos/[id]/documents-tab.tsx`:

```tsx
'use client'

import { useState } from 'react'
import { shareText } from '@/modules/documents/domain/share'
import type { RenderStatusName } from '@/modules/documents/domain/labels'
import { issueContractAction, issueStatementAction, reissueContractAction } from './actions'
import { DocumentActions } from './document-actions'
import type { DocumentsView } from './receipt-chip'
import { FormError, fieldClass, primaryButton, useSubmit } from './scheduling-actions'
import { useRefreshWhile } from './use-refresh-while'

export type DocumentView = {
  id: string
  kind: 'CONTRACT' | 'RECEIPT' | 'STATEMENT'
  folio: string
  status: RenderStatusName
  issuedLabel: string
  reason: string | null
  supersededByFolio: string | null
  version: number | null
}

export type DocumentsTabView = {
  rows: DocumentView[]
  canIssueContract: boolean
  canReissueContract: boolean
  canIssueStatement: boolean
  autoIssueContract: boolean
  currentContractFolio: string | null
}

const TITLE = { CONTRACT: 'Contrato', RECEIPT: 'Recibo', STATEMENT: 'Estado de cuenta' } as const
const secondaryButton = 'inline-flex min-h-11 w-fit items-center border border-border px-3.5'

function DocumentItem({
  eventId,
  doc,
  share,
}: {
  eventId: string
  doc: DocumentView
  share: DocumentsView
}) {
  const heading =
    doc.kind === 'CONTRACT' && doc.version !== null
      ? `Contrato ${doc.folio} · versión ${doc.version}`
      : `${TITLE[doc.kind]} ${doc.folio}`
  return (
    <li className="grid gap-1 border-t border-border py-3">
      <p className="font-semibold" style={{ overflowWrap: 'anywhere' }}>
        {heading}
      </p>
      <p className="text-sm text-muted-foreground">Emitido el {doc.issuedLabel}</p>
      {doc.reason ? (
        <p className="text-sm" style={{ overflowWrap: 'anywhere' }}>
          Motivo: {doc.reason}
        </p>
      ) : null}
      {doc.supersededByFolio ? (
        <p className="text-sm font-semibold">Sustituido por {doc.supersededByFolio}</p>
      ) : null}
      <DocumentActions
        eventId={eventId}
        documentId={doc.id}
        filename={`${TITLE[doc.kind]} ${doc.folio}.pdf`}
        status={doc.status}
        shareText={shareText(doc.kind, doc.folio, share.companyName)}
        phone={share.customerPhone}
      />
    </li>
  )
}

function IssueContractForm({ eventId }: { eventId: string }) {
  const { onSubmit, pending, error } = useSubmit((fd) => issueContractAction(eventId, fd), {
    idempotent: true,
  })
  return (
    <form onSubmit={onSubmit} className="mt-2 grid gap-2">
      <FormError message={error} />
      <button type="submit" className={primaryButton} disabled={pending}>
        {pending ? 'Emitiendo…' : 'Emitir contrato'}
      </button>
    </form>
  )
}

function ReissueContractForm({ eventId, currentFolio }: { eventId: string; currentFolio: string }) {
  const [open, setOpen] = useState(false)
  const { onSubmit, pending, error } = useSubmit((fd) => reissueContractAction(eventId, fd), {
    idempotent: true,
    onSuccess: () => setOpen(false),
  })
  if (!open) {
    return (
      <button type="button" className={secondaryButton} onClick={() => setOpen(true)}>
        Nueva versión
      </button>
    )
  }
  return (
    <form onSubmit={onSubmit} className="mt-2 grid max-w-md gap-2 border border-border p-3">
      <p className="font-semibold">Nueva versión del contrato</p>
      <p className="text-sm">
        El contrato {currentFolio} queda sustituido; el nuevo tendrá folio nuevo. Los dos se siguen
        pudiendo descargar.
      </p>
      <label className="grid gap-1">
        <span>Motivo de la nueva versión</span>
        <input name="reason" required minLength={3} maxLength={500} className={fieldClass} />
      </label>
      <FormError message={error} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={primaryButton} disabled={pending}>
          {pending ? 'Emitiendo…' : 'Emitir nueva versión'}
        </button>
        <button type="button" className="min-h-11 px-3" onClick={() => setOpen(false)}>
          No emitir
        </button>
      </div>
    </form>
  )
}

function IssueStatementForm({ eventId }: { eventId: string }) {
  const { onSubmit, pending, error } = useSubmit((fd) => issueStatementAction(eventId, fd), {
    idempotent: true,
  })
  return (
    <form onSubmit={onSubmit} className="mt-2 grid gap-2">
      <FormError message={error} />
      <button type="submit" className={secondaryButton} disabled={pending}>
        {pending ? 'Generando…' : 'Generar estado de cuenta'}
      </button>
    </form>
  )
}

/** §7.2: contrato (vigente y versiones), estados de cuenta y recibos del evento. */
export function DocumentsTab({
  eventId,
  view,
  share,
}: {
  eventId: string
  view: DocumentsTabView
  share: DocumentsView
}) {
  const contracts = view.rows.filter((d) => d.kind === 'CONTRACT')
  const current = contracts.find((d) => d.supersededByFolio === null) ?? null
  const previous = contracts.filter((d) => d.supersededByFolio !== null).reverse()
  const statements = view.rows.filter((d) => d.kind === 'STATEMENT').reverse()
  const receipts = view.rows.filter((d) => d.kind === 'RECEIPT')
  const waiting = view.rows.some((d) => d.status === 'PENDING' || d.status === 'MISSING')
  const { timedOut, refresh } = useRefreshWhile(waiting)

  return (
    <div className="grid gap-6">
      {view.rows.length === 0 ? (
        <p className="text-muted-foreground">
          {view.autoIssueContract
            ? 'Aún no hay documentos. El contrato se emite al confirmar el evento.'
            : 'Aún no hay documentos. Con el evento confirmado, usa Emitir contrato.'}
        </p>
      ) : null}
      {timedOut ? (
        <p className="text-sm">
          Un documento tarda más de lo normal.{' '}
          <button type="button" className="min-h-11 px-2 underline" onClick={refresh}>
            Actualizar
          </button>
        </p>
      ) : null}

      <section>
        <h2 className="text-sm font-semibold">Contrato</h2>
        {current ? (
          <ul>
            <DocumentItem eventId={eventId} doc={current} share={share} />
          </ul>
        ) : (
          <p className="mt-1 text-sm text-muted-foreground">Sin contrato.</p>
        )}
        {view.canIssueContract ? <IssueContractForm eventId={eventId} /> : null}
        {view.canReissueContract && view.currentContractFolio ? (
          <div className="mt-2">
            <ReissueContractForm eventId={eventId} currentFolio={view.currentContractFolio} />
          </div>
        ) : null}
        {previous.length > 0 ? (
          <details className="mt-2">
            <summary className="min-h-11 cursor-pointer py-2">
              Versiones anteriores ({previous.length})
            </summary>
            <ul>
              {previous.map((doc) => (
                <DocumentItem key={doc.id} eventId={eventId} doc={doc} share={share} />
              ))}
            </ul>
          </details>
        ) : null}
      </section>

      <section>
        <h2 className="text-sm font-semibold">Estados de cuenta</h2>
        {statements.length > 0 ? (
          <ul>
            {statements.map((doc) => (
              <DocumentItem key={doc.id} eventId={eventId} doc={doc} share={share} />
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-sm text-muted-foreground">Sin estados de cuenta.</p>
        )}
        {view.canIssueStatement ? <IssueStatementForm eventId={eventId} /> : null}
      </section>

      <section>
        <h2 className="text-sm font-semibold">Recibos</h2>
        {receipts.length > 0 ? (
          <ul>
            {receipts.map((doc) => (
              <DocumentItem key={doc.id} eventId={eventId} doc={doc} share={share} />
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-sm text-muted-foreground">Sin recibos.</p>
        )}
      </section>
    </div>
  )
}
```

- [ ] **Step 6: Detalle y página**

En `src/app/(app)/eventos/[id]/event-detail-view.tsx`:

1. Importa `{ DocumentsTab, type DocumentsTabView } from './documents-tab'`.
2. Añade a las props de `EventDetailView` `documentsTab: DocumentsTabView` (junto a `documents` de V4a).
3. Al principio del componente, `const visibleTabs = documents.enabled ? TABS : TABS.filter((t) => t.id !== 'documentos')`, y cambia `TABS.map(` por `visibleTabs.map(` en la barra de pestañas.
4. Reemplaza `{tab === 'documentos' ? <Soon /> : null}` por:

```tsx
        {tab === 'documentos' && documents.enabled ? (
          <DocumentsTab eventId={event.id} view={documentsTab} share={documents} />
        ) : null}
```

5. Borra la función `Soon` (ya no se usa).

En `src/app/(app)/eventos/[id]/page.tsx`:

1. Importa `type { DocumentView } from './documents-tab'`.
2. Añade `settingsQueries.getSettings(ctx)` al segundo `Promise.all` (como `settings`) y, después de los recibos de V4a:

```ts
  const documentRows = modules.documents ? await documentsQueries.forEvent(ctx, event.id) : []
  const contractRows = documentRows.filter((d) => d.kind === 'CONTRACT')
  const currentContract = contractRows.find((d) => d.supersededByFolio === null) ?? null
  const documentViews: DocumentView[] = documentRows.map((d) => ({
    id: d.id,
    kind: d.kind,
    folio: d.folio,
    status: d.renderStatus,
    issuedLabel: formatInstant(d.issuedAt, event.timeZone),
    reason: d.reason,
    supersededByFolio: d.supersededByFolio,
    version: d.kind === 'CONTRACT' ? contractRows.findIndex((c) => c.id === d.id) + 1 : null,
  }))
```

3. Pasa a `EventDetailView`:

```tsx
        documentsTab={{
          rows: documentViews,
          canIssueContract:
            can(ctx, 'document.issue') &&
            (event.status === 'CONFIRMED' || event.status === 'COMPLETED') &&
            contractRows.length === 0,
          canReissueContract:
            can(ctx, 'document.reissue') && event.status === 'CONFIRMED' && currentContract !== null,
          canIssueStatement: can(ctx, 'document.issue') && event.status !== 'DRAFT',
          autoIssueContract: settings.autoIssueContract,
          currentContractFolio: currentContract?.folio ?? null,
        }}
```

- [ ] **Step 7: Typecheck, lint, build y pruebas**

Run: `pnpm typecheck && pnpm lint && pnpm build && pnpm test && pnpm vitest run --project db tests/db/documents-queries.test.ts`
Expected: exit 0 y PASS. Comprueba que `src/app` sigue sin react-pdf: `! grep -rn "@react-pdf/renderer\|modules/documents/render\|modules/documents/layouts" src/app`.

- [ ] **Step 8: Commit**

```bash
git add src/modules/documents/queries.ts tests/db/documents-queries.test.ts "src/app/(app)/eventos/[id]"
git commit -m "feat(eventos): pestaña Documentos con contrato, versiones, estados de cuenta y recibos

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Interruptor del contrato automático en Configuración

**Req/CA:** decisión 3 (P apaga el contrato automático), §4.3 (configurar políticas: solo P), alcance "Pantallas" V4b (sección "Documentos" en Empresa).

**Files:**
- Create: `src/app/(app)/(v0)/configuracion/empresa/document-settings-form.tsx`
- Modify: `src/app/(app)/(v0)/configuracion/empresa/{page.tsx,actions.ts}`

**Interfaces:**
- Consumes: `settingsService.updateSettings(ctx, { autoIssueContract })` y `settingsQueries.getSettings(ctx)` (existentes; probados en la Task 3).
- Produces: `updateDocumentSettingsAction(prev, fd): Promise<Result<null>>`; formulario con la casilla "Emitir el contrato automáticamente al confirmar".

- [ ] **Step 1: Acción**

En `src/app/(app)/(v0)/configuracion/empresa/actions.ts`, añade:

```ts
/** Decisión 3 de V4: el propietario enciende o apaga el contrato automático (O-02). */
export async function updateDocumentSettingsAction(
  _prev: Result<null> | null,
  fd: FormData,
): Promise<Result<null>> {
  try {
    const ctx = await requireCtx()
    await settingsService.updateSettings(ctx, {
      autoIssueContract: fd.get('autoIssueContract') === 'on',
    })
    revalidatePath('/configuracion/empresa')
    return ok(null)
  } catch (e) {
    return formError(e)
  }
}
```

- [ ] **Step 2: Formulario**

Crea `src/app/(app)/(v0)/configuracion/empresa/document-settings-form.tsx`:

```tsx
'use client'

import { useActionState } from 'react'
import { Button } from '@/components/ui/button'
import { FormMessage } from '@/components/form-message'
import { updateDocumentSettingsAction } from './actions'

export function DocumentSettingsForm({ autoIssueContract }: { autoIssueContract: boolean }) {
  const [state, action, pending] = useActionState(updateDocumentSettingsAction, null)
  return (
    <form action={action} className="grid gap-3">
      <h2 className="text-lg font-semibold">Documentos</h2>
      <label className="flex min-h-11 items-center gap-3">
        <input
          type="checkbox"
          name="autoIssueContract"
          defaultChecked={autoIssueContract}
          className="size-6"
        />
        <span>Emitir el contrato automáticamente al confirmar</span>
      </label>
      <p className="text-sm text-muted-foreground">
        Si lo apagas, el contrato se emite desde la pestaña Documentos de cada evento confirmado.
      </p>
      <FormMessage state={state} />
      <Button type="submit" disabled={pending} className="h-11">
        {pending ? 'Guardando…' : 'Guardar'}
      </Button>
    </form>
  )
}
```

- [ ] **Step 3: Página**

En `src/app/(app)/(v0)/configuracion/empresa/page.tsx`, dentro de `CompanySettings`:

1. Lee también `const settings = await settingsQueries.getSettings(ctx)`.
2. Después de `<CompanyForm … />`, añade `<DocumentSettingsForm autoIssueContract={settings.autoIssueContract} />` (importado de `./document-settings-form`).

- [ ] **Step 4: Typecheck, lint, build y commit**

Run: `pnpm typecheck && pnpm lint && pnpm build`
Expected: exit 0. El recorrido de esta pantalla lo cubren el e2e de la Task 7 y la revisión de la Task 8.

```bash
git add "src/app/(app)/(v0)/configuracion/empresa"
git commit -m "feat(configuracion): interruptor del contrato automático al confirmar (O-02)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: E2E del recorrido hasta el contrato descargado (CA-11, tramo)

**Req/CA:** CA-11 (tramo "apartar → abono → confirmación automática → contrato PDF `READY` descargado", 390×844), CA-6 en pantalla, decisión 3 en pantalla.

**Files:**
- Modify: `tests/e2e/helpers.ts`, `tests/e2e/v4a-recibos.spec.ts`
- Create: `tests/e2e/v4b-documentos.spec.ts`

**Interfaces:**
- Produces: `renderPendingDocuments(): void` en `tests/e2e/helpers.ts`.

- [ ] **Step 1: Ayudante compartido**

En `tests/e2e/helpers.ts`, importa `{ execSync } from 'node:child_process'` y añade:

```ts
/** El worker no corre en e2e: el mismo render lo hace la CLI, contra la base y FILES_DIR de la app. */
export function renderPendingDocuments(): void {
  execSync('node --import tsx src/cli/index.ts render-pending', {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL ?? '', OPERATOR: 'e2e' },
  })
}
```

En `tests/e2e/v4a-recibos.spec.ts`, borra su función local `renderPending` y su import de `execSync`, importa `renderPendingDocuments` de `./helpers` y cambia la llamada `renderPending()` por `renderPendingDocuments()`.

- [ ] **Step 2: Escribir el e2e**

Crea `tests/e2e/v4b-documentos.spec.ts`:

```ts
import { expect, type Page } from '@playwright/test'
import { withPgClient } from '../helpers/db'
import { addFreeLine, createDraftAndOpen, login, renderPendingDocuments, test } from './helpers'

/** Cotiza 15 000.00 y usa "Apartar y abonar" con el anticipo (4 500.00): queda Confirmado. */
async function confirmWithDeposit(page: Page, p: { name: string; phone: string; date: string }) {
  await createDraftAndOpen(page, p)
  await addFreeLine(page, 'Paquete boda', '15000.00')
  await page.getByRole('tab', { name: 'Datos' }).click()
  await page.getByLabel('Registrar abono ahora').check()
  await page.getByLabel('Importe').fill('4500.00')
  await page.getByRole('button', { name: 'Apartar y abonar' }).click()
  await expect(page.getByRole('main').getByText('Confirmado', { exact: true })).toBeVisible()
}

test('CA-11 (tramo V4): apartar y abonar → confirmado → contrato READY descargado', async ({ page }) => {
  await login(page)
  await confirmWithDeposit(page, { name: 'Cliente Contrato', phone: '6645550501', date: '2026-12-28' })
  await page.getByRole('tab', { name: 'Documentos' }).click()
  await expect(page.getByText(/^Contrato C-\d{6} · versión 1$/)).toBeVisible()
  await expect(page.getByText('Generando…').first()).toBeVisible()

  renderPendingDocuments()
  const contract = page.getByRole('listitem').filter({ hasText: /^Contrato C-\d{6} · versión 1/ })
  const download = contract.getByRole('link', { name: 'Descargar' })
  await expect(download).toBeVisible({ timeout: 15_000 })
  const res = await page.request.get(String(await download.getAttribute('href')))
  expect(res.status()).toBe(200)
  expect(res.headers()['content-type']).toBe('application/pdf')
  expect((await res.body()).subarray(0, 4).toString()).toBe('%PDF')
})

test('CA-6 en pantalla: nueva versión con motivo y estado de cuenta', async ({ page }) => {
  await login(page)
  await confirmWithDeposit(page, { name: 'Cliente Versiones', phone: '6645550502', date: '2026-12-29' })
  await page.getByRole('tab', { name: 'Documentos' }).click()
  await expect(page.getByText(/^Contrato C-\d{6} · versión 1$/)).toBeVisible()

  await page.getByRole('button', { name: 'Nueva versión' }).click()
  await expect(page.getByText(/El contrato C-\d{6} queda sustituido/)).toBeVisible()
  await page.getByLabel('Motivo de la nueva versión').fill('Cambió el horario')
  await page.getByRole('button', { name: 'Emitir nueva versión' }).click()
  await expect(page.getByText(/^Contrato C-\d{6} · versión 2$/)).toBeVisible()
  await expect(page.getByText('Motivo: Cambió el horario')).toBeVisible()
  await page.getByText('Versiones anteriores (1)').click()
  await expect(page.getByText(/^Sustituido por C-\d{6}$/)).toBeVisible()

  await page.getByRole('button', { name: 'Generar estado de cuenta' }).click()
  await expect(page.getByText(/^Estado de cuenta E-\d{6}$/)).toBeVisible()

  renderPendingDocuments()
  await expect(page.getByRole('link', { name: 'Descargar' })).toHaveCount(4, { timeout: 15_000 })

  const kinds = await withPgClient(async (c) => {
    const r = await c.query<{ kind: string; n: number }>(
      `SELECT d.kind::text AS kind, count(*)::int AS n FROM issued_documents d
         JOIN events e ON e.id = d.event_id JOIN customers cu ON cu.id = e.customer_id
        WHERE cu.phone = '6645550502' AND d.render_status = 'READY'
        GROUP BY d.kind ORDER BY d.kind`,
    )
    return r.rows
  })
  expect(kinds).toEqual([
    { kind: 'CONTRACT', n: 2 },
    { kind: 'RECEIPT', n: 1 },
    { kind: 'STATEMENT', n: 1 },
  ])
})

test('O-02 en pantalla: con el interruptor apagado el contrato se emite a mano', async ({ page }) => {
  await login(page)
  await page.goto('/configuracion/empresa')
  const toggle = page.getByLabel('Emitir el contrato automáticamente al confirmar')
  await expect(toggle).toBeChecked()
  await toggle.uncheck()
  await page.getByRole('button', { name: 'Guardar' }).last().click()
  await page.reload()
  await expect(toggle).not.toBeChecked()
  try {
    await confirmWithDeposit(page, { name: 'Cliente Manual', phone: '6645550503', date: '2026-12-30' })
    await page.getByRole('tab', { name: 'Documentos' }).click()
    await expect(page.getByText('Sin contrato.')).toBeVisible()
    await page.getByRole('button', { name: 'Emitir contrato' }).click()
    await expect(page.getByText(/^Contrato C-\d{6} · versión 1$/)).toBeVisible()
  } finally {
    await page.goto('/configuracion/empresa')
    await page.getByLabel('Emitir el contrato automáticamente al confirmar').check()
    await page.getByRole('button', { name: 'Guardar' }).last().click()
  }
})
```

- [ ] **Step 3: Ejecutar el e2e completo**

Run: `pnpm test:e2e`
Expected: todo en verde, incluidas V3a, V3b y V4a. En V3a y V3b los eventos que se confirman ahora tienen contrato, pero esas pruebas no abren Documentos. Si alguna falla por texto duplicado, **no** cambies esa prueba: avisa al coordinador con la salida.

- [ ] **Step 4: Typecheck, lint y commit**

Run: `pnpm typecheck && pnpm lint`

```bash
git add tests/e2e
git commit -m "test(e2e): contrato descargado tras confirmar, versión nueva, estado de cuenta e interruptor (CA-11, CA-6)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Puerta de V4b y revisión renderizada con los tres roles (CA-25)

**Req/CA:** puerta del alcance, CA-25, CA-1, CA-6, CA-11 (tramo), CA-20.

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

Expected: todo exit 0 (warning previo de `prettier.config.mjs`); `migrate diff` → `No difference detected.` Anota los conteos exactos de cada suite.

- [ ] **Step 2: Comprobaciones de alcance**

Run:

```bash
git diff --stat main..HEAD -- prisma/migrations
git diff main..HEAD -- src/modules/documents/layouts/receipt.v1.tsx | wc -l
! grep -rn "@react-pdf/renderer\|modules/documents/render\|modules/documents/layouts" src/app
git diff --stat main..HEAD -- AGENTS.md docs/status.md docs/decisions.md docs/agent docs/superpowers/specs docs/superpowers/plans
```

Expected: sin migraciones nuevas; `0` líneas de cambio en `receipt.v1.tsx`; ninguna coincidencia de react-pdf en `src/app`; el último `diff --stat` vacío.

- [ ] **Step 3: Datos para el recorrido**

Con `pnpm dev` y `pnpm worker` en marcha, el propietario, una administradora y una vendedora asignadas al mismo salón (Configuración → Equipo; acceso con `pnpm cli reset-access --email <correo>`), prepara:

1. Un evento confirmado por anticipo con contrato `READY`, cliente con nombre largo ("María Fernanda de la Garza Villarreal y Familia") y 10 líneas de precio.
2. El mismo evento con dos versiones nuevas (tres contratos en la cadena).
3. Un estado de cuenta con abonos, un abono anulado, una devolución y una devolución anulada, y otro con 40 abonos (varias páginas).
4. Un contrato `FAILED` (SQL como en V4a) y uno `MISSING` (borra el archivo y abre Descargar).
5. Un evento en Apartado (sin contrato) y uno en Borrador.
6. El interruptor del contrato automático apagado en un evento confirmado nuevo, y luego encendido otra vez.

- [ ] **Step 4: Recorrido renderizado**

En Chromium, a 390×844 y a 1280×900, con cada rol:

- **Documentos, contrato:** el vigente con "versión N" y fecha; "Versiones anteriores (2)" plegadas con "Sustituido por C-…"; Descargar abre el PDF de cada versión.
- **El PDF del contrato:** en carta, con logo, datos del cliente y del evento, cláusulas, desglose, totales, firmas, "Sustituye al contrato C-… emitido el …" en las versiones 2 y 3, y "Página X de Y".
- **Nueva versión:**
  - Solo la ven propietario y administradora, solo en Confirmado.
  - El resumen nombra el folio que se sustituye y no hay éxito antes de la respuesta.
  - Con el motivo vacío, el navegador lo pide.
- **Emitir contrato:**
  - Aparece solo en Confirmado o Realizado sin contrato, también para la vendedora.
  - En Apartado no aparece.
- **Estado de cuenta:**
  - En Borrador no aparece "Generar estado de cuenta".
  - En el PDF, los movimientos coinciden con la pestaña Pagos y la suma da el cobrado.
  - El de 40 abonos tiene varias páginas con el encabezado de la tabla repetido.
- **Estados técnicos:** "Generando…" pasa solo a Descargar; FAILED → Reintentar; MISSING → "Se está regenerando"; al minuto sin worker aparece "Un documento tarda más de lo normal" con Actualizar.
- **Vacío:** en Apartado sin abonos, el texto según el interruptor.
- **Módulo Documentos apagado:** la pestaña Documentos desaparece y `GET /api/documents/<id>` responde 403. Al encenderlo, todo sigue ahí.
- **Configuración → Empresa:** la sección Documentos, en ambos tamaños; solo el propietario entra.
- **Desbordes y tamaño:** nada se desborda a 390 px con el nombre largo, los tres contratos y los 40 abonos; botones de al menos 44 px; Compartir como en V4a.

- [ ] **Step 5: Informe al coordinador**

Entrega:
- Los commits (`git log --oneline main..HEAD`) y los resultados exactos del Step 1.
- La salida del Step 2.
- Las observaciones del Step 4 por rol y tamaño, con capturas si las hay.
- Las desviaciones: el refactor de `ReceiptChip` a `DocumentActions`; `assertDocumentsOn` exportada; el ayudante `renderPendingDocuments` movido a `helpers.ts`; cualquier prueba de V3 o V4a que hubo que tocar, y por qué.

No marques V4b ni V4 como terminadas: las cierra el coordinador. Quedan para su cierre:
- Anotar en el spec las decisiones `[spec]` del alcance.
- Anotar el scope `document.reissue`.
- Cerrar O-02 y O-04.
