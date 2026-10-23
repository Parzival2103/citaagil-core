# V6a Comprobantes y revisión de abonos Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Las transferencias y los depósitos llevan comprobante (imagen o PDF) y nacen **Pendientes de revisión**: no cuentan como cobrado, no confirman el apartado y no generan comisión hasta que un Propietario o Administrador los acepta en la cola de `/cobros`; el efectivo sigue contando al momento.

**Architecture:** Sin módulo nuevo. `src/modules/payments/` es dueño de `Payment`, `PaymentReview` y `PaymentProof`. Dos casos de uso nuevos en `src/usecases/` (`acceptPayment`, `rejectPayment`) coordinan pagos, comisiones, eventos y documentos con la misma `tx`; `postPaymentInTx` se parte en «insertar abono» y `settlePaymentInTx` (confirmar + `ACCRUAL`) para que aceptar reutilice exactamente la regla de registrar. El comprobante se sube en un paso aparte (`POST /api/payment-proofs`, sin el tope de 1 MB de las Server Actions) y se adjunta al abono dentro de la transacción de registro.

**Tech Stack:** El de V0–V5 más `sharp` **0.35.5 exacto** como dependencia directa (ya está en el lockfile como dependencia indirecta de Next). Sin otros paquetes.

**Spec:** `docs/superpowers/specs/2026-10-12-cita-agil-single-tenant-design.md` (r6) §1.3 (D-14, D-15, D-19, D-27), §3.4, §3.4.1, §3.6, §4.3, §5.2 (I-03, I-07, I-10, I-11), §5.4, §5.5, §7.2, §8.2, §8.3, §9.2 (CA-1, CA-4, CA-16, CA-20, CA-25). **Alcance aprobado (léelo antes de empezar):** `docs/superpowers/plans/2026-10-23-v6a-comprobantes-revision-scope.md`. Este plan argumenta desde ambos; sus «decisiones de alcance» N.º 1–18 son contrato y se citan como «decisión N».

## Global Constraints

- Versiones **exactas** en `package.json` (sin `^`/`~`). `prisma`, `@prisma/client`, `@prisma/adapter-pg` = `7.10.0`; prohibido `pnpm add prisma` sin versión. `pnpm check:versions` verde.
- TypeScript `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`.
- Dinero: `bigint` centavos; cadena decimal entera en JSON; `parseMoney` / `applyBps`; nunca `number` para importes.
- Tiempo: solo `src/lib/time`; prohibido `new Date(y, m, d)` y offsets fijos.
- Permisos: `ctx` solo desde `requireCtx()`/`getCtx()` (sesión); `authorize(ctx, action, venueId?)` en cada caso de uso, consulta y ruta; nunca confiar en `venueIds` del cliente.
- Concurrencia: `READ COMMITTED`; `SELECT … FOR UPDATE` de `events` (`lockEventInScope`) **antes** de leer saldos o mutar hijos; reintento solo `40P01`/`40001`; llamadas externas fuera de transacción.
- Idempotencia: `withIdempotency(tx, { scope, key, actorId, request }, run)` en toda mutación monetaria o de emisión. Scopes nuevos: `payment.accept`, `payment.reject`.
- I-03: `Payment`, `Refund`, `Expense`, `CommissionPayment` no admiten `UPDATE` de importe, fecha, método ni beneficiario; solo `status`. Auditoría en la misma transacción (I-09).
- Un solo integrador toca `prisma/schema.prisma` y `prisma/migrations/`; **una migración** en esta entrega; prohibido editar migraciones aplicadas.
- `src/modules/<m>` no importa `service.ts` de otro módulo ni escribe tablas ajenas; solo `src/usecases/*` coordinan varios servicios con la misma `tx`.
- UI: tokens semánticos (sin hex de marca), español, táctil ≥ 44 px, etiquetas de texto además de color, nunca éxito antes de confirmar en servidor. Pantalla de negocio: revisión renderizada en 390 y 1280 (carga, error, vacío, contenido extenso) antes de declararla verificada (D-25, CA-25).
- Subagentes: no editan `AGENTS.md`, `docs/status.md`, `docs/decisions.md` ni el índice maestro; no avanzan a otra entrega. El coordinador cierra en `docs/status.md`.
- **Commits.** Los pasos «Commit» de este plan quedan autorizados al aprobar su ejecución. Mensajes `feat|fix|test|chore|docs(scope): …`, con el trailer `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` como segundo `-m`. Sin secretos.
- **Base de pruebas compartida.** `pnpm test:db` y `pnpm test:e2e` truncan la base de `TEST_DATABASE_URL`. No los corras mientras otra sesión use esa base.

## Decisiones técnicas que este plan fija (no estaban en el alcance)

Surgen de leer el código; el coordinador las anota en el spec r7 con aprobación del usuario.

- **T-1 Índice normal, no parcial.** PostgreSQL no permite usar un valor de enum recién agregado (`ALTER TYPE … ADD VALUE`) dentro de la misma transacción de migración, y el índice parcial `WHERE status = 'PENDING_REVIEW'` lo usaría. Se crea `payments(status, recorded_at)`. (Corrige la línea «Índice parcial» del alcance.)
- **T-2 Apartado vencido solo por esperar la revisión (decisión 6 bis).** Como un abono Pendiente impide que el apartado expire (decisión 5), al revisar tarde el apartado suele estar vencido. Aceptar trata el apartado como **vigente** si el abono se registró antes del vencimiento (`holdExpiredForReview`): confirma por anticipo normalmente. Si se registró después del vencimiento (solo posible con «Extender y abonar», que mueve el vencimiento), se aplica la regla de §3.4 sin excepción.
- **T-3 Estado de cuenta.** Su invariante es `Σ renglones = cobrado`, así que excluye los abonos `PENDING_REVIEW` y `REJECTED`.
- **T-4 El comprobante se ve por salón, igual que los pagos.** Quien ya ve los pagos de ese evento (`venue.read` en el salón del evento), incluido el Vendedor asignado a ese salón. Es la lectura de «sus eventos» que coincide con `paymentsQueries.forEvent`.
- **T-5 Etiqueta `OTHER` = «Depósito u otro»** en una sola constante (`PAYMENT_METHOD_LABEL`) usada por la pantalla, el recibo y el estado de cuenta nuevos; los snapshots ya emitidos conservan su texto.
- **T-6 La re-emisión del recibo se autoriza con `document.issue`.** El alcance (decisión 15) la llama `document.reissue`, pero esa acción es de la re-emisión manual de contratos. Aquí la hace el caso de uso de revisar, que ya exige `payment.review` (P/A), y `issueInTx` exige `document.issue`, que P y A ya tienen. No se agrega un chequeo aparte.

---

## Mapa de archivos

| Archivo | Responsabilidad |
|---|---|
| `prisma/schema.prisma`, `prisma/migrations/20261023183000_v6a_payment_review/migration.sql` | Estados nuevos de `PaymentStatus`, `PaymentReview`, `PaymentProof`, trigger I-03 y guardas |
| `src/modules/payments/domain/review.ts` (nuevo) | Método → estado inicial, transiciones, `reviewStatusOf`, `holdExpiredForReview` |
| `src/modules/payments/domain/labels.ts` (nuevo) | `PAYMENT_METHOD_LABEL`, `PAYMENT_STATUS_LABEL` |
| `src/modules/payments/domain/balance.ts` | Tipos de estado ampliados, `reviewAmount`, `isExpirable`/`indicators` con `inReview` |
| `src/modules/payments/domain/proof-file.ts` (nuevo) | Tipos y límites del comprobante, `sniffProof`, `assertProofBytes` |
| `src/modules/payments/proof-image.ts` (nuevo) | `compactProofImage` con `sharp` |
| `src/modules/payments/proof-storage.ts` (nuevo) | Escritura atómica, lectura y borrado de archivos en `FILES_DIR/proofs` |
| `src/modules/payments/service.ts` | `insert` con estado, `stageProof`, `attachProof`, `review`, `inReviewFor` |
| `src/modules/payments/schemas.ts` | `proofId`, `acceptPaymentSchema`, `rejectPaymentSchema` |
| `src/modules/payments/queries.ts` | `inReviewByEvents`, `forEvent` con estado de revisión |
| `src/modules/payments/review-queries.ts` (nuevo) | Cola de revisión, conteo y apartados vencidos en revisión |
| `src/usecases/post-payment.ts` | Registrar (pendiente o efectivo) y `settlePaymentInTx` |
| `src/usecases/accept-payment.ts`, `reject-payment.ts` (nuevos) | Aceptar y rechazar |
| `src/usecases/stage-payment-proof.ts`, `open-payment-proof.ts` (nuevos) | Subir y abrir comprobantes |
| `src/usecases/issue-document.ts`, `document-snapshot.ts` | Recibo con estado de revisión y re-emisión; estado de cuenta filtrado |
| `src/usecases/expire-hold.ts`, `expirable-holds.ts`, `inline-expiry.ts`, `src/jobs/handlers/holds-expire.ts` | Un abono en revisión impide expirar |
| `src/jobs/handlers/maintenance-cleanup.ts` | Borra comprobantes en espera de más de 24 h |
| `src/app/api/payment-proofs/route.ts`, `[paymentId]/route.ts` (nuevos) | Subida y descarga |
| `src/app/(app)/eventos/[id]/*` | Campo de comprobante, pestaña Pagos, cabecera |
| `src/app/(app)/cobros/*` (nuevos) | Cola de revisión |
| `src/components/shell/*`, `src/app/(app)/layout.tsx` | «Cobros» encendido para quien revisa |
| `src/app/(app)/(v0)/inicio/*` | Pendientes de P/A |

---

### Task 0: Rama, línea base y `sharp`

**Files:**
- Modify: `package.json`, `pnpm-lock.yaml`, `next.config.ts`

**Interfaces:**
- Produces: la rama `v6a-comprobantes` en su worktree; `sharp` importable desde `src/`.

- [ ] **Step 1: Crear la rama en su worktree y dejarla instalada**

Run:
```bash
git worktree add .worktrees/v6a-comprobantes -b v6a-comprobantes main
cd .worktrees/v6a-comprobantes
cp ../../.env .env
pnpm install --frozen-lockfile
pnpm db:up
```
Expected: worktree creado, dependencias instaladas, Postgres de desarrollo arriba. Todo lo que sigue se corre dentro de `.worktrees/v6a-comprobantes`.

- [ ] **Step 2: Anotar la línea base**

Run: `pnpm check:versions && pnpm typecheck && pnpm lint && pnpm test && pnpm test:db`
Expected: todo exit 0. Anota los conteos exactos de `pnpm test` y `pnpm test:db` (el estado dice 268 y 342 en la última medición); todo número posterior se compara con los tuyos, no con esos. Si algo falla antes de tocar nada, **detente** y avisa al coordinador.

- [ ] **Step 3: Declarar `sharp` como dependencia directa y exacta**

Run: `pnpm add sharp@0.35.5`
Expected: `package.json` queda con `"sharp": "0.35.5"` (sin `^`) en `dependencies`; `pnpm-lock.yaml` no cambia de versión de `sharp` (ya era 0.35.5). `pnpm-workspace.yaml` conserva `sharp: false` en `allowBuilds`: el binario viene como paquete opcional `@img/sharp-*`, sin script de instalación.

Run: `pnpm check:versions`
Expected: OK.

- [ ] **Step 4: Comprobar que el binario carga en esta máquina**

Run:
```bash
node -e "require('sharp')({create:{width:2,height:2,channels:3,background:'#ffffff'}}).jpeg().toBuffer().then((b)=>console.log('sharp ok', b.length))"
```
Expected: `sharp ok <número>`.

- [ ] **Step 5: Declarar `sharp` como paquete externo del servidor**

En `next.config.ts` cambia la línea `serverExternalPackages: ['pg-boss'],` por:

```ts
  // pg-boss encola desde las Server Actions (V4a) y sharp (V6a) carga un binario nativo: ambos se
  // cargan de node_modules, sin empaquetarlos.
  serverExternalPackages: ['pg-boss', 'sharp'],
```
y borra el comentario de una línea que quedó encima (`// pg-boss encola desde las Server Actions (V4a); se carga de node_modules, sin empaquetarlo.`).

- [ ] **Step 6: Comprobar `sharp` dentro de la imagen de producción**

Run:
```bash
docker build -t citaagil-v6a-check .
docker run --rm --entrypoint node citaagil-v6a-check -e "require('sharp')({create:{width:2,height:2,channels:3,background:'#ffffff'}}).jpeg().toBuffer().then((b)=>console.log('sharp ok en la imagen', b.length))"
```
Expected: `sharp ok en la imagen <número>`. El `docker build` tarda varios minutos (usa `timeout` de 600000 ms o corre en segundo plano). **Si Docker no está disponible en esta máquina, no lo des por verificado:** anótalo como «no verificado: sharp en la imagen de Docker» en el informe de la tarea y sigue. Si el comando falla con «Could not load the "sharp" module», **detente**: el binario linux no se instaló (revisa `.npmrc`/`allowBuilds`) y hay que resolverlo antes de la Task 3.

- [ ] **Step 7: Commit**

```bash
git add package.json pnpm-lock.yaml next.config.ts
git commit -m "chore(payments): sharp 0.35.5 como dependencia directa para compactar comprobantes" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 1: Migración y esquema Prisma

**Files:**
- Modify: `prisma/schema.prisma`
- Create: `prisma/migrations/20261023183000_v6a_payment_review/migration.sql` (la genera Prisma; se le agrega el SQL manual)
- Test: `tests/db/payment-review-schema.test.ts`

**Interfaces:**
- Produces: `PaymentStatus` con `PENDING_REVIEW | REJECTED`; modelos `PaymentReview` (`payment_reviews`) y `PaymentProof` (`payment_proofs`); relaciones `Payment.review`, `Payment.proof`; trigger I-03 ampliado. Todo lo demás del plan depende de esto.

- [ ] **Step 1: Escribir la prueba que falla**

Create `tests/db/payment-review-schema.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { withPgClient } from '../helpers/db'
import { resetScheduling, seedEvent, seedVenue } from '../helpers/scheduling-seed'

async function seedPayment(status: 'PENDING_REVIEW' | 'POSTED' = 'PENDING_REVIEW') {
  const venue = await seedVenue()
  const event = await seedEvent(venue.id, { status: 'HOLD' })
  const payment = await prisma.payment.create({
    data: {
      eventId: event.id,
      amount: 100_000n,
      method: 'TRANSFER',
      paidAt: new Date(),
      registeredById: 'u-seller',
      status,
    },
  })
  return { event, payment }
}

describe('esquema de revisión de abonos (I-03, I-10)', () => {
  beforeEach(resetScheduling)

  it('un abono pendiente pasa a POSTED y de ahí solo a REVERSED', async () => {
    const { payment } = await seedPayment()
    await withPgClient(async (c) => {
      await c.query(`UPDATE payments SET status = 'POSTED' WHERE id = $1`, [payment.id])
      await expect(
        c.query(`UPDATE payments SET status = 'PENDING_REVIEW' WHERE id = $1`, [payment.id]),
      ).rejects.toThrow(/I-03/)
      await c.query(`UPDATE payments SET status = 'REVERSED' WHERE id = $1`, [payment.id])
      await expect(
        c.query(`UPDATE payments SET status = 'POSTED' WHERE id = $1`, [payment.id]),
      ).rejects.toThrow(/I-03/)
    })
  })

  it('un abono pendiente pasa a REJECTED y REJECTED es terminal', async () => {
    const { payment } = await seedPayment()
    await withPgClient(async (c) => {
      await c.query(`UPDATE payments SET status = 'REJECTED' WHERE id = $1`, [payment.id])
      await expect(
        c.query(`UPDATE payments SET status = 'POSTED' WHERE id = $1`, [payment.id]),
      ).rejects.toThrow(/I-03/)
      await expect(
        c.query(`UPDATE payments SET status = 'PENDING_REVIEW' WHERE id = $1`, [payment.id]),
      ).rejects.toThrow(/I-03/)
      await expect(
        c.query(`UPDATE payments SET status = 'REVERSED' WHERE id = $1`, [payment.id]),
      ).rejects.toThrow(/I-03/)
    })
  })

  it('un abono ya registrado no vuelve a revisión, y importe, método y fecha no se editan', async () => {
    const { payment } = await seedPayment('POSTED')
    await withPgClient(async (c) => {
      await expect(
        c.query(`UPDATE payments SET status = 'PENDING_REVIEW' WHERE id = $1`, [payment.id]),
      ).rejects.toThrow(/I-03/)
      await expect(
        c.query('UPDATE payments SET amount = 1 WHERE id = $1', [payment.id]),
      ).rejects.toThrow(/I-03/)
      await expect(
        c.query(`UPDATE payments SET method = 'CASH' WHERE id = $1`, [payment.id]),
      ).rejects.toThrow(/I-03/)
      await expect(c.query('DELETE FROM payments WHERE id = $1', [payment.id])).rejects.toThrow(
        /I-03/,
      )
    })
  })

  it('la revisión es un hecho: único por abono, inmutable, y el rechazo exige motivo', async () => {
    const { payment } = await seedPayment()
    await expect(
      prisma.paymentReview.create({
        data: { paymentId: payment.id, decision: 'REJECTED', byId: 'u-owner' },
      }),
    ).rejects.toThrow()
    await expect(
      prisma.paymentReview.create({
        data: { paymentId: payment.id, decision: 'REJECTED', reason: '  ', byId: 'u-owner' },
      }),
    ).rejects.toThrow()
    const review = await prisma.paymentReview.create({
      data: { paymentId: payment.id, decision: 'REJECTED', reason: 'No coincide', byId: 'u-owner' },
    })
    await expect(
      prisma.paymentReview.create({
        data: { paymentId: payment.id, decision: 'ACCEPTED', byId: 'u-owner' },
      }),
    ).rejects.toThrow()
    await withPgClient(async (c) => {
      await expect(
        c.query(`UPDATE payment_reviews SET reason = 'otro' WHERE id = $1`, [review.id]),
      ).rejects.toThrow(/I-03/)
      await expect(c.query('DELETE FROM payment_reviews WHERE id = $1', [review.id])).rejects.toThrow(
        /I-03/,
      )
    })
  })

  it('un comprobante en espera se adjunta una sola vez y, adjunto, no se borra ni se edita', async () => {
    const { payment } = await seedPayment()
    const proof = await prisma.paymentProof.create({
      data: {
        kind: 'IMAGE',
        path: 'proofs/p1.jpg',
        contentHash: 'abc',
        bytes: 10,
        uploadedById: 'u-seller',
      },
    })
    const other = await prisma.paymentProof.create({
      data: {
        kind: 'PDF',
        path: 'proofs/p2.pdf',
        contentHash: 'def',
        bytes: 10,
        uploadedById: 'u-seller',
      },
    })
    await withPgClient(async (c) => {
      await c.query('DELETE FROM payment_proofs WHERE id = $1', [other.id])
      await c.query(
        `UPDATE payment_proofs SET payment_id = $2, attached_at = now() WHERE id = $1`,
        [proof.id, payment.id],
      )
      await expect(
        c.query(`UPDATE payment_proofs SET payment_id = NULL WHERE id = $1`, [proof.id]),
      ).rejects.toThrow(/I-10/)
      await expect(
        c.query(`UPDATE payment_proofs SET path = 'otro' WHERE id = $1`, [proof.id]),
      ).rejects.toThrow(/I-10/)
      await expect(c.query('DELETE FROM payment_proofs WHERE id = $1', [proof.id])).rejects.toThrow(
        /I-10/,
      )
    })
    await expect(
      prisma.paymentProof.create({
        data: {
          paymentId: payment.id,
          kind: 'IMAGE',
          path: 'proofs/p3.jpg',
          contentHash: 'ghi',
          bytes: 10,
          uploadedById: 'u-seller',
        },
      }),
    ).rejects.toThrow()
    await expect(
      prisma.paymentProof.create({
        data: { kind: 'IMAGE', path: 'proofs/p4.jpg', contentHash: 'j', bytes: 0, uploadedById: 'u-seller' },
      }),
    ).rejects.toThrow()
  })
})
```

- [ ] **Step 2: Correr la prueba y verla fallar**

Run: `pnpm vitest run --project db tests/db/payment-review-schema.test.ts`
Expected: FAIL — `status = 'PENDING_REVIEW'` no es un valor del enum / `prisma.paymentReview` no existe.

- [ ] **Step 3: Editar `prisma/schema.prisma`**

(a) Reemplaza el enum `PaymentStatus` por (los valores nuevos van al final, en el mismo orden en que `ADD VALUE` los agrega):

```prisma
enum PaymentStatus {
  POSTED
  REVERSED
  PENDING_REVIEW
  REJECTED
}
```

(b) En `model Payment`, debajo de `documents      IssuedDocument[]`, agrega las relaciones y el índice:

```prisma
  review         PaymentReview?
  proof          PaymentProof?

  @@index([eventId])
  @@index([status, recordedAt])
  @@map("payments")
```
(deja una sola vez `@@index([eventId])` y `@@map("payments")`; el modelo queda con ambos índices.)

(c) Justo después de `model PaymentReversal { … }` agrega:

```prisma
// ---------- Revisión de abonos (V6a, D-27; hecho inmutable como PaymentReversal) ----------
enum ReviewDecision {
  ACCEPTED
  REJECTED
}

model PaymentReview {
  id        String         @id @default(uuid(7))
  paymentId String         @unique @map("payment_id")
  decision  ReviewDecision
  reason    String?
  byId      String         @map("by_id")
  at        DateTime       @default(now())
  payment   Payment        @relation(fields: [paymentId], references: [id])
  by        User           @relation("PaymentReviewBy", fields: [byId], references: [id], onDelete: Restrict, onUpdate: Cascade)

  @@map("payment_reviews")
}

// ---------- Comprobantes (V6a): en espera con `paymentId` nulo; adjuntos son históricos (I-10) ----------
enum ProofKind {
  IMAGE
  PDF
}

model PaymentProof {
  id           String    @id @default(uuid(7))
  paymentId    String?   @unique @map("payment_id")
  kind         ProofKind
  path         String
  contentHash  String    @map("content_hash")
  bytes        Int
  uploadedById String    @map("uploaded_by_id")
  createdAt    DateTime  @default(now()) @map("created_at")
  attachedAt   DateTime? @map("attached_at")
  payment      Payment?  @relation(fields: [paymentId], references: [id], onDelete: Restrict, onUpdate: Cascade)
  uploadedBy   User      @relation("PaymentProofUploadedBy", fields: [uploadedById], references: [id], onDelete: Restrict, onUpdate: Cascade)

  @@index([createdAt])
  @@map("payment_proofs")
}
```

(d) En `model User`, debajo de `paymentReversals     PaymentReversal[] @relation("PaymentReversalBy")` agrega:

```prisma
  paymentReviews       PaymentReview[]   @relation("PaymentReviewBy")
  paymentProofs        PaymentProof[]    @relation("PaymentProofUploadedBy")
```

- [ ] **Step 4: Generar la migración sin aplicarla**

Run: `pnpm prisma migrate dev --create-only --name v6a_payment_review`
Expected: crea `prisma/migrations/<marca>_v6a_payment_review/migration.sql` con `ALTER TYPE "PaymentStatus" ADD VALUE …`, `CREATE TYPE "ReviewDecision"`, `CREATE TYPE "ProofKind"`, las dos tablas, los índices (incluido `payments_status_recorded_at_idx`) y las claves foráneas. **No edites ese SQL generado.** Renombra la carpeta a `20261023183000_v6a_payment_review` solo si la marca generada es anterior a la de `20261021010147_v5_appointments_messages` (no debería).

- [ ] **Step 5: Agregar el SQL manual al final de la migración**

Al final de `migration.sql` (después de lo generado) agrega, tal cual:

```sql
-- I-03 / I-10 (V6a): SQL manual, no lo gestiona Prisma.
-- PostgreSQL no deja usar un valor de enum recién agregado en la misma transacción: por eso las
-- comparaciones con 'PENDING_REVIEW' / 'REJECTED' van como texto (::text) y se evalúan al ejecutar.

-- Transiciones de estado de un pago: PENDING_REVIEW → POSTED | REJECTED y POSTED → REVERSED.
CREATE OR REPLACE FUNCTION payments_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF ROW(NEW.event_id, NEW.amount, NEW.method, NEW.paid_at, NEW.recorded_at, NEW.reference, NEW.note, NEW.registered_by_id)
     IS DISTINCT FROM
     ROW(OLD.event_id, OLD.amount, OLD.method, OLD.paid_at, OLD.recorded_at, OLD.reference, OLD.note, OLD.registered_by_id) THEN
    RAISE EXCEPTION 'I-03: un pago no se edita; se anula' USING ERRCODE = 'P0001';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
       (OLD.status::text = 'PENDING_REVIEW' AND NEW.status::text IN ('POSTED', 'REJECTED'))
    OR (OLD.status::text = 'POSTED' AND NEW.status::text = 'REVERSED')
  ) THEN
    RAISE EXCEPTION 'I-03: transición de estado de un pago no permitida (% a %)', OLD.status, NEW.status
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;

-- La revisión es un hecho histórico: el rechazo exige motivo.
ALTER TABLE "payment_reviews" ADD CONSTRAINT "payment_reviews_reason_required"
  CHECK ("decision"::text <> 'REJECTED' OR ("reason" IS NOT NULL AND length(btrim("reason")) >= 3));
CREATE TRIGGER payment_reviews_frozen BEFORE UPDATE OR DELETE ON "payment_reviews"
  FOR EACH ROW EXECUTE FUNCTION forbid_fact_change();

-- Comprobantes: en espera (payment_id nulo) se pueden borrar; al adjuntarse son históricos y solo
-- cambia `payment_id` / `attached_at`, una vez.
ALTER TABLE "payment_proofs" ADD CONSTRAINT "payment_proofs_bytes_positive" CHECK ("bytes" > 0);

CREATE FUNCTION payment_proofs_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.payment_id IS NOT NULL THEN
      RAISE EXCEPTION 'I-10: un comprobante adjunto es histórico y no se borra' USING ERRCODE = 'P0001';
    END IF;
    RETURN OLD;
  END IF;
  IF ROW(NEW.id, NEW.kind, NEW.path, NEW.content_hash, NEW.bytes, NEW.uploaded_by_id, NEW.created_at)
     IS DISTINCT FROM
     ROW(OLD.id, OLD.kind, OLD.path, OLD.content_hash, OLD.bytes, OLD.uploaded_by_id, OLD.created_at) THEN
    RAISE EXCEPTION 'I-10: un comprobante no se edita' USING ERRCODE = 'P0001';
  END IF;
  IF OLD.payment_id IS NOT NULL AND NEW.payment_id IS DISTINCT FROM OLD.payment_id THEN
    RAISE EXCEPTION 'I-10: un comprobante adjunto no se reasigna' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER payment_proofs_guard BEFORE UPDATE OR DELETE ON "payment_proofs"
  FOR EACH ROW EXECUTE FUNCTION payment_proofs_guard();
```

- [ ] **Step 6: Aplicar, regenerar y probar**

Run: `pnpm prisma migrate dev && pnpm prisma generate && pnpm vitest run --project db tests/db/payment-review-schema.test.ts tests/db/payments-schema.test.ts tests/db/refunds-schema.test.ts`
Expected: la migración se aplica sin error; las tres suites pasan (la prueba de `payments-schema` sigue exigiendo `/I-03/` y el trigger nuevo lo conserva).

Run: `pnpm prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma`
Expected: `No difference detected.`

- [ ] **Step 7: Commit**

```bash
git add prisma tests/db/payment-review-schema.test.ts
git commit -m "feat(payments): esquema de revisión de abonos y comprobantes (V6a)" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Dominio de revisión, saldo con `inReview` y permiso `payment.review`

**Files:**
- Create: `src/modules/payments/domain/review.ts`
- Create: `src/modules/payments/domain/labels.ts`
- Modify: `src/modules/payments/domain/balance.ts`, `src/lib/authz.ts`
- Test: `tests/unit/payment-review-domain.test.ts` (nuevo), `tests/unit/balance.test.ts`, `tests/unit/authz.test.ts`

**Interfaces:**
- Produces:
  - `review.ts`: `type PaymentMethodName = 'CASH' | 'TRANSFER' | 'OTHER'`; `type PaymentStatusName = 'PENDING_REVIEW' | 'POSTED' | 'REJECTED' | 'REVERSED'`; `type ReviewStatusName = 'PENDING' | 'ACCEPTED' | 'REJECTED'`; `requiresProof(method): boolean`; `initialStatus(method): PaymentStatusName`; `reviewStatusOf(status): ReviewStatusName`; `canTransition(from, to): boolean`; `holdExpiredForReview(p: { holdExpiresAt: Date | null; now: Date; recordedAt: Date }): boolean`.
  - `labels.ts`: `PAYMENT_METHOD_LABEL`, `PAYMENT_STATUS_LABEL`.
  - `balance.ts`: `reviewAmount(payments): Cents`; `Indicators.apartadoVencidoEnRevision: boolean`; `indicators({ …, inReview: Cents })`; `isExpirable({ …, inReview: Cents })`.
  - `authz.ts`: acción `'payment.review'` (A y P).

- [ ] **Step 1: Escribir las pruebas que fallan**

Create `tests/unit/payment-review-domain.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL } from '@/modules/payments/domain/labels'
import {
  canTransition,
  holdExpiredForReview,
  initialStatus,
  requiresProof,
  reviewStatusOf,
} from '@/modules/payments/domain/review'

describe('estado inicial del abono (decisión 3 de V6a)', () => {
  it('solo el efectivo cuenta al momento; transferencia y «depósito u otro» piden comprobante', () => {
    expect(requiresProof('CASH')).toBe(false)
    expect(requiresProof('TRANSFER')).toBe(true)
    expect(requiresProof('OTHER')).toBe(true)
    expect(initialStatus('CASH')).toBe('POSTED')
    expect(initialStatus('TRANSFER')).toBe('PENDING_REVIEW')
    expect(initialStatus('OTHER')).toBe('PENDING_REVIEW')
  })

  it('OTHER se llama «Depósito u otro»', () => {
    expect(PAYMENT_METHOD_LABEL).toEqual({
      CASH: 'Efectivo',
      TRANSFER: 'Transferencia',
      OTHER: 'Depósito u otro',
    })
    expect(PAYMENT_STATUS_LABEL.PENDING_REVIEW).toBe('En revisión')
    expect(PAYMENT_STATUS_LABEL.REJECTED).toBe('Rechazado')
  })
})

describe('transiciones del abono (I-03)', () => {
  it('PENDING_REVIEW → POSTED | REJECTED y POSTED → REVERSED; nada más', () => {
    expect(canTransition('PENDING_REVIEW', 'POSTED')).toBe(true)
    expect(canTransition('PENDING_REVIEW', 'REJECTED')).toBe(true)
    expect(canTransition('POSTED', 'REVERSED')).toBe(true)
    expect(canTransition('PENDING_REVIEW', 'REVERSED')).toBe(false)
    expect(canTransition('POSTED', 'PENDING_REVIEW')).toBe(false)
    expect(canTransition('REJECTED', 'POSTED')).toBe(false)
    expect(canTransition('REVERSED', 'POSTED')).toBe(false)
    expect(canTransition('POSTED', 'POSTED')).toBe(false)
  })

  it('la palabra del recibo sale del estado del abono', () => {
    expect(reviewStatusOf('PENDING_REVIEW')).toBe('PENDING')
    expect(reviewStatusOf('POSTED')).toBe('ACCEPTED')
    expect(reviewStatusOf('REVERSED')).toBe('ACCEPTED')
    expect(reviewStatusOf('REJECTED')).toBe('REJECTED')
  })
})

describe('apartado vencido solo por esperar la revisión (decisión 6 bis)', () => {
  const expiresAt = new Date('2030-03-10T12:00:00Z')
  it('sin vencimiento o aún vigente → no está vencido', () => {
    const recordedAt = new Date('2030-03-09T12:00:00Z')
    expect(holdExpiredForReview({ holdExpiresAt: null, now: expiresAt, recordedAt })).toBe(false)
    expect(
      holdExpiredForReview({ holdExpiresAt: expiresAt, now: new Date('2030-03-10T11:59:59Z'), recordedAt }),
    ).toBe(false)
  })

  it('vencido ahora, pero el abono se registró antes del vencimiento → se trata como vigente', () => {
    expect(
      holdExpiredForReview({
        holdExpiresAt: expiresAt,
        now: new Date('2030-03-12T09:00:00Z'),
        recordedAt: new Date('2030-03-10T11:59:00Z'),
      }),
    ).toBe(false)
  })

  it('vencido y el abono se registró después del vencimiento → sigue vencido', () => {
    expect(
      holdExpiredForReview({
        holdExpiresAt: expiresAt,
        now: new Date('2030-03-12T09:00:00Z'),
        recordedAt: new Date('2030-03-10T12:00:00Z'),
      }),
    ).toBe(true)
  })
})
```

Modify `tests/unit/balance.test.ts`:
- En el `import` de `@/modules/payments/domain/balance` agrega `reviewAmount,`.
- En el `describe('indicadores …')`, cambia `const base = { eventDate: '2030-03-20', settlementDaysBefore: 7, today: '2030-03-10', now }` por:

```ts
  const base = { eventDate: '2030-03-20', settlementDaysBefore: 7, today: '2030-03-10', now, inReview: 0n }
```
- En el `describe('isExpirable …')` agrega `inReview: 0n` a **cada** llamada existente de `isExpirable({ … })` (son 4) y, al final de ese `describe`, antes de su `})` de cierre, agrega:

```ts
  it('V6a: un abono en revisión impide expirar aunque el cobrado sea 0 (decisión 5)', () => {
    const due = new Date(now.getTime() - 1)
    expect(isExpirable({ status: 'HOLD', holdExpiresAt: due, collected: 0n, inReview: 1n, now })).toBe(false)
    expect(isExpirable({ status: 'HOLD', holdExpiresAt: due, collected: 0n, inReview: 0n, now })).toBe(true)
  })
```
- Al final del archivo agrega:

```ts
describe('abonos en revisión (V6a)', () => {
  it('reviewAmount suma solo los PENDING_REVIEW y nunca entra al cobrado', () => {
    const payments = [
      { amount: 100_000n, status: 'POSTED' as const },
      { amount: 250_000n, status: 'PENDING_REVIEW' as const },
      { amount: 70_000n, status: 'REJECTED' as const },
      { amount: 30_000n, status: 'REVERSED' as const },
    ]
    expect(reviewAmount(payments)).toBe(250_000n)
    expect(collected(payments)).toBe(100_000n)
    expect(refundAvailable({ amount: 250_000n, status: 'PENDING_REVIEW' }, [])).toBe(0n)
    expect(refundAvailable({ amount: 70_000n, status: 'REJECTED' }, [])).toBe(0n)
  })

  it('apartadoVencidoEnRevision: HOLD vencido, dinero solo en revisión y cobrado 0', () => {
    const due = new Date(now.getTime() - 1)
    const base = { eventDate: '2030-03-20', settlementDaysBefore: 7, today: '2030-03-10', now, minDeposit: 450_000n }
    const hold = (collectedNow: bigint) =>
      balanceOf({ status: 'HOLD', cancellationChargeAmount: null, contracted: 1_500_000n, collected: collectedNow })
    expect(indicators({ ...base, status: 'HOLD', holdExpiresAt: due, balance: hold(0n), inReview: 100n }).apartadoVencidoEnRevision).toBe(true)
    expect(indicators({ ...base, status: 'HOLD', holdExpiresAt: due, balance: hold(0n), inReview: 0n }).apartadoVencidoEnRevision).toBe(false)
    expect(indicators({ ...base, status: 'HOLD', holdExpiresAt: due, balance: hold(1n), inReview: 100n }).apartadoVencidoEnRevision).toBe(false)
    expect(indicators({ ...base, status: 'HOLD', holdExpiresAt: new Date(now.getTime() + 1), balance: hold(0n), inReview: 100n }).apartadoVencidoEnRevision).toBe(false)
  })
})
```

Modify `tests/unit/authz.test.ts`: dentro del `describe('authz', …)`, después del `it('citas: …')`, agrega:

```ts
  it('V6a: solo P y A revisan abonos; V y el sistema no', () => {
    expect(can(owner, 'payment.review')).toBe(true)
    expect(can(admin, 'payment.review')).toBe(true)
    expect(can(seller, 'payment.review')).toBe(false)
    expect(can(systemCtx('worker:holds.expire'), 'payment.review')).toBe(false)
    expect(() => authorize(admin, 'payment.review', 'v2')).toThrow(ForbiddenError)
    expect(() => authorize(admin, 'payment.review', 'v1')).not.toThrow()
  })
```

- [ ] **Step 2: Correr y ver fallar**

Run: `pnpm vitest run --project unit tests/unit/payment-review-domain.test.ts tests/unit/balance.test.ts tests/unit/authz.test.ts`
Expected: FAIL — módulos `review`/`labels` inexistentes, `reviewAmount` no exportado, `payment.review` no es una acción.

- [ ] **Step 3: Crear `review.ts`**

Create `src/modules/payments/domain/review.ts`:

```ts
export type PaymentMethodName = 'CASH' | 'TRANSFER' | 'OTHER'
export type PaymentStatusName = 'PENDING_REVIEW' | 'POSTED' | 'REJECTED' | 'REVERSED'
/** La palabra que muestra el recibo (D-27); distinta del estado técnico del PDF. */
export type ReviewStatusName = 'PENDING' | 'ACCEPTED' | 'REJECTED'

/** Decisión 3 de V6a: el «depósito» de D-27 es el depósito bancario, que cae en `OTHER`. */
export function requiresProof(method: PaymentMethodName): boolean {
  return method !== 'CASH'
}

export function initialStatus(method: PaymentMethodName): PaymentStatusName {
  return requiresProof(method) ? 'PENDING_REVIEW' : 'POSTED'
}

export function reviewStatusOf(status: PaymentStatusName): ReviewStatusName {
  if (status === 'PENDING_REVIEW') return 'PENDING'
  if (status === 'REJECTED') return 'REJECTED'
  return 'ACCEPTED'
}

const TRANSITIONS: Record<PaymentStatusName, readonly PaymentStatusName[]> = {
  PENDING_REVIEW: ['POSTED', 'REJECTED'],
  POSTED: ['REVERSED'],
  REJECTED: [],
  REVERSED: [],
}

/** I-03 en código; el trigger `payments_guard` lo impone en la base. */
export function canTransition(from: PaymentStatusName, to: PaymentStatusName): boolean {
  return TRANSITIONS[from].includes(to)
}

/**
 * Decisión 6 bis de V6a: un abono en revisión impide que el apartado expire, así que al revisarlo
 * el apartado puede estar vencido solo por esperar. Si el abono se registró antes del vencimiento,
 * el apartado se trata como vigente (confirma por anticipo). `recordedAt >= holdExpiresAt` solo
 * ocurre con «Extender y abonar», que ya movió el vencimiento: ahí rige §3.4 sin excepción.
 */
export function holdExpiredForReview(p: {
  holdExpiresAt: Date | null
  now: Date
  recordedAt: Date
}): boolean {
  if (p.holdExpiresAt === null || p.now < p.holdExpiresAt) return false
  return p.recordedAt >= p.holdExpiresAt
}
```

- [ ] **Step 4: Crear `labels.ts`**

Create `src/modules/payments/domain/labels.ts`:

```ts
import type { PaymentMethodName, PaymentStatusName } from './review'

/** Decisión 3 de V6a: `OTHER` pasa de «Otro» a «Depósito u otro» en toda la interfaz y los documentos nuevos. */
export const PAYMENT_METHOD_LABEL: Record<PaymentMethodName, string> = {
  CASH: 'Efectivo',
  TRANSFER: 'Transferencia',
  OTHER: 'Depósito u otro',
}

export const PAYMENT_STATUS_LABEL: Record<PaymentStatusName, string> = {
  PENDING_REVIEW: 'En revisión',
  POSTED: 'Registrado',
  REJECTED: 'Rechazado',
  REVERSED: 'Anulado',
}
```

- [ ] **Step 5: Ampliar `balance.ts`**

En `src/modules/payments/domain/balance.ts`:

(a) Debajo de los imports agrega `import type { PaymentStatusName } from './review'`.

(b) Cambia las firmas de `collected` y `refundAvailable` para usar `PaymentStatusName`:

```ts
export function collected(
  payments: readonly { amount: Cents; status: PaymentStatusName }[],
  refunds: readonly { amount: Cents; status: 'POSTED' | 'VOIDED' }[] = [],
): Cents {
```
y
```ts
export function refundAvailable(
  payment: { amount: Cents; status: PaymentStatusName },
  refunds: readonly { amount: Cents; status: 'POSTED' | 'VOIDED' }[],
): Cents {
```
(el cuerpo no cambia: `collected` ya suma solo `POSTED` y `refundAvailable` ya devuelve 0 si `status !== 'POSTED'`).

(c) Después de `collected(...)` agrega:

```ts
/** V6a: dinero de abonos `PENDING_REVIEW`. Es informativo: nunca resta del pendiente ni entra al cobrado. */
export function reviewAmount(payments: readonly { amount: Cents; status: PaymentStatusName }[]): Cents {
  return payments.filter((p) => p.status === 'PENDING_REVIEW').reduce((sum, p) => sum + p.amount, 0n)
}
```

(d) En el tipo `Indicators` agrega, debajo de `apartadoVencidoConAbono: boolean`:

```ts
  /** V6a (decisión 5): HOLD vencido, cobrado 0 y dinero solo en revisión. */
  apartadoVencidoEnRevision: boolean
```

(e) En `indicators(p: {...})` agrega al tipo del parámetro `inReview: Cents` (debajo de `now: Date`) y, en el objeto devuelto, debajo de `apartadoVencidoConAbono: …,`:

```ts
    apartadoVencidoEnRevision:
      p.status === 'HOLD' &&
      p.holdExpiresAt !== null &&
      p.now >= p.holdExpiresAt &&
      p.inReview > 0n &&
      balance.collected === 0n,
```

(f) Reemplaza `isExpirable` por:

```ts
/**
 * D-14 con el criterio de V3 (decisión 2) y V6a (decisión 5): vencido, sin dinero neto recibido y
 * sin abonos en revisión. Un abono pendiente no cuenta como cobrado, pero tampoco se pierde la fecha.
 */
export function isExpirable(p: {
  status: EventStatus
  holdExpiresAt: Date | null
  collected: Cents
  inReview: Cents
  now: Date
}): boolean {
  return (
    p.status === 'HOLD' &&
    p.holdExpiresAt !== null &&
    p.now >= p.holdExpiresAt &&
    p.collected === 0n &&
    p.inReview === 0n
  )
}
```

- [ ] **Step 6: Agregar la acción `payment.review`**

En `src/lib/authz.ts`: en el `type Action` agrega `| 'payment.review'` debajo de `| 'payment.reverse'`, y en `ADMIN_PLUS` agrega `'payment.review',` debajo de `'payment.reverse',`.

- [ ] **Step 7: Correr y ver pasar**

Run: `pnpm vitest run --project unit tests/unit/payment-review-domain.test.ts tests/unit/balance.test.ts tests/unit/authz.test.ts`
Expected: PASS.

Run: `pnpm typecheck`
Expected: **falla** en `src/modules/payments/queries.ts` (falta `inReview` en `indicators`) y en `src/usecases/expire-hold.ts` (falta `inReview` en `isExpirable`). Es esperado: los arregla la Task 6. Para que esta tarea cierre en verde sin adelantarte, agrega ahora solo estos dos parches mínimos y temporales:
- `src/modules/payments/queries.ts`, dentro de la llamada `indicators({ … })` de `forEvent`, agrega `inReview: 0n,` justo debajo de la línea `now,` (la Task 6 lo reemplaza por el valor real).
- `src/usecases/expire-hold.ts`, dentro de `isExpirable({ … })`, agrega `inReview: 0n,` justo debajo de la línea `collected: collectedNow,` (la Task 6 lo reemplaza).

Run: `pnpm typecheck && pnpm lint`
Expected: exit 0.

- [ ] **Step 8: Commit**

```bash
git add src/modules/payments src/lib/authz.ts src/usecases/expire-hold.ts tests/unit
git commit -m "feat(payments): dominio de revisión, saldo con abonos en revisión y permiso payment.review" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Archivo del comprobante — validar, compactar y guardar

**Files:**
- Create: `src/modules/payments/domain/proof-file.ts`
- Create: `src/modules/payments/proof-image.ts`
- Create: `src/modules/payments/proof-storage.ts`
- Test: `tests/unit/payment-proof-file.test.ts`, `tests/unit/payment-proof-image.test.ts`, `tests/unit/payment-proof-storage.test.ts`

**Interfaces:**
- Consumes: `sharp` (Task 0), `ValidationError` de `@/lib/errors` (código `VALIDATION`, campo opcional).
- Produces:
  - `proof-file.ts`: `PROOF_MAX_UPLOAD_BYTES = 10 * 1024 * 1024`, `PROOF_MAX_PDF_BYTES = 5 * 1024 * 1024`, `PROOF_MAX_SIDE_PX = 2000`, `PROOF_JPEG_QUALITY = 80`, `PROOF_ACCEPT: string`, `type ProofKindName = 'IMAGE' | 'PDF'`, `sniffProof(bytes: Uint8Array): ProofKindName | null`, `assertProofBytes(bytes: Uint8Array): ProofKindName` (lanza `ValidationError` con `field = 'proof'`).
  - `proof-image.ts`: `compactProofImage(input: Uint8Array): Promise<Uint8Array>` (JPEG, lado mayor ≤ 2000 px, sin metadatos, orientación aplicada, transparencia sobre blanco; `ValidationError` si no decodifica).
  - `proof-storage.ts`: `PROOFS_DIR = 'proofs'`, `type ProofExt = 'jpg' | 'pdf'`, `proofRelativePath(id, ext): string`, `writeProofFile(root, id, ext, bytes): Promise<string>` (devuelve la ruta relativa), `readProofFile(root, relativePath): Promise<Buffer | null>`, `removeProofFile(root, relativePath): Promise<void>`.

- [ ] **Step 1: Escribir las pruebas que fallan**

Create `tests/unit/payment-proof-file.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import {
  assertProofBytes,
  PROOF_ACCEPT,
  PROOF_MAX_PDF_BYTES,
  PROOF_MAX_UPLOAD_BYTES,
  sniffProof,
} from '@/modules/payments/domain/proof-file'

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]
const JPEG = [0xff, 0xd8, 0xff, 0xe0, 0, 0]
const WEBP = [0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50]
const PDF = [0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]

const withHeader = (header: number[], size: number) => {
  const out = new Uint8Array(size)
  out.set(header)
  return out
}
const rejection = (fn: () => unknown): unknown => {
  try {
    fn()
  } catch (error) {
    return error
  }
  return null
}

describe('tipo del comprobante por sus primeros bytes (decisión 12 de V6a)', () => {
  it('reconoce JPEG, PNG, WebP y PDF', () => {
    expect(sniffProof(new Uint8Array(JPEG))).toBe('IMAGE')
    expect(sniffProof(new Uint8Array(PNG))).toBe('IMAGE')
    expect(sniffProof(new Uint8Array(WEBP))).toBe('IMAGE')
    expect(sniffProof(new Uint8Array(PDF))).toBe('PDF')
  })

  it('no se fía del nombre ni del tipo declarado: HTML, SVG y texto no pasan', () => {
    const enc = (text: string) => new TextEncoder().encode(text)
    expect(sniffProof(enc('<html><script>alert(1)</script></html>'))).toBeNull()
    expect(sniffProof(enc('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeNull()
    expect(sniffProof(enc('hola'))).toBeNull()
    expect(sniffProof(new Uint8Array(0))).toBeNull()
    // RIFF que no es WebP (por ejemplo, un WAV)
    expect(sniffProof(new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x41, 0x56, 0x45]))).toBeNull()
  })

  it('el selector del navegador anuncia solo los cuatro tipos', () => {
    expect(PROOF_ACCEPT).toBe('image/jpeg,image/png,image/webp,application/pdf')
  })
})

describe('límites del comprobante', () => {
  it('acepta una imagen y un PDF dentro del límite', () => {
    expect(assertProofBytes(withHeader(JPEG, 6 * 1024 * 1024))).toBe('IMAGE')
    expect(assertProofBytes(withHeader(PDF, PROOF_MAX_PDF_BYTES))).toBe('PDF')
  })

  it('rechaza vacío, más de 10 MB, PDF de más de 5 MB y tipos desconocidos', () => {
    expect(rejection(() => assertProofBytes(new Uint8Array(0)))).toMatchObject({
      code: 'VALIDATION',
      field: 'proof',
      message: 'El archivo está vacío',
    })
    expect(
      rejection(() => assertProofBytes(withHeader(PDF, PROOF_MAX_UPLOAD_BYTES + 1))),
    ).toMatchObject({ code: 'VALIDATION', message: 'El comprobante no puede pasar de 10 MB' })
    expect(
      rejection(() => assertProofBytes(withHeader(PDF, PROOF_MAX_PDF_BYTES + 1))),
    ).toMatchObject({ code: 'VALIDATION', message: 'El PDF no puede pasar de 5 MB' })
    expect(rejection(() => assertProofBytes(new TextEncoder().encode('no soy imagen')))).toMatchObject({
      code: 'VALIDATION',
      field: 'proof',
    })
  })
})
```

Create `tests/unit/payment-proof-image.test.ts`:

```ts
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { compactProofImage } from '@/modules/payments/proof-image'

const solid = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: '#336699' } })

describe('compactación del comprobante (decisión 12 de V6a)', () => {
  it('reduce el lado mayor a 2000 px y entrega JPEG', async () => {
    const out = await compactProofImage(await solid(3000, 1500).png().toBuffer())
    const meta = await sharp(out).metadata()
    expect(meta.format).toBe('jpeg')
    expect([meta.width, meta.height]).toEqual([2000, 1000])
  })

  it('no agranda una imagen pequeña', async () => {
    const out = await compactProofImage(await solid(800, 600).jpeg().toBuffer())
    const meta = await sharp(out).metadata()
    expect([meta.width, meta.height]).toEqual([800, 600])
  })

  it('quita los metadatos: EXIF y GPS no sobreviven', async () => {
    const withExif = await solid(200, 100).jpeg().withExif({ IFD0: { Copyright: 'secreto' } }).toBuffer()
    expect((await sharp(withExif).metadata()).exif).toBeDefined()
    const out = await compactProofImage(withExif)
    expect((await sharp(out).metadata()).exif).toBeUndefined()
  })

  it('aplica la orientación EXIF antes de quitarla', async () => {
    const rotated = await solid(300, 100).jpeg().withMetadata({ orientation: 6 }).toBuffer()
    const meta = await sharp(await compactProofImage(rotated)).metadata()
    expect([meta.width, meta.height]).toEqual([100, 300])
  })

  it('aplana la transparencia sobre blanco', async () => {
    const png = await sharp({
      create: { width: 8, height: 8, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .png()
      .toBuffer()
    const { data } = await sharp(await compactProofImage(png)).raw().toBuffer({ resolveWithObject: true })
    expect(data[0]).toBeGreaterThan(240)
  })

  it('rechaza un archivo que parece imagen pero no decodifica', async () => {
    await expect(compactProofImage(new Uint8Array([0xff, 0xd8, 0xff, 0x00, 0x01, 0x02]))).rejects.toMatchObject({
      code: 'VALIDATION',
      field: 'proof',
    })
  })
})
```

Create `tests/unit/payment-proof-storage.test.ts`:

```ts
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  PROOFS_DIR,
  proofRelativePath,
  readProofFile,
  removeProofFile,
  writeProofFile,
} from '@/modules/payments/proof-storage'

let root = ''
beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'citaagil-proofs-'))
})
afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

describe('archivos de comprobantes (escritura atómica)', () => {
  it('escribe, relee los mismos bytes y no deja temporales', async () => {
    const bytes = new Uint8Array([1, 2, 3, 4])
    const rel = await writeProofFile(root, 'abc', 'jpg', bytes)
    expect(rel).toBe(proofRelativePath('abc', 'jpg'))
    expect(rel).toBe('proofs/abc.jpg')
    expect(new Uint8Array((await readProofFile(root, rel))!)).toEqual(bytes)
    expect(await readdir(path.join(root, PROOFS_DIR))).toEqual(['abc.jpg'])
  })

  it('leer un archivo que falta devuelve null y borrar dos veces no falla', async () => {
    expect(await readProofFile(root, 'proofs/nada.pdf')).toBeNull()
    const rel = await writeProofFile(root, 'x', 'pdf', new Uint8Array([9]))
    await removeProofFile(root, rel)
    await removeProofFile(root, rel)
    expect(await readProofFile(root, rel)).toBeNull()
  })

  it('no sale de la carpeta de comprobantes', async () => {
    await expect(readProofFile(root, '../etc/passwd')).rejects.toThrow()
    await expect(readProofFile(root, 'documents/x.pdf')).rejects.toThrow()
    await expect(removeProofFile(root, 'proofs/../../x')).rejects.toThrow()
  })
})
```

- [ ] **Step 2: Correr y ver fallar**

Run: `pnpm vitest run --project unit tests/unit/payment-proof-file.test.ts tests/unit/payment-proof-image.test.ts tests/unit/payment-proof-storage.test.ts`
Expected: FAIL — módulos inexistentes.

- [ ] **Step 3: Crear `proof-file.ts`**

Create `src/modules/payments/domain/proof-file.ts`:

```ts
import { ValidationError } from '@/lib/errors'

export const PROOF_MAX_UPLOAD_BYTES = 10 * 1024 * 1024
export const PROOF_MAX_PDF_BYTES = 5 * 1024 * 1024
export const PROOF_MAX_SIDE_PX = 2000
export const PROOF_JPEG_QUALITY = 80
/** Lo que anuncia el selector de archivos del navegador. El servidor decide por los bytes, no por esto. */
export const PROOF_ACCEPT = 'image/jpeg,image/png,image/webp,application/pdf'

export type ProofKindName = 'IMAGE' | 'PDF'

const startsWith = (bytes: Uint8Array, signature: readonly number[], at = 0) =>
  signature.every((value, i) => bytes[at + i] === value)

/** Decisión 12: el tipo sale de los primeros bytes; un nombre `.jpg` con HTML dentro no pasa. */
export function sniffProof(bytes: Uint8Array): ProofKindName | null {
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return 'PDF' // %PDF-
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'IMAGE' // JPEG
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'IMAGE' // PNG
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) {
    return 'IMAGE' // WebP: RIFF …. WEBP
  }
  return null
}

export function assertProofBytes(bytes: Uint8Array): ProofKindName {
  if (bytes.byteLength === 0) throw new ValidationError('El archivo está vacío', 'proof')
  if (bytes.byteLength > PROOF_MAX_UPLOAD_BYTES) {
    throw new ValidationError('El comprobante no puede pasar de 10 MB', 'proof')
  }
  const kind = sniffProof(bytes)
  if (!kind) {
    throw new ValidationError(
      'El comprobante debe ser una imagen JPEG, PNG o WebP, o un PDF',
      'proof',
    )
  }
  if (kind === 'PDF' && bytes.byteLength > PROOF_MAX_PDF_BYTES) {
    throw new ValidationError('El PDF no puede pasar de 5 MB', 'proof')
  }
  return kind
}
```

- [ ] **Step 4: Crear `proof-image.ts`**

Create `src/modules/payments/proof-image.ts`:

```ts
import sharp from 'sharp'
import { ValidationError } from '@/lib/errors'
import { PROOF_JPEG_QUALITY, PROOF_MAX_SIDE_PX } from './domain/proof-file'

/**
 * Decisión 12: se decodifica y se recodifica siempre. Eso compacta, aplica la orientación EXIF, quita
 * todos los metadatos (GPS incluido; `sharp` no los conserva si no se pide `withMetadata`) y
 * descarta lo que no sea una imagen real.
 */
export async function compactProofImage(input: Uint8Array): Promise<Uint8Array> {
  try {
    const out = await sharp(input, { failOn: 'error', limitInputPixels: 100_000_000 })
      .rotate()
      .resize({
        width: PROOF_MAX_SIDE_PX,
        height: PROOF_MAX_SIDE_PX,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: PROOF_JPEG_QUALITY })
      .toBuffer()
    return new Uint8Array(out)
  } catch {
    throw new ValidationError(
      'No se pudo leer la imagen. Prueba con otra foto o con un PDF',
      'proof',
    )
  }
}
```

- [ ] **Step 5: Crear `proof-storage.ts`**

Create `src/modules/payments/proof-storage.ts`:

```ts
import { randomUUID } from 'node:crypto'
import { mkdir, open, readFile, rename, rm } from 'node:fs/promises'
import path from 'node:path'

export const PROOFS_DIR = 'proofs'
export type ProofExt = 'jpg' | 'pdf'

export function proofRelativePath(id: string, ext: ProofExt): string {
  return `${PROOFS_DIR}/${id}.${ext}`
}

/** Resuelve dentro de `FILES_DIR/proofs`; cualquier ruta que se salga lanza (no es un error del usuario). */
function absolute(root: string, relativePath: string): string {
  const base = path.resolve(root, PROOFS_DIR)
  const full = path.resolve(root, relativePath)
  if (!full.startsWith(base + path.sep)) throw new Error('Ruta de comprobante fuera de su carpeta')
  return full
}

/** §8.2: temporal → `fsync` → `rename` atómico, igual que los PDF de documentos. */
export async function writeProofFile(
  root: string,
  id: string,
  ext: ProofExt,
  bytes: Uint8Array,
): Promise<string> {
  const relativePath = proofRelativePath(id, ext)
  const target = absolute(root, relativePath)
  await mkdir(path.dirname(target), { recursive: true })
  const tmp = `${target}.${randomUUID()}.tmp`
  const handle = await open(tmp, 'w')
  try {
    await handle.writeFile(bytes)
    await handle.sync()
  } finally {
    await handle.close()
  }
  await rename(tmp, target)
  return relativePath
}

export async function readProofFile(root: string, relativePath: string): Promise<Buffer | null> {
  try {
    return await readFile(absolute(root, relativePath))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
}

export async function removeProofFile(root: string, relativePath: string): Promise<void> {
  await rm(absolute(root, relativePath), { force: true })
}
```

- [ ] **Step 6: Correr y ver pasar**

Run: `pnpm vitest run --project unit tests/unit/payment-proof-file.test.ts tests/unit/payment-proof-image.test.ts tests/unit/payment-proof-storage.test.ts && pnpm typecheck && pnpm lint`
Expected: PASS, exit 0.

- [ ] **Step 7: Commit**

```bash
git add src/modules/payments tests/unit
git commit -m "feat(payments): validar, compactar y guardar comprobantes (tipo por bytes, sharp, escritura atómica)" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Subir y abrir comprobantes, rutas y limpieza

**Files:**
- Modify: `src/modules/payments/service.ts`, `src/jobs/handlers/maintenance-cleanup.ts`
- Create: `src/usecases/stage-payment-proof.ts`, `src/usecases/open-payment-proof.ts`
- Create: `src/app/api/payment-proofs/route.ts`, `src/app/api/payment-proofs/[paymentId]/route.ts`
- Create: `tests/helpers/proofs-seed.ts`
- Test: `tests/db/payment-proofs.test.ts` (nuevo), `tests/db/maintenance-cleanup.test.ts`

**Interfaces:**
- Consumes: Task 1 (`PaymentProof`), Task 3 (`assertProofBytes`, `compactProofImage`, `writeProofFile`, `readProofFile`, `removeProofFile`), `sha256` de `@/modules/documents/domain/hash`, acción `payment.register` y `venue.read`.
- Produces:
  - `paymentsService.stageProof(db, p: { id; kind: 'IMAGE' | 'PDF'; path; contentHash; bytes; uploadedById }): Promise<{ id: string }>`.
  - `paymentsService.attachProof(tx, p: { proofId; paymentId; uploadedById }): Promise<void>` (lanza `ValidationError` campo `proofId` si no está en espera o lo subió otra persona).
  - `stagePaymentProof(ctx, bytes): Promise<{ proofId: string; kind: 'IMAGE' | 'PDF'; bytes: number }>`.
  - `openPaymentProof(ctx, paymentId): Promise<{ bytes: Buffer; contentType: 'image/jpeg' | 'application/pdf'; filename: string }>`.
  - `runMaintenanceCleanup(now)` devuelve además `stagedProofs: number`.
  - `tests/helpers/proofs-seed.ts`: `pngBytes(w?, h?)`, `pdfBytes()`, `stageTestProof(ctx)`, `listProofFiles()`, `removeTestProofFiles()`.

- [ ] **Step 1: Crear el helper de pruebas**

Create `tests/helpers/proofs-seed.ts`:

```ts
import { readdir, rm } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import type { Ctx } from '@/lib/authz'
import { env } from '@/lib/config'
import { prisma } from '@/lib/db'
import { PROOFS_DIR } from '@/modules/payments/proof-storage'
import { stagePaymentProof, type StagedProof } from '@/usecases/stage-payment-proof'

export async function pngBytes(width = 64, height = 48): Promise<Uint8Array> {
  return new Uint8Array(
    await sharp({ create: { width, height, channels: 3, background: '#2255aa' } }).png().toBuffer(),
  )
}

export const pdfBytes = (): Uint8Array =>
  new TextEncoder().encode('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n')

export async function stageTestProof(ctx: Ctx): Promise<StagedProof> {
  return stagePaymentProof(ctx, await pngBytes())
}

/** Archivos que hay ahora en `FILES_DIR/proofs` (vacío si la carpeta no existe). */
export async function listProofFiles(): Promise<string[]> {
  try {
    return (await readdir(path.join(env.FILES_DIR, PROOFS_DIR))).sort()
  } catch {
    return []
  }
}

/**
 * Borra solo los archivos de los comprobantes que las pruebas dejaron en la base (llámalo en
 * `afterEach`, antes de que `truncateAll` vacíe las filas). No toca nada más de `FILES_DIR`.
 */
export async function removeTestProofFiles(): Promise<void> {
  const rows = await prisma.paymentProof.findMany({ select: { path: true } })
  await Promise.all(rows.map((r) => rm(path.resolve(env.FILES_DIR, r.path), { force: true })))
}
```

- [ ] **Step 2: Escribir las pruebas que fallan**

Create `tests/db/payment-proofs.test.ts`:

```ts
import { readFile, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { runMaintenanceCleanup } from '@/jobs/handlers/maintenance-cleanup'
import { systemCtx } from '@/lib/authz'
import { env } from '@/lib/config'
import { prisma, withTx } from '@/lib/db'
import { sha256 } from '@/modules/documents/domain/hash'
import { PROOF_MAX_UPLOAD_BYTES } from '@/modules/payments/domain/proof-file'
import { writeProofFile } from '@/modules/payments/proof-storage'
import { paymentsService } from '@/modules/payments/service'
import { openPaymentProof } from '@/usecases/open-payment-proof'
import { stagePaymentProof } from '@/usecases/stage-payment-proof'
import {
  listProofFiles,
  pdfBytes,
  pngBytes,
  removeTestProofFiles,
  stageTestProof,
} from '../helpers/proofs-seed'
import { owner, resetScheduling, seedEvent, seedVenue, sellerOf } from '../helpers/scheduling-seed'

async function pendingPayment(venueId: string) {
  const event = await seedEvent(venueId, { status: 'HOLD' })
  return prisma.payment.create({
    data: {
      eventId: event.id,
      amount: 100_000n,
      method: 'TRANSFER',
      paidAt: new Date(),
      registeredById: 'u-seller',
      status: 'PENDING_REVIEW',
    },
  })
}

const attach = (proofId: string, paymentId: string, uploadedById = 'u-seller') =>
  withTx((tx) => paymentsService.attachProof(tx, { proofId, paymentId, uploadedById }))

describe('subir comprobantes (decisiones 11 y 12 de V6a)', () => {
  beforeEach(resetScheduling)
  afterEach(removeTestProofFiles)

  it('una imagen grande se compacta a JPEG de 2000 px y queda en espera con su hash', async () => {
    const big = new Uint8Array(await sharp({ create: { width: 3000, height: 1500, channels: 3, background: '#336699' } }).png().toBuffer())
    const staged = await stagePaymentProof(sellerOf('v'), big)
    expect(staged.kind).toBe('IMAGE')
    const row = await prisma.paymentProof.findUniqueOrThrow({ where: { id: staged.proofId } })
    expect(row).toMatchObject({ paymentId: null, attachedAt: null, uploadedById: 'u-seller', kind: 'IMAGE' })
    expect(row.path).toBe(`proofs/${staged.proofId}.jpg`)
    const stored = await readFile(path.resolve(env.FILES_DIR, row.path))
    expect(sha256(stored)).toBe(row.contentHash)
    expect(stored.byteLength).toBe(row.bytes)
    const meta = await sharp(stored).metadata()
    expect([meta.format, meta.width]).toEqual(['jpeg', 2000])
  })

  it('un PDF se guarda tal cual', async () => {
    const pdf = pdfBytes()
    const staged = await stagePaymentProof(owner, pdf)
    expect(staged).toMatchObject({ kind: 'PDF', bytes: pdf.byteLength })
    const row = await prisma.paymentProof.findUniqueOrThrow({ where: { id: staged.proofId } })
    expect(row.path).toBe(`proofs/${staged.proofId}.pdf`)
    expect(new Uint8Array(await readFile(path.resolve(env.FILES_DIR, row.path)))).toEqual(pdf)
  })

  it('un archivo inválido se rechaza sin dejar fila ni archivo', async () => {
    const before = await listProofFiles()
    const html = new TextEncoder().encode('<html><script>alert(1)</script></html>')
    await expect(stagePaymentProof(owner, html)).rejects.toMatchObject({ code: 'VALIDATION', field: 'proof' })
    const huge = new Uint8Array(PROOF_MAX_UPLOAD_BYTES + 1)
    huge.set([0x25, 0x50, 0x44, 0x46, 0x2d])
    await expect(stagePaymentProof(owner, huge)).rejects.toMatchObject({ code: 'VALIDATION' })
    await expect(
      stagePaymentProof(owner, new Uint8Array([0xff, 0xd8, 0xff, 0x00, 0x01, 0x02])),
    ).rejects.toMatchObject({ code: 'VALIDATION' })
    expect(await prisma.paymentProof.count()).toBe(0)
    expect(await listProofFiles()).toEqual(before)
  })

  it('el actor de sistema no sube comprobantes', async () => {
    await expect(stagePaymentProof(systemCtx('worker:prueba'), await pngBytes())).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
  })
})

describe('adjuntar un comprobante a un abono', () => {
  beforeEach(resetScheduling)
  afterEach(removeTestProofFiles)

  it('se adjunta una sola vez y solo quien lo subió', async () => {
    const venue = await seedVenue()
    const first = await pendingPayment(venue.id)
    const second = await pendingPayment(venue.id)
    const proof = await stageTestProof(sellerOf(venue.id))
    await expect(attach(proof.proofId, first.id, 'u-owner')).rejects.toMatchObject({
      code: 'VALIDATION',
      field: 'proofId',
    })
    await attach(proof.proofId, first.id)
    const row = await prisma.paymentProof.findUniqueOrThrow({ where: { id: proof.proofId } })
    expect(row.paymentId).toBe(first.id)
    expect(row.attachedAt).toBeInstanceOf(Date)
    await expect(attach(proof.proofId, second.id)).rejects.toMatchObject({ code: 'VALIDATION', field: 'proofId' })
    await expect(attach('no-existe', second.id)).rejects.toMatchObject({ code: 'VALIDATION', field: 'proofId' })
  })
})

describe('abrir un comprobante (CA-1, decisión 14 y T-4)', () => {
  beforeEach(resetScheduling)
  afterEach(removeTestProofFiles)

  async function attached() {
    const venue = await seedVenue()
    const payment = await pendingPayment(venue.id)
    const proof = await stageTestProof(sellerOf(venue.id))
    await attach(proof.proofId, payment.id)
    return { venue, payment, proof }
  }

  it('P y el Vendedor del salón lo ven; otro salón recibe NOT_FOUND', async () => {
    const { venue, payment } = await attached()
    const other = await seedVenue({ name: 'Otro salón' })
    const asOwner = await openPaymentProof(owner, payment.id)
    expect(asOwner.contentType).toBe('image/jpeg')
    expect(asOwner.filename).toBe(`comprobante-${payment.id}.jpg`)
    expect(asOwner.bytes.byteLength).toBeGreaterThan(0)
    expect((await openPaymentProof(sellerOf(venue.id), payment.id)).bytes.equals(asOwner.bytes)).toBe(true)
    await expect(openPaymentProof(sellerOf(other.id), payment.id)).rejects.toMatchObject({ code: 'NOT_FOUND' })
    await expect(openPaymentProof(owner, 'no-existe')).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })

  it('un archivo que falta o que cambió se detecta', async () => {
    const { payment, proof } = await attached()
    const row = await prisma.paymentProof.findUniqueOrThrow({ where: { id: proof.proofId } })
    const file = path.resolve(env.FILES_DIR, row.path)
    await writeFile(file, new Uint8Array([1, 2, 3]))
    await expect(openPaymentProof(owner, payment.id)).rejects.toMatchObject({ code: 'PROOF_ALTERED' })
    await rm(file)
    await expect(openPaymentProof(owner, payment.id)).rejects.toMatchObject({ code: 'PROOF_MISSING' })
  })
})

describe('limpieza de comprobantes en espera (decisión 11)', () => {
  beforeEach(resetScheduling)
  afterEach(removeTestProofFiles)

  it('borra los en espera de más de 24 h y conserva los recientes y los adjuntos', async () => {
    const venue = await seedVenue()
    const payment = await pendingPayment(venue.id)
    const now = new Date('2030-06-01T12:00:00Z')
    const old = new Date(now.getTime() - 25 * 3_600_000)
    const seed = async (id: string, createdAt: Date) => {
      const rel = await writeProofFile(env.FILES_DIR, id, 'pdf', pdfBytes())
      await prisma.paymentProof.create({
        data: { id, kind: 'PDF', path: rel, contentHash: 'h', bytes: 10, uploadedById: 'u-seller', createdAt },
      })
      return path.resolve(env.FILES_DIR, rel)
    }
    const staleFile = await seed('stale-proof', old)
    const freshFile = await seed('fresh-proof', new Date(now.getTime() - 3_600_000))
    const attachedFile = await seed('attached-proof', old)
    await attach('attached-proof', payment.id)

    const result = await runMaintenanceCleanup(now)
    expect(result.stagedProofs).toBe(1)
    expect((await prisma.paymentProof.findMany({ orderBy: { id: 'asc' } })).map((p) => p.id)).toEqual([
      'attached-proof',
      'fresh-proof',
    ])
    await expect(stat(staleFile)).rejects.toThrow()
    await expect(stat(freshFile)).resolves.toBeTruthy()
    await expect(stat(attachedFile)).resolves.toBeTruthy()
  })
})
```

Modify `tests/db/maintenance-cleanup.test.ts`: en la línea `expect(await runMaintenanceCleanup(now)).toEqual({ idempotency: 1, heartbeats: 1, renderTemps: 0 })` agrega el campo nuevo:

```ts
    expect(await runMaintenanceCleanup(now)).toEqual({
      idempotency: 1,
      heartbeats: 1,
      renderTemps: 0,
      stagedProofs: 0,
    })
```

- [ ] **Step 3: Correr y ver fallar**

Run: `pnpm vitest run --project db tests/db/payment-proofs.test.ts tests/db/maintenance-cleanup.test.ts`
Expected: FAIL — `stage-payment-proof` no existe.

- [ ] **Step 4: Ampliar `paymentsService`**

En `src/modules/payments/service.ts`:

(a) Cambia los imports del principio por:

```ts
import type { PrismaClient } from '@/generated/prisma/client'
import type { Tx } from '@/lib/db'
import { ConflictError, ValidationError } from '@/lib/errors'
import type { Cents } from '@/lib/money'
import type { PaymentDraft } from './schemas'
```

(b) Dentro del objeto `paymentsService`, después de `insert(...)`, agrega:

```ts
  /** V6a: comprobante en espera (todavía sin abono). El archivo ya está en disco. */
  stageProof(
    db: PrismaClient | Tx,
    p: {
      id: string
      kind: 'IMAGE' | 'PDF'
      path: string
      contentHash: string
      bytes: number
      uploadedById: string
    },
  ): Promise<{ id: string }> {
    return db.paymentProof.create({ data: p, select: { id: true } })
  },

  /** Decisión 11: se adjunta una sola vez y solo si lo subió quien registra el abono. */
  async attachProof(
    tx: Tx,
    p: { proofId: string; paymentId: string; uploadedById: string },
  ): Promise<void> {
    const updated = await tx.paymentProof.updateMany({
      where: { id: p.proofId, paymentId: null, uploadedById: p.uploadedById },
      data: { paymentId: p.paymentId, attachedAt: new Date() },
    })
    if (updated.count !== 1) {
      throw new ValidationError('El comprobante ya no está disponible. Súbelo de nuevo', 'proofId')
    }
  },
```

- [ ] **Step 5: Crear los casos de uso**

Create `src/usecases/stage-payment-proof.ts`:

```ts
import { randomUUID } from 'node:crypto'
import { authorize, type Ctx } from '@/lib/authz'
import { env } from '@/lib/config'
import { prisma } from '@/lib/db'
import { ForbiddenError } from '@/lib/errors'
import { sha256 } from '@/modules/documents/domain/hash'
import { assertProofBytes } from '@/modules/payments/domain/proof-file'
import { compactProofImage } from '@/modules/payments/proof-image'
import { removeProofFile, writeProofFile } from '@/modules/payments/proof-storage'
import { paymentsService } from '@/modules/payments/service'

export type StagedProof = { proofId: string; kind: 'IMAGE' | 'PDF'; bytes: number }

/**
 * Decisión 11, paso 1: valida, compacta y deja el comprobante **en espera** (sin abono). Si algo
 * falla no queda nada: el archivo se escribe antes que la fila y se borra si la fila no entra.
 * `registerPayment` lo adjunta en su transacción; `maintenance.cleanup` borra los que nadie usó.
 */
export async function stagePaymentProof(ctx: Ctx, input: Uint8Array): Promise<StagedProof> {
  authorize(ctx, 'payment.register')
  if (ctx.actor.kind !== 'user') throw new ForbiddenError()
  const kind = assertProofBytes(input)
  const stored = kind === 'IMAGE' ? await compactProofImage(input) : input
  const id = randomUUID()
  const relativePath = await writeProofFile(env.FILES_DIR, id, kind === 'IMAGE' ? 'jpg' : 'pdf', stored)
  try {
    await paymentsService.stageProof(prisma, {
      id,
      kind,
      path: relativePath,
      contentHash: sha256(stored),
      bytes: stored.byteLength,
      uploadedById: ctx.actor.id,
    })
  } catch (error) {
    await removeProofFile(env.FILES_DIR, relativePath)
    throw error
  }
  return { proofId: id, kind, bytes: stored.byteLength }
}
```

Create `src/usecases/open-payment-proof.ts`:

```ts
import { authorize, inScope, type Ctx } from '@/lib/authz'
import { env } from '@/lib/config'
import { prisma } from '@/lib/db'
import { AppError, NotFoundError } from '@/lib/errors'
import { sha256 } from '@/modules/documents/domain/hash'
import { readProofFile } from '@/modules/payments/proof-storage'

export type ProofDownload = {
  bytes: Buffer
  contentType: 'image/jpeg' | 'application/pdf'
  filename: string
}

/**
 * Decisión 14 y T-4: lo ve quien ya ve los pagos del evento (`venue.read` en su salón). Fuera de
 * alcance responde igual que un id inexistente (D-20). Verifica el hash: un archivo alterado no se sirve.
 */
export async function openPaymentProof(ctx: Ctx, paymentId: string): Promise<ProofDownload> {
  authorize(ctx, 'venue.read')
  const proof = await prisma.paymentProof.findUnique({
    where: { paymentId },
    select: {
      kind: true,
      path: true,
      contentHash: true,
      payment: { select: { event: { select: { venueId: true } } } },
    },
  })
  if (!proof?.payment || !inScope(ctx, proof.payment.event.venueId)) {
    throw new NotFoundError('Comprobante')
  }
  const bytes = await readProofFile(env.FILES_DIR, proof.path)
  if (!bytes) {
    throw new AppError('PROOF_MISSING', 'El archivo del comprobante no está disponible', 404)
  }
  if (sha256(bytes) !== proof.contentHash) {
    throw new AppError(
      'PROOF_ALTERED',
      'El archivo del comprobante no coincide con el registrado',
      409,
    )
  }
  const pdf = proof.kind === 'PDF'
  return {
    bytes,
    contentType: pdf ? 'application/pdf' : 'image/jpeg',
    filename: `comprobante-${paymentId}.${pdf ? 'pdf' : 'jpg'}`,
  }
}
```

- [ ] **Step 6: Crear las rutas**

Create `src/app/api/payment-proofs/route.ts`:

```ts
import { NextResponse } from 'next/server'
import { getCtx } from '@/lib/authz/server'
import { isAppError } from '@/lib/errors'
import { PROOF_MAX_UPLOAD_BYTES } from '@/modules/payments/domain/proof-file'
import { stagePaymentProof } from '@/usecases/stage-payment-proof'

/** Margen para el cuerpo multipart (delimitadores y cabeceras) sobre el archivo mismo. */
const MULTIPART_OVERHEAD = 256 * 1024

/**
 * Decisión 11, paso 1. Es una ruta y no una Server Action para no heredar el tope de 1 MB. El `ctx`
 * sale de la sesión; el cliente solo manda el archivo.
 */
export async function POST(request: Request) {
  const ctx = await getCtx()
  if (!ctx) return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 })
  try {
    const declared = Number(request.headers.get('content-length') ?? '0')
    if (declared > PROOF_MAX_UPLOAD_BYTES + MULTIPART_OVERHEAD) {
      return NextResponse.json(
        { error: 'VALIDATION', message: 'El comprobante no puede pasar de 10 MB' },
        { status: 413 },
      )
    }
    const form = await request.formData()
    const file = form.get('file')
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: 'VALIDATION', message: 'Falta el archivo del comprobante' },
        { status: 400 },
      )
    }
    const staged = await stagePaymentProof(ctx, new Uint8Array(await file.arrayBuffer()))
    return NextResponse.json(staged, { status: 201, headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    if (isAppError(error)) {
      return NextResponse.json({ error: error.code, message: error.message }, { status: error.status })
    }
    throw error
  }
}
```

Create `src/app/api/payment-proofs/[paymentId]/route.ts`:

```ts
import { NextResponse } from 'next/server'
import { getCtx } from '@/lib/authz/server'
import { isAppError } from '@/lib/errors'
import { openPaymentProof } from '@/usecases/open-payment-proof'

/** Descarga con `authorize` por el salón del evento (§6.4). El id del abono es lo único del cliente. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ paymentId: string }> },
) {
  const ctx = await getCtx()
  if (!ctx) return NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 })
  try {
    const proof = await openPaymentProof(ctx, (await params).paymentId)
    return new Response(new Uint8Array(proof.bytes), {
      headers: {
        'Content-Type': proof.contentType,
        'Content-Disposition': `inline; filename="${proof.filename}"`,
        'Cache-Control': 'private, no-store',
        // El navegador no adivina otro tipo: solo se sirve como imagen o PDF.
        'X-Content-Type-Options': 'nosniff',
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

- [ ] **Step 7: Limpiar comprobantes en espera**

En `src/jobs/handlers/maintenance-cleanup.ts`:

(a) Agrega el import `import { PROOFS_DIR, removeProofFile } from '@/modules/payments/proof-storage'` junto a los demás y, debajo de `const TEMP_RETENTION_MS = 86_400_000`, agrega `const STAGED_PROOF_RETENTION_MS = 86_400_000`.

(b) En `removeStaleTemps`, amplía la lista de carpetas:

```ts
  for (const dir of [
    path.join(env.FILES_DIR, 'documents'),
    path.join(env.FILES_DIR, 'documents', 'assets'),
    path.join(env.FILES_DIR, PROOFS_DIR),
  ]) {
```

(c) Antes de `runMaintenanceCleanup` agrega:

```ts
/**
 * Decisión 11 / I-10: un comprobante que nadie adjuntó en 24 h es un operativo eliminable. La fila se
 * borra primero y solo si se borró (no lo adjuntaron entretanto) se quita el archivo.
 */
async function removeStagedProofs(now: Date): Promise<number> {
  const stale = await prisma.paymentProof.findMany({
    where: {
      paymentId: null,
      createdAt: { lt: new Date(now.getTime() - STAGED_PROOF_RETENTION_MS) },
    },
    select: { id: true, path: true },
  })
  let removed = 0
  for (const proof of stale) {
    const deleted = await prisma.paymentProof.deleteMany({ where: { id: proof.id, paymentId: null } })
    if (deleted.count === 1) {
      await removeProofFile(env.FILES_DIR, proof.path)
      removed += 1
    }
  }
  return removed
}
```

(d) Reemplaza la función `runMaintenanceCleanup` por:

```ts
export async function runMaintenanceCleanup(
  now = new Date(),
): Promise<{ idempotency: number; heartbeats: number; renderTemps: number; stagedProofs: number }> {
  authorize(systemCtx(MAINTENANCE_CLEANUP_ACTOR), 'system.cleanup')
  const cutoff = new Date(now.getTime() - RETENTION_MS)
  const idempotency = await prisma.idempotencyRecord.deleteMany({
    where: { createdAt: { lt: cutoff } },
  })
  const heartbeats = await prisma.workerHeartbeat.deleteMany({
    where: { lastRunAt: { lt: cutoff } },
  })
  const renderTemps = await removeStaleTemps(now)
  const stagedProofs = await removeStagedProofs(now)
  await recordHeartbeat(
    'maintenance.cleanup',
    true,
    `${idempotency.count}/${heartbeats.count}/${renderTemps}/${stagedProofs}`,
  )
  return {
    idempotency: idempotency.count,
    heartbeats: heartbeats.count,
    renderTemps,
    stagedProofs,
  }
}
```
y actualiza el comentario de arriba de la función para mencionar «y los comprobantes en espera de más de un día».

- [ ] **Step 8: Correr y ver pasar**

Run: `pnpm vitest run --project db tests/db/payment-proofs.test.ts tests/db/maintenance-cleanup.test.ts tests/db/worker-schedules.test.ts && pnpm typecheck && pnpm lint`
Expected: PASS, exit 0. Si `typecheck` marca `status` en `src/modules/payments/queries.ts` por el enum ampliado, **no lo arregles aquí**: es la Task 5.

- [ ] **Step 9: Commit**

```bash
git add src tests
git commit -m "feat(payments): subir, abrir y limpiar comprobantes (ruta aparte, alcance por salón, hash verificado)" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Registrar el abono Pendiente, recibo con revisión y guardas

**Files:**
- Modify: `src/modules/payments/schemas.ts`, `src/modules/payments/service.ts`, `src/modules/payments/queries.ts` (solo tipos), `src/modules/documents/domain/labels.ts`, `src/modules/documents/domain/snapshot.ts`
- Modify: `src/usecases/post-payment.ts` (reescritura), `src/usecases/issue-document.ts`, `src/usecases/document-snapshot.ts`, `src/usecases/reverse-payment.ts`, `src/usecases/register-refund.ts`
- Modify: `src/app/(app)/eventos/[id]/payments-tab.tsx` (solo el tipo `PaymentView.status`)
- Test: `tests/db/register-payment-review.test.ts` (nuevo); ajusta `tests/db/hold-and-pay.test.ts`, `tests/db/receipt-issue.test.ts`

**Interfaces:**
- Consumes: Tasks 1–4 (`initialStatus`, `reviewStatusOf`, `requiresProof`, `paymentsService.attachProof`, `PAYMENT_METHOD_LABEL`).
- Produces:
  - `PaymentDraft.proofId: string | null`; `paymentInputSchema` acepta `proofId?: string`.
  - `paymentsService.insert(tx, { eventId, draft, paidAt, registeredById, status })`.
  - `postPaymentInTx(tx, ctx, eventId, draft): Promise<PostedPayment>` con `PostedPayment = { paymentId: string; confirmed: boolean; pendingReview?: true }` (el abono en efectivo conserva la forma de siempre).
  - `settlePaymentInTx(tx, ctx, p: SettleInput): Promise<boolean>` (confirma por anticipo si procede y escribe el `ACCRUAL`; devuelve si confirmó), `EVENT_FOR_PAYMENT` (el `select` del evento) y el tipo `PaymentEvent`.
  - `issueReceiptInTx(tx, ctx, { eventId, paymentId, reviewStatus })` y `reissueReceiptInTx(tx, ctx, { eventId, paymentId, reviewStatus: 'ACCEPTED' | 'REJECTED' })` (recibo nuevo con folio nuevo y `supersedesId` al vigente).
  - `buildReceiptSnapshot(tx, { eventId, paymentId, reviewStatus }, issuedAt)`; el estado de cuenta excluye `PENDING_REVIEW` y `REJECTED`.
  - Códigos de error: `PAYMENT_PENDING_REVIEW` y `PAYMENT_REJECTED` al anular o devolver.

- [ ] **Step 1: Escribir las pruebas que fallan**

Create `tests/db/register-payment-review.test.ts`:

```ts
import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { prisma, withTx } from '@/lib/db'
import { parseSnapshot } from '@/modules/documents/domain/snapshot'
import { paymentsService } from '@/modules/payments/service'
import { buildStatementSnapshot } from '@/usecases/document-snapshot'
import { holdEvent } from '@/usecases/hold-event'
import { registerPayment } from '@/usecases/register-payment'
import { registerRefund } from '@/usecases/register-refund'
import { reversePayment } from '@/usecases/reverse-payment'
import { removeTestProofFiles, stageTestProof } from '../helpers/proofs-seed'
import {
  owner,
  resetScheduling,
  seedEvent,
  seedHeldEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'

const inOneHour = () => new Date(Date.now() + 3_600_000)
const withProof = (method: 'TRANSFER' | 'OTHER', amount: string, proofId: string) => ({
  idempotencyKey: randomUUID(),
  amount,
  method,
  proofId,
})
const cash = (amount: string, extra: Record<string, unknown> = {}) => ({
  idempotencyKey: randomUUID(),
  amount,
  method: 'CASH' as const,
  ...extra,
})

/** HOLD vigente, vendedora u-seller a 1000 bps, contratado 15 000.00 (30 % = 4 500.00). */
async function heldEvent() {
  const venue = await seedVenue()
  const event = await seedHeldEvent(venue.id, { holdExpiresAt: inOneHour() })
  await prisma.event.update({ where: { id: event.id }, data: { commissionRateBps: 1000 } })
  await prisma.eventLine.create({
    data: { eventId: event.id, kind: 'BASE', description: 'Renta', unitAmount: 1_500_000n, amount: 1_500_000n },
  })
  return { venue, event }
}

async function receiptReviewStatus(paymentId: string) {
  const doc = await prisma.issuedDocument.findFirstOrThrow({ where: { paymentId, kind: 'RECEIPT' } })
  const snapshot = parseSnapshot(doc.dataSnapshot)
  if (snapshot.kind !== 'RECEIPT') throw new Error('se esperaba un recibo')
  return { reviewStatus: snapshot.receipt.reviewStatus, methodLabel: snapshot.receipt.methodLabel }
}

describe('registrar un abono pendiente de revisión (D-27, decisiones 2, 3, 11 y 13)', () => {
  beforeEach(resetScheduling)
  afterEach(removeTestProofFiles)

  it('una transferencia con comprobante nace PENDING_REVIEW: no cobra, no confirma, sin comisión, recibo «Pendiente»', async () => {
    const { event } = await heldEvent()
    const proof = await stageTestProof(owner)
    const result = await registerPayment(owner, event.id, withProof('TRANSFER', '4500.00', proof.proofId))
    expect(result).toEqual({ paymentId: expect.any(String), confirmed: false, pendingReview: true })
    const payment = await prisma.payment.findUniqueOrThrow({
      where: { id: result.paymentId },
      include: { proof: true },
    })
    expect(payment).toMatchObject({ status: 'PENDING_REVIEW', method: 'TRANSFER', amount: 450_000n })
    expect(payment.proof?.id).toBe(proof.proofId)
    expect(payment.proof?.attachedAt).toBeInstanceOf(Date)
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('HOLD')
    expect(await prisma.commissionEntry.count({ where: { eventId: event.id } })).toBe(0)
    expect(await withTx((tx) => paymentsService.collectedFor(tx, event.id))).toBe(0n)
    expect(await receiptReviewStatus(result.paymentId)).toMatchObject({ reviewStatus: 'PENDING' })
  })

  it('«Depósito u otro» también nace pendiente y el recibo lo rotula así', async () => {
    const { event } = await heldEvent()
    const proof = await stageTestProof(owner)
    const result = await registerPayment(owner, event.id, withProof('OTHER', '100.00', proof.proofId))
    expect(result).toMatchObject({ pendingReview: true })
    expect(await receiptReviewStatus(result.paymentId)).toEqual({
      reviewStatus: 'PENDING',
      methodLabel: 'Depósito u otro',
    })
  })

  it('el efectivo nace POSTED con su comisión, el recibo «Aceptado», y un proofId enviado se ignora', async () => {
    const { event } = await heldEvent()
    const proof = await stageTestProof(owner)
    const result = await registerPayment(owner, event.id, cash('1000.00', { proofId: proof.proofId }))
    expect(result).toEqual({ paymentId: expect.any(String), confirmed: false })
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: result.paymentId } })).status).toBe('POSTED')
    expect(await prisma.commissionEntry.count({ where: { eventId: event.id, kind: 'ACCRUAL' } })).toBe(1)
    expect((await prisma.paymentProof.findUniqueOrThrow({ where: { id: proof.proofId } })).paymentId).toBeNull()
    expect(await receiptReviewStatus(result.paymentId)).toMatchObject({ reviewStatus: 'ACCEPTED' })
  })

  it('sin comprobante, una transferencia se rechaza y no deja nada', async () => {
    const { event } = await heldEvent()
    await expect(
      registerPayment(owner, event.id, { idempotencyKey: randomUUID(), amount: '100.00', method: 'TRANSFER' }),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'proofId' })
    expect(await prisma.payment.count()).toBe(0)
    expect(await prisma.issuedDocument.count()).toBe(0)
  })

  it('el comprobante de otra persona no se adjunta y nada queda a medias', async () => {
    const { venue, event } = await heldEvent()
    const proof = await stageTestProof(owner)
    await expect(
      registerPayment(sellerOf(venue.id), event.id, withProof('TRANSFER', '100.00', proof.proofId)),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'proofId' })
    expect(await prisma.payment.count()).toBe(0)
    expect((await prisma.paymentProof.findUniqueOrThrow({ where: { id: proof.proofId } })).paymentId).toBeNull()
  })

  it('un comprobante no se adjunta a dos abonos', async () => {
    const { event } = await heldEvent()
    const proof = await stageTestProof(owner)
    await registerPayment(owner, event.id, withProof('TRANSFER', '100.00', proof.proofId))
    await expect(
      registerPayment(owner, event.id, withProof('TRANSFER', '200.00', proof.proofId)),
    ).rejects.toMatchObject({ code: 'VALIDATION', field: 'proofId' })
    expect(await prisma.payment.count()).toBe(1)
  })

  it('CA-4: misma clave y mismo proofId → la misma respuesta y un solo abono', async () => {
    const { event } = await heldEvent()
    const proof = await stageTestProof(owner)
    const input = withProof('TRANSFER', '4500.00', proof.proofId)
    const first = await registerPayment(owner, event.id, input)
    expect(await registerPayment(owner, event.id, input)).toEqual(first)
    expect(await prisma.payment.count()).toBe(1)
    expect(await prisma.issuedDocument.count({ where: { kind: 'RECEIPT' } })).toBe(1)
  })

  it('«Apartar y abonar» con transferencia aparta, deja el abono pendiente y no confirma', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id, { status: 'QUOTED' })
    await prisma.eventLine.create({
      data: { eventId: event.id, kind: 'BASE', description: 'Renta', unitAmount: 1_500_000n, amount: 1_500_000n },
    })
    const proof = await stageTestProof(owner)
    const result = await holdEvent(owner, event.id, {
      idempotencyKey: randomUUID(),
      payment: { amount: '4500.00', method: 'TRANSFER', proofId: proof.proofId },
    })
    expect(result.payment).toMatchObject({ confirmed: false, pendingReview: true })
    expect(result.holdExpiresAt).not.toBeNull()
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('HOLD')
  })

  it('un abono pendiente no se anula ni se devuelve (decisión: se rechaza)', async () => {
    const { event } = await heldEvent()
    const proof = await stageTestProof(owner)
    const { paymentId } = await registerPayment(owner, event.id, withProof('TRANSFER', '100.00', proof.proofId))
    await expect(
      reversePayment(owner, paymentId, { idempotencyKey: randomUUID(), reason: 'Error de captura' }),
    ).rejects.toMatchObject({ code: 'PAYMENT_PENDING_REVIEW' })
    await expect(
      registerRefund(owner, paymentId, {
        idempotencyKey: randomUUID(),
        amount: '1.00',
        method: 'CASH',
        reason: 'Prueba',
      }),
    ).rejects.toMatchObject({ code: 'PAYMENT_PENDING_REVIEW' })
    await prisma.payment.update({ where: { id: paymentId }, data: { status: 'REJECTED' } })
    await expect(
      reversePayment(owner, paymentId, { idempotencyKey: randomUUID(), reason: 'Error de captura' }),
    ).rejects.toMatchObject({ code: 'PAYMENT_REJECTED' })
    await expect(
      registerRefund(owner, paymentId, {
        idempotencyKey: randomUUID(),
        amount: '1.00',
        method: 'CASH',
        reason: 'Prueba',
      }),
    ).rejects.toMatchObject({ code: 'PAYMENT_REJECTED' })
  })

  it('T-3: el estado de cuenta no incluye abonos pendientes ni rechazados y sigue cuadrando con el cobrado', async () => {
    const { event } = await heldEvent()
    await registerPayment(owner, event.id, cash('200.00'))
    const proof = await stageTestProof(owner)
    const pending = await registerPayment(owner, event.id, withProof('TRANSFER', '100.00', proof.proofId))
    const statement = () => withTx((tx) => buildStatementSnapshot(tx, event.id, new Date()))

    let snapshot = await statement()
    expect(snapshot.movements).toHaveLength(1)
    expect(snapshot.balance.collected).toBe('20000')

    await prisma.payment.update({ where: { id: pending.paymentId }, data: { status: 'REJECTED' } })
    snapshot = await statement()
    expect(snapshot.movements).toHaveLength(1)
    expect(snapshot.movements.reduce((sum, m) => sum + BigInt(m.amount), 0n)).toBe(20_000n)
  })
})
```

Modify `tests/db/hold-and-pay.test.ts`: cambia la línea
`const payment = (amount: string) => ({ amount, method: 'TRANSFER' as const, reference: 'SPEI 123' })`
por
`const payment = (amount: string) => ({ amount, method: 'CASH' as const, reference: 'SPEI 123' })`
y agrega encima el comentario `// V6a: el efectivo cuenta al momento; los abonos con comprobante tienen su propia suite (register-payment-review).`

Modify `tests/db/receipt-issue.test.ts`:
- En `payment: { amount: '4500.00', method: 'TRANSFER', reference: 'SPEI 123' },` cambia `'TRANSFER'` por `'CASH'`.
- En el test `CA-23`, la llamada pasa a `issueReceiptInTx(tx, systemCtx('worker:prueba'), { eventId: event.id, paymentId, reviewStatus: 'ACCEPTED' })`.

- [ ] **Step 2: Correr y ver fallar**

Run: `pnpm vitest run --project db tests/db/register-payment-review.test.ts`
Expected: FAIL — `proofId` no existe en el esquema, el abono nace `POSTED`.

- [ ] **Step 3: Etiquetas y esquema del recibo**

En `src/modules/documents/domain/labels.ts`:

(a) Reemplaza la línea `export const METHOD_LABEL = { CASH: 'Efectivo', TRANSFER: 'Transferencia', OTHER: 'Otro' } as const` por:

```ts
/** T-5: una sola etiqueta por método; los snapshots ya emitidos conservan el texto con que se emitieron. */
export { PAYMENT_METHOD_LABEL as METHOD_LABEL } from '@/modules/payments/domain/labels'
```

(b) Reemplaza `export const REVIEW_STATUS_LABEL = { PENDING: 'Pendiente' } as const` por:

```ts
export const REVIEW_STATUS_LABEL = {
  PENDING: 'Pendiente',
  ACCEPTED: 'Aceptado',
  REJECTED: 'Rechazado',
} as const
```

En `src/modules/documents/domain/snapshot.ts`, en `receiptSnapshotSchema.receipt`, reemplaza las dos líneas

```ts
    // D-27: en V4 todo recibo sale Pendiente; V6 emite la versión Aceptado/Rechazado.
    reviewStatus: z.literal('PENDING'),
```
por
```ts
    // D-27: el recibo original sale Pendiente (o Aceptado si es efectivo); al revisar se emite otro.
    reviewStatus: z.enum(['PENDING', 'ACCEPTED', 'REJECTED']),
```

- [ ] **Step 4: Esquemas de entrada**

En `src/modules/payments/schemas.ts`:

(a) Agrega el import `import { requiresProof } from './domain/review'`.

(b) En `paymentInputSchema` agrega, debajo de `note: …,`:

```ts
  /** Decisión 11: el comprobante ya subido (paso 1). Transferencia y «depósito u otro» lo exigen. */
  proofId: z.string().trim().min(1).max(64).optional(),
```

(c) En `type PaymentDraft` agrega `proofId: string | null`.

(d) Reemplaza `toPaymentDraft` por:

```ts
/** Importe en centavos (> 0) y campos opcionales normalizados; se usa también en el hash idempotente. */
export function toPaymentDraft(raw: PaymentInput): PaymentDraft {
  const input = parseInput(paymentInputSchema, raw)
  const amount = parseMoney(input.amount)
  if (amount <= 0n) throw new ValidationError('El importe debe ser mayor que cero', 'amount')
  // Decisión 13: el efectivo no lleva comprobante; si llega uno, se ignora (queda en espera y se limpia).
  const proofId = requiresProof(input.method) ? (input.proofId ?? null) : null
  if (requiresProof(input.method) && !proofId) {
    throw new ValidationError('Adjunta el comprobante del abono', 'proofId')
  }
  return {
    amount,
    method: input.method,
    paidOn: input.paidOn ?? null,
    reference: input.reference || null,
    note: input.note || null,
    proofId,
  }
}
```

- [ ] **Step 5: `paymentsService.insert` con estado y tipos de consultas**

En `src/modules/payments/service.ts`, reemplaza `insert` por:

```ts
  insert(
    tx: Tx,
    p: {
      eventId: string
      draft: PaymentDraft
      paidAt: Date
      registeredById: string
      status: PaymentStatusName
    },
  ): Promise<{ id: string }> {
    return tx.payment.create({
      data: {
        eventId: p.eventId,
        amount: p.draft.amount,
        method: p.draft.method,
        paidAt: p.paidAt,
        reference: p.draft.reference,
        note: p.draft.note,
        registeredById: p.registeredById,
        status: p.status,
      },
      select: { id: true },
    })
  },
```
y agrega `import type { PaymentStatusName } from './domain/review'` a los imports.

En `src/modules/payments/queries.ts`: agrega `import type { PaymentStatusName } from './domain/review'` y cambia los dos `status: 'POSTED' | 'REVERSED'` (en `PaymentRow` y `CustomerPaymentRow`) por `status: PaymentStatusName`.

En `src/app/(app)/eventos/[id]/payments-tab.tsx`: agrega `import type { PaymentStatusName } from '@/modules/payments/domain/review'` y cambia `status: 'POSTED' | 'REVERSED'` dentro de `PaymentView` por `status: PaymentStatusName`.

- [ ] **Step 6: Recibo con estado de revisión y re-emisión**

En `src/usecases/document-snapshot.ts`:

(a) Agrega `import type { ReviewStatusName } from '@/modules/payments/domain/review'`.

(b) Cambia la firma de `buildReceiptSnapshot` a:

```ts
export async function buildReceiptSnapshot(
  tx: Tx,
  p: { eventId: string; paymentId: string; reviewStatus: ReviewStatusName },
  issuedAt: Date,
): Promise<ReceiptSnapshot> {
```
y dentro de `receipt: { … }` reemplaza `reviewStatus: 'PENDING',` por `reviewStatus: p.reviewStatus,`.

(c) En `buildStatementSnapshot`, en `tx.payment.findMany({ where: { eventId }, …` cambia el `where` por:

```ts
    // T-3: la suma de los renglones debe ser el cobrado; los abonos en revisión o rechazados no cuentan.
    where: { eventId, status: { in: ['POSTED', 'REVERSED'] } },
```

En `src/usecases/issue-document.ts`:

(a) Agrega `import type { ReviewStatusName } from '@/modules/payments/domain/review'`.

(b) Reemplaza `issueReceiptInTx` por estas dos funciones:

```ts
/** §5.4 `registerPayment`: recibo del abono. Decisión 5 de V4: aunque el módulo esté apagado. */
export async function issueReceiptInTx(
  tx: Tx,
  ctx: Ctx,
  p: { eventId: string; paymentId: string; reviewStatus: ReviewStatusName },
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

/**
 * D-27 / decisión 15 de V6a: al aceptar o rechazar se emite un recibo nuevo (folio nuevo) que
 * sustituye al vigente de ese abono; el original queda como versión anterior y sigue descargable.
 * El motivo del rechazo es interno y no entra al snapshot: el PDF puede llegar al cliente.
 */
export async function reissueReceiptInTx(
  tx: Tx,
  ctx: Ctx,
  p: { eventId: string; paymentId: string; reviewStatus: 'ACCEPTED' | 'REJECTED' },
): Promise<IssuedRef> {
  issuerId(ctx)
  const current = await tx.issuedDocument.findFirst({
    where: { paymentId: p.paymentId, kind: 'RECEIPT', supersededBy: { is: null } },
    orderBy: [{ issuedAt: 'desc' }, { id: 'desc' }],
    select: { id: true },
  })
  const issuedAt = new Date()
  const snapshot = receiptSnapshotSchema.parse(await buildReceiptSnapshot(tx, p, issuedAt))
  return issueInTx(tx, ctx, {
    kind: 'RECEIPT',
    eventId: p.eventId,
    paymentId: p.paymentId,
    snapshot,
    supersedesId: current?.id ?? null,
    reason: null,
    issuedAt,
  })
}
```

- [ ] **Step 7: Reescribir `post-payment.ts`**

Replace the whole content of `src/usecases/post-payment.ts` with:

```ts
import type { EventStatus } from '@/generated/prisma/enums'
import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import type { Tx } from '@/lib/db'
import { ForbiddenError } from '@/lib/errors'
import type { Cents } from '@/lib/money'
import { audit } from '@/modules/audit/service'
import { accrualFor } from '@/modules/commissions/domain/entries'
import { commissionsService } from '@/modules/commissions/service'
import { stateChanged } from '@/modules/events/lock'
import {
  balanceOf,
  contracted,
  depositRuleFor,
  minDeposit,
} from '@/modules/payments/domain/balance'
import { assertCanRegisterPayment, resolveEffectiveDate } from '@/modules/payments/domain/movements'
import { initialStatus, reviewStatusOf } from '@/modules/payments/domain/review'
import type { PaymentDraft } from '@/modules/payments/schemas'
import { paymentsService } from '@/modules/payments/service'
import { autoIssueContractInTx, issueReceiptInTx } from './issue-document'

/** El abono en efectivo conserva la forma de siempre; el pendiente agrega `pendingReview`. */
export type PostedPayment = { paymentId: string; confirmed: boolean; pendingReview?: true }

/** Lo que leen el registro y la aceptación del evento, con el candado ya tomado. */
export const EVENT_FOR_PAYMENT = {
  status: true,
  holdExpiresAt: true,
  cancellationChargeAmount: true,
  sellerId: true,
  commissionRateBps: true,
  timeZone: true,
  venue: { select: { depositRuleType: true, depositRuleValue: true } },
  lines: { where: { removedAt: null }, select: { amount: true } },
} as const

export type PaymentEvent = {
  status: EventStatus
  holdExpiresAt: Date | null
  sellerId: string
  commissionRateBps: number
  venue: { depositRuleType: 'PERCENT' | 'FIXED' | null; depositRuleValue: bigint | null }
}

/**
 * Lo que cambia cuando un abono pasa a contar como cobrado (§3.6): confirmación condicional por
 * anticipo y asiento ACCRUAL. La usan el efectivo al registrarse y `acceptPayment` al aceptar, para
 * que ambos sigan exactamente la misma regla. El llamador ya tiene el candado y ya cambió el estado
 * del abono; `collectedBefore` es el cobrado sin este abono.
 */
export async function settlePaymentInTx(
  tx: Tx,
  ctx: Ctx,
  p: {
    eventId: string
    paymentId: string
    amount: Cents
    collectedBefore: Cents
    contractedNow: Cents
    event: PaymentEvent
    /** `false` si el apartado ya no se considera vigente para confirmar por anticipo. */
    confirmable: boolean
  },
): Promise<boolean> {
  let confirmed = false
  if (p.confirmable && p.event.status === 'HOLD') {
    const settings = await tx.settings.findUniqueOrThrow({ where: { id: 1 } })
    const min = minDeposit(depositRuleFor(p.event.venue, settings), p.contractedNow)
    if (min !== null && p.collectedBefore + p.amount >= min) {
      const moved = await tx.event.updateMany({
        where: { id: p.eventId, status: 'HOLD' },
        data: { status: 'CONFIRMED', holdExpiresAt: null },
      })
      if (moved.count !== 1) throw stateChanged()
      await audit.record(tx, {
        actorId: actorId(ctx),
        actorLabel: actorLabel(ctx),
        action: 'event.confirm',
        entity: 'Event',
        entityId: p.eventId,
        before: { status: 'HOLD', holdExpiresAt: p.event.holdExpiresAt },
        after: { status: 'CONFIRMED', paymentId: p.paymentId, minDeposit: min },
      })
      confirmed = true
    }
  }
  // D-19 / I-07: beneficiario = vendedor actual, tasa congelada en el evento; siempre, aunque el
  // módulo de comisiones esté apagado (decisión 1 de V3).
  const accrual = accrualFor({
    paymentAmount: p.amount,
    contracted: p.contractedNow,
    consumedBase: await commissionsService.consumedBase(tx, p.eventId),
    rateBps: p.event.commissionRateBps,
    beneficiaryUserId: p.event.sellerId,
  })
  await commissionsService.insert(tx, {
    ...accrual,
    eventId: p.eventId,
    sourceType: 'PAYMENT',
    sourceId: p.paymentId,
  })
  return confirmed
}

/**
 * Regla común de abono (§5.4 `registerPayment`). El llamador ya tiene el candado del evento y lee
 * aquí el estado vigente (en "Apartar y abonar" el evento acaba de pasar a HOLD en esta misma `tx`).
 * Efectivo: abono POSTED → saldo → confirmación condicional por anticipo → ACCRUAL → recibo →
 * auditoría. Transferencia y «depósito u otro» (D-27): abono PENDING_REVIEW con su comprobante y
 * recibo «Pendiente»; no cobra, no confirma y no genera comisión hasta que se acepte. Todo o nada.
 */
export async function postPaymentInTx(
  tx: Tx,
  ctx: Ctx,
  eventId: string,
  draft: PaymentDraft,
): Promise<PostedPayment> {
  if (ctx.actor.kind !== 'user') throw new ForbiddenError()
  authorize(ctx, 'payment.register')
  const actor = ctx.actor
  const event = await tx.event.findUniqueOrThrow({ where: { id: eventId }, select: EVENT_FOR_PAYMENT })
  const now = new Date()
  const contractedNow = contracted(event.lines)
  const collectedBefore = await paymentsService.collectedFor(tx, eventId)
  const before = balanceOf({
    status: event.status,
    cancellationChargeAmount: event.cancellationChargeAmount,
    contracted: contractedNow,
    collected: collectedBefore,
  })
  const holdExpired =
    event.status === 'HOLD' && event.holdExpiresAt !== null && event.holdExpiresAt <= now
  assertCanRegisterPayment({
    role: actor.role,
    status: event.status,
    holdExpired,
    amount: draft.amount,
    pending: before.pending,
  })
  const paidAt = resolveEffectiveDate({
    role: actor.role,
    date: draft.paidOn,
    timeZone: event.timeZone,
    now,
  })
  const status = initialStatus(draft.method)
  const payment = await paymentsService.insert(tx, {
    eventId,
    draft,
    paidAt,
    registeredById: actor.id,
    status,
  })
  if (draft.proofId) {
    await paymentsService.attachProof(tx, {
      proofId: draft.proofId,
      paymentId: payment.id,
      uploadedById: actor.id,
    })
  }

  let confirmed = false
  if (status === 'POSTED') {
    confirmed = await settlePaymentInTx(tx, ctx, {
      eventId,
      paymentId: payment.id,
      amount: draft.amount,
      collectedBefore,
      contractedNow,
      event,
      confirmable: true,
    })
  }
  // §5.4 y decisión 5 de V4: recibo PENDING (render) + trabajo, en esta misma transacción.
  await issueReceiptInTx(tx, ctx, {
    eventId,
    paymentId: payment.id,
    reviewStatus: reviewStatusOf(status),
  })
  // §3.2 / O-02: el evento acaba de quedar confirmado por anticipo.
  if (confirmed) await autoIssueContractInTx(tx, ctx, eventId)
  await audit.record(tx, {
    actorId: actorId(ctx),
    actorLabel: actorLabel(ctx),
    action: 'payment.register',
    entity: 'Event',
    entityId: eventId,
    after: {
      paymentId: payment.id,
      amount: draft.amount,
      method: draft.method,
      paidAt,
      reference: draft.reference,
      status,
    },
  })
  return {
    paymentId: payment.id,
    confirmed,
    ...(status === 'PENDING_REVIEW' ? { pendingReview: true as const } : {}),
  }
}
```

- [ ] **Step 8: Guardas de anular y devolver**

En `src/usecases/reverse-payment.ts`, dentro del callback de `withIdempotency`, justo después del `findUniqueOrThrow` de `payment` y antes del comentario `// §3.4 / CA-17`, agrega:

```ts
        // V6a: un abono en revisión se rechaza (no se anula) y uno rechazado nunca contó como cobrado.
        if (payment.status === 'PENDING_REVIEW') {
          throw new ConflictError(
            'PAYMENT_PENDING_REVIEW',
            'Este abono está en revisión: recházalo en lugar de anularlo',
          )
        }
        if (payment.status === 'REJECTED') {
          throw new ConflictError(
            'PAYMENT_REJECTED',
            'Este abono fue rechazado y nunca contó como cobrado',
          )
        }
```

En `src/usecases/register-refund.ts`, reemplaza el bloque

```ts
        if (payment.status !== 'POSTED') {
          throw new ConflictError('PAYMENT_REVERSED', 'No se puede devolver un abono anulado')
        }
```
por
```ts
        if (payment.status === 'PENDING_REVIEW') {
          throw new ConflictError(
            'PAYMENT_PENDING_REVIEW',
            'Este abono está en revisión; todavía no hay dinero que devolver',
          )
        }
        if (payment.status === 'REJECTED') {
          throw new ConflictError(
            'PAYMENT_REJECTED',
            'Este abono fue rechazado; no hay dinero que devolver',
          )
        }
        if (payment.status !== 'POSTED') {
          throw new ConflictError('PAYMENT_REVERSED', 'No se puede devolver un abono anulado')
        }
```

- [ ] **Step 9: Correr y ver pasar**

Run: `pnpm typecheck && pnpm lint`
Expected: exit 0.

Run: `pnpm vitest run --project db tests/db/register-payment-review.test.ts tests/db/register-payment.test.ts tests/db/hold-and-pay.test.ts tests/db/receipt-issue.test.ts tests/db/register-refund.test.ts tests/db/reverse-payment.test.ts tests/db/void-refund.test.ts tests/db/ca12-commissions.test.ts tests/db/contract-statement.test.ts tests/db/auto-contract.test.ts tests/db/documents-queries.test.ts tests/db/hold-payments-expiry.test.ts`
Expected: PASS. Si una prueba existente falla porque asertaba la forma de `after` de la auditoría `payment.register` (ahora trae `status`) o el texto «Otro», **actualiza esa expectativa** al comportamiento nuevo y anótalo; no cambies lógica para que pase.

Run: `pnpm test && pnpm test:db`
Expected: todo verde. Los e2e todavía no (el de V3a usa `TRANSFER`; se ajusta en la Task 11): **no corras `pnpm test:e2e` en esta tarea**.

- [ ] **Step 10: Commit**

```bash
git add src tests
git commit -m "feat(payments): el abono con comprobante nace pendiente; recibo con revisión y guardas de anular y devolver" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Un abono en revisión impide que el apartado expire

**Files:**
- Modify: `src/modules/payments/service.ts`, `src/modules/payments/queries.ts`
- Modify: `src/usecases/expire-hold.ts`, `src/usecases/expirable-holds.ts`, `src/usecases/inline-expiry.ts`, `src/jobs/handlers/holds-expire.ts`
- Test: `tests/db/expire-pending-review.test.ts` (nuevo)

**Interfaces:**
- Consumes: `isExpirable({ …, inReview })` y `reviewAmount` (Task 2).
- Produces: `paymentsService.inReviewFor(tx, eventId): Promise<Cents>`; `paymentsQueries.inReviewByEvents(eventIds): Promise<Map<string, Cents>>`; `withoutMoneyInPlay(eventIds): Promise<string[]>` (reemplaza a `withoutCollected`); `forEvent(...).money.indicators.apartadoVencidoEnRevision`.

- [ ] **Step 1: Escribir la prueba que falla**

Create `tests/db/expire-pending-review.test.ts`:

```ts
import { randomUUID } from 'node:crypto'
import { beforeEach, describe, expect, it } from 'vitest'
import { runHoldsExpire } from '@/jobs/handlers/holds-expire'
import { systemCtx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { paymentsQueries } from '@/modules/payments/queries'
import { OccupancyOverlapError } from '@/modules/scheduling/service'
import { expireHoldIfDue } from '@/usecases/expire-hold'
import { holdEvent } from '@/usecases/hold-event'
import { occupancyOf, owner, resetScheduling, seedEvent, seedHeldEvent, seedVenue } from '../helpers/scheduling-seed'

const system = systemCtx('worker:holds.expire')
const hourAgo = () => new Date(Date.now() - 3_600_000)

/** HOLD vencido hace una hora, con 4 500.00 en un abono pendiente de revisión. */
async function expiredHoldWithPending() {
  const venue = await seedVenue()
  const event = await seedHeldEvent(venue.id, { holdExpiresAt: hourAgo() })
  await prisma.eventLine.create({
    data: { eventId: event.id, kind: 'BASE', description: 'Renta', unitAmount: 1_500_000n, amount: 1_500_000n },
  })
  const payment = await prisma.payment.create({
    data: {
      eventId: event.id,
      amount: 450_000n,
      method: 'TRANSFER',
      paidAt: new Date(),
      registeredById: 'u-seller',
      status: 'PENDING_REVIEW',
    },
  })
  return { venue, event, payment }
}

describe('apartado vencido con un abono en revisión (decisión 5 de V6a)', () => {
  beforeEach(resetScheduling)

  it('el cron no lo expira y la ocupación se conserva', async () => {
    const { event } = await expiredHoldWithPending()
    expect(await runHoldsExpire(new Date())).toEqual({ checked: 0, expired: 0 })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('HOLD')
    expect(await occupancyOf(event.id)).not.toBeNull()
  })

  it('expireHoldIfDue tampoco lo expira, aun llamado directo', async () => {
    const { event } = await expiredHoldWithPending()
    expect(await expireHoldIfDue(system, event.id)).toEqual({ expired: false })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('HOLD')
  })

  it('apartar otro evento sobre la misma fecha choca en lugar de expirarlo en línea', async () => {
    const { venue, event } = await expiredHoldWithPending()
    const other = await seedEvent(venue.id)
    await expect(holdEvent(owner, other.id, { idempotencyKey: randomUUID() })).rejects.toBeInstanceOf(
      OccupancyOverlapError,
    )
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('HOLD')
    expect(await occupancyOf(event.id)).not.toBeNull()
  })

  it('si se rechaza el abono y no queda otro dinero, el apartado vuelve a poder expirar', async () => {
    const { event, payment } = await expiredHoldWithPending()
    await prisma.payment.update({ where: { id: payment.id }, data: { status: 'REJECTED' } })
    expect(await runHoldsExpire(new Date())).toEqual({ checked: 1, expired: 1 })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('EXPIRED')
    expect(await occupancyOf(event.id)).toBeNull()
  })

  it('el indicador apartadoVencidoEnRevision se enciende con cobrado 0 y cede al de abono cobrado', async () => {
    const { event, payment } = await expiredHoldWithPending()
    const pending = await paymentsQueries.forEvent(owner, event.id)
    expect(pending.money.indicators).toMatchObject({
      apartadoVencidoEnRevision: true,
      apartadoVencidoConAbono: false,
    })
    await prisma.payment.update({ where: { id: payment.id }, data: { status: 'POSTED' } })
    const posted = await paymentsQueries.forEvent(owner, event.id)
    expect(posted.money.indicators).toMatchObject({
      apartadoVencidoEnRevision: false,
      apartadoVencidoConAbono: true,
    })
  })

  it('inReviewByEvents suma solo lo pendiente por evento', async () => {
    const { event, payment } = await expiredHoldWithPending()
    expect((await paymentsQueries.inReviewByEvents([event.id])).get(event.id)).toBe(450_000n)
    await prisma.payment.update({ where: { id: payment.id }, data: { status: 'REJECTED' } })
    expect((await paymentsQueries.inReviewByEvents([event.id])).get(event.id) ?? 0n).toBe(0n)
    expect((await paymentsQueries.inReviewByEvents([])).size).toBe(0)
  })
})
```

- [ ] **Step 2: Correr y ver fallar**

Run: `pnpm vitest run --project db tests/db/expire-pending-review.test.ts`
Expected: FAIL — `runHoldsExpire` expira el apartado (el parche temporal pone `inReview: 0n`) y `inReviewByEvents` no existe.

- [ ] **Step 3: Consultas y servicio**

En `src/modules/payments/service.ts`, después de `collectedFor(...)`, agrega:

```ts
  /** V6a (decisión 5): dinero en abonos `PENDING_REVIEW` del evento. Bajo el candado del evento. */
  async inReviewFor(tx: Tx, eventId: string): Promise<Cents> {
    const r = await tx.payment.aggregate({
      where: { eventId, status: 'PENDING_REVIEW' },
      _sum: { amount: true },
    })
    return r._sum.amount ?? 0n
  },
```

En `src/modules/payments/queries.ts`:

(a) Agrega `reviewAmount,` a los imports de `./domain/balance`.

(b) En `forEvent`, debajo de `const contractedNow = contracted(event.lines)` agrega `const inReviewNow = reviewAmount(rows)` y reemplaza el parche temporal `inReview: 0n,` por `inReview: inReviewNow,`.

(c) Al final del objeto `paymentsQueries`, después de `collectedByEvents`, agrega:

```ts
  /** Interna (worker `holds.expire` y expiración en línea): dinero en revisión por evento (V6a). */
  async inReviewByEvents(eventIds: string[]): Promise<Map<string, Cents>> {
    if (eventIds.length === 0) return new Map()
    const rows = await prisma.payment.groupBy({
      by: ['eventId'],
      where: { eventId: { in: eventIds }, status: 'PENDING_REVIEW' },
      _sum: { amount: true },
    })
    return new Map(rows.map((r) => [r.eventId, r._sum.amount ?? 0n]))
  },
```

- [ ] **Step 4: Expiración**

Reemplaza todo `src/usecases/expirable-holds.ts` por:

```ts
import { paymentsQueries } from '@/modules/payments/queries'

/**
 * D-14 (decisión 2 de V3) y V6a (decisión 5): de una lista de apartados vencidos, solo los que no
 * tienen dinero neto recibido ni abonos en revisión. Vive aquí porque `scheduling` no puede importar
 * `payments`. `expireHoldIfDue` lo vuelve a comprobar bajo el candado.
 */
export async function withoutMoneyInPlay(eventIds: string[]): Promise<string[]> {
  const [collected, inReview] = await Promise.all([
    paymentsQueries.collectedByEvents(eventIds),
    paymentsQueries.inReviewByEvents(eventIds),
  ])
  return eventIds.filter(
    (id) => (collected.get(id) ?? 0n) === 0n && (inReview.get(id) ?? 0n) === 0n,
  )
}
```

En `src/jobs/handlers/holds-expire.ts` y `src/usecases/inline-expiry.ts` cambia el import y el uso de `withoutCollected` por `withoutMoneyInPlay` (en `holds-expire.ts`: `import { withoutMoneyInPlay } from '@/usecases/expirable-holds'` y `const ids = await withoutMoneyInPlay(await schedulingQueries.listDueHoldIds(now))`; en `inline-expiry.ts`: `import { withoutMoneyInPlay } from './expirable-holds'` y `const ids = await withoutMoneyInPlay(`). En el comentario de `inline-expiry.ts` cambia «sin cobrado (D-14)» por «sin dinero cobrado ni en revisión (D-14, V6a)».

En `src/usecases/expire-hold.ts` reemplaza el bloque

```ts
    // D-14 (decisión 2 de V3): con dinero neto recibido no expira. Sin registro idempotente, para
    // que expire en cuanto el cobrado vuelva a 0 (anulación o devolución).
    const collectedNow = await paymentsService.collectedFor(tx, eventId)
    if (
      !isExpirable({
        status: current.status,
        holdExpiresAt: current.holdExpiresAt,
        collected: collectedNow,
        inReview: 0n,
        now,
      })
    ) {
```
por
```ts
    // D-14 (decisión 2 de V3) y V6a (decisión 5): con dinero neto recibido o en revisión no expira.
    // Sin registro idempotente, para que expire en cuanto el cobrado vuelva a 0 (anulación o
    // devolución) y no quede nada en revisión (rechazo).
    const collectedNow = await paymentsService.collectedFor(tx, eventId)
    const inReviewNow = await paymentsService.inReviewFor(tx, eventId)
    if (
      !isExpirable({
        status: current.status,
        holdExpiresAt: current.holdExpiresAt,
        collected: collectedNow,
        inReview: inReviewNow,
        now,
      })
    ) {
```

- [ ] **Step 5: Correr y ver pasar**

Run: `pnpm typecheck && pnpm lint && pnpm vitest run --project db tests/db/expire-pending-review.test.ts tests/db/expire-hold.test.ts tests/db/hold-payments-expiry.test.ts tests/db/hold-lifecycle.test.ts tests/db/hold-event.test.ts`
Expected: PASS, exit 0.

- [ ] **Step 6: Commit**

```bash
git add src tests
git commit -m "feat(scheduling): un abono en revisión impide que el apartado expire e indicador apartadoVencidoEnRevision" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Aceptar y rechazar abonos

**Files:**
- Modify: `src/modules/payments/schemas.ts`, `src/modules/payments/service.ts`
- Create: `src/usecases/accept-payment.ts`, `src/usecases/reject-payment.ts`
- Test: `tests/db/accept-payment.test.ts` (nuevo), `tests/db/reject-payment.test.ts` (nuevo)

**Interfaces:**
- Consumes: Task 5 (`settlePaymentInTx`, `EVENT_FOR_PAYMENT`, `reissueReceiptInTx`), Task 2 (`holdExpiredForReview`, `payment.review`), `lockEventInScope`, `withIdempotency`, `assertCanRegisterPayment`.
- Produces:
  - `acceptPayment(ctx, paymentId, raw: { idempotencyKey }): Promise<{ paymentId: string; eventId: string; confirmed: boolean }>` (scope `payment.accept`).
  - `rejectPayment(ctx, paymentId, raw: { idempotencyKey; reason }): Promise<{ paymentId: string; eventId: string }>` (scope `payment.reject`).
  - `paymentsService.review(tx, { paymentId, decision, reason, byId }): Promise<{ reviewId: string }>` (lanza `ConflictError('PAYMENT_ALREADY_REVIEWED')`).
  - Códigos: `PAYMENT_ALREADY_REVIEWED`, además de los de `assertCanRegisterPayment` (`HOLD_EXPIRED_USE_EXTEND`, `AMOUNT_EXCEEDS_PENDING`, `PAYMENT_NOT_ALLOWED_IN_STATE`).

- [ ] **Step 1: Escribir las pruebas que fallan**

Create `tests/db/accept-payment.test.ts`:

```ts
import { randomUUID } from 'node:crypto'
import pg from 'pg'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { systemCtx, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { parseSnapshot } from '@/modules/documents/domain/snapshot'
import { acceptPayment } from '@/usecases/accept-payment'
import { expireHoldIfDue } from '@/usecases/expire-hold'
import { registerPayment } from '@/usecases/register-payment'
import { rejectPayment } from '@/usecases/reject-payment'
import { testDatabaseUrl } from '../helpers/db'
import { removeTestProofFiles, stageTestProof } from '../helpers/proofs-seed'
import {
  adminOf,
  auditOf,
  owner,
  resetScheduling,
  seedEvent,
  seedHeldEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'
import { waitForLockWait } from '../helpers/sync'

const inOneHour = () => new Date(Date.now() + 3_600_000)
const accept = (ctx: Ctx, paymentId: string, key = randomUUID()) =>
  acceptPayment(ctx, paymentId, { idempotencyKey: key })

/** HOLD en un salón FULL_DAY, vendedora u-seller a 1000 bps y 30 % de anticipo. */
async function heldEvent(opts: { contracted?: bigint; holdExpiresAt?: Date } = {}) {
  const venue = await seedVenue()
  const event = await seedHeldEvent(venue.id, { holdExpiresAt: opts.holdExpiresAt ?? inOneHour() })
  await prisma.event.update({ where: { id: event.id }, data: { commissionRateBps: 1000 } })
  await prisma.eventLine.create({
    data: {
      eventId: event.id,
      kind: 'BASE',
      description: 'Renta',
      unitAmount: opts.contracted ?? 1_500_000n,
      amount: opts.contracted ?? 1_500_000n,
    },
  })
  return { venue, event }
}

/** Registra una transferencia por el camino real y devuelve el id del abono pendiente. */
async function pending(ctx: Ctx, eventId: string, amount: string) {
  const proof = await stageTestProof(ctx)
  const result = await registerPayment(ctx, eventId, {
    idempotencyKey: randomUUID(),
    amount,
    method: 'TRANSFER',
    proofId: proof.proofId,
  })
  return result.paymentId
}

const receiptsOf = (paymentId: string) =>
  prisma.issuedDocument.findMany({
    where: { paymentId, kind: 'RECEIPT' },
    orderBy: [{ issuedAt: 'asc' }, { id: 'asc' }],
  })
function reviewStatusOf(doc: { dataSnapshot: unknown }) {
  const snapshot = parseSnapshot(doc.dataSnapshot)
  if (snapshot.kind !== 'RECEIPT') throw new Error('se esperaba un recibo')
  return snapshot.receipt.reviewStatus
}

describe('aceptar un abono pendiente (decisión 6 de V6a)', () => {
  beforeEach(resetScheduling)
  afterEach(removeTestProofFiles)

  it('cuenta el abono, confirma por anticipo, escribe el ACCRUAL, re-emite el recibo y emite el contrato', async () => {
    const { event } = await heldEvent()
    const paymentId = await pending(owner, event.id, '4500.00')
    const registered = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })
    const result = await accept(owner, paymentId)
    expect(result).toEqual({ paymentId, eventId: event.id, confirmed: true })

    // Decisión 8: la fecha efectiva (la de caja) no cambia al aceptar.
    expect(await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })).toMatchObject({
      status: 'POSTED',
      amount: 450_000n,
      paidAt: registered.paidAt,
      recordedAt: registered.recordedAt,
    })
    expect(await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).toMatchObject({
      status: 'CONFIRMED',
      holdExpiresAt: null,
    })
    expect(await prisma.paymentReview.findUniqueOrThrow({ where: { paymentId } })).toMatchObject({
      decision: 'ACCEPTED',
      byId: 'u-owner',
      reason: null,
    })
    expect(await prisma.commissionEntry.findMany({ where: { eventId: event.id } })).toEqual([
      expect.objectContaining({
        kind: 'ACCRUAL',
        beneficiaryUserId: 'u-seller',
        rateBps: 1000,
        baseAmount: 450_000n,
        amount: 45_000n,
        sourceType: 'PAYMENT',
        sourceId: paymentId,
      }),
    ])
    const [original, reissued] = await receiptsOf(paymentId)
    expect(reviewStatusOf(original!)).toBe('PENDING')
    expect(reviewStatusOf(reissued!)).toBe('ACCEPTED')
    expect(reissued!.supersedesId).toBe(original!.id)
    expect(reissued!.folio).not.toBe(original!.folio)
    expect(await prisma.issuedDocument.count({ where: { eventId: event.id, kind: 'CONTRACT' } })).toBe(1)
    expect((await auditOf(event.id)).map((a) => a.action).sort()).toEqual([
      'event.confirm',
      'payment.accept',
      'payment.register',
    ])
  })

  it('un abono por debajo del anticipo cuenta, deja el apartado y escribe su ACCRUAL', async () => {
    const { event } = await heldEvent()
    const paymentId = await pending(owner, event.id, '1000.00')
    expect(await accept(owner, paymentId)).toMatchObject({ confirmed: false })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('HOLD')
    expect(await prisma.commissionEntry.count({ where: { eventId: event.id, kind: 'ACCRUAL' } })).toBe(1)
  })

  it('la comisión sigue el orden de aceptación, no el de registro (decisión 6)', async () => {
    const { event } = await heldEvent({ contracted: 1_000_000n })
    const first = await pending(owner, event.id, '7000.00')
    const second = await pending(owner, event.id, '7000.00')
    await accept(owner, second)
    await accept(owner, first)
    const entry = (paymentId: string) =>
      prisma.commissionEntry.findFirstOrThrow({ where: { sourceId: paymentId, kind: 'ACCRUAL' } })
    expect(await entry(second)).toMatchObject({ baseAmount: 700_000n, amount: 70_000n })
    expect(await entry(first)).toMatchObject({ baseAmount: 300_000n, amount: 30_000n })
  })

  it('T-2: un apartado vencido solo por esperar la revisión se confirma si el abono se registró antes', async () => {
    const { event } = await heldEvent({ holdExpiresAt: new Date(Date.now() - 3_600_000) })
    const payment = await prisma.payment.create({
      data: {
        eventId: event.id,
        amount: 450_000n,
        method: 'TRANSFER',
        paidAt: new Date(),
        recordedAt: new Date(Date.now() - 2 * 3_600_000),
        registeredById: 'u-seller',
        status: 'PENDING_REVIEW',
      },
    })
    expect(await accept(owner, payment.id)).toMatchObject({ confirmed: true })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('CONFIRMED')
  })

  it('T-2: si el abono se registró después del vencimiento rige §3.4 y sigue pendiente', async () => {
    const { event } = await heldEvent({ holdExpiresAt: new Date(Date.now() - 3_600_000) })
    const payment = await prisma.payment.create({
      data: {
        eventId: event.id,
        amount: 450_000n,
        method: 'TRANSFER',
        paidAt: new Date(),
        registeredById: 'u-seller',
        status: 'PENDING_REVIEW',
      },
    })
    await expect(accept(owner, payment.id)).rejects.toMatchObject({ code: 'HOLD_EXPIRED_USE_EXTEND' })
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } })).status).toBe('PENDING_REVIEW')
    expect(await prisma.paymentReview.count()).toBe(0)
  })

  it('cancelado: no acepta por encima del cargo pendiente y el abono sigue pendiente; hasta el cargo, sí', async () => {
    const venue = await seedVenue()
    const event = await seedEvent(venue.id, { status: 'CANCELLED' })
    await prisma.event.update({ where: { id: event.id }, data: { cancellationChargeAmount: 200_000n } })
    const make = (amount: bigint) =>
      prisma.payment.create({
        data: {
          eventId: event.id,
          amount,
          method: 'TRANSFER',
          paidAt: new Date(),
          registeredById: 'u-owner',
          status: 'PENDING_REVIEW',
        },
      })
    const tooMuch = await make(300_000n)
    await expect(accept(owner, tooMuch.id)).rejects.toMatchObject({ code: 'AMOUNT_EXCEEDS_PENDING' })
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: tooMuch.id } })).status).toBe('PENDING_REVIEW')
    const exact = await make(200_000n)
    expect(await accept(owner, exact.id)).toMatchObject({ confirmed: false })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('CANCELLED')
  })

  it('CA-1 y CA-23: otro salón, el Vendedor y el sistema reciben Forbidden y nada cambia', async () => {
    const { venue, event } = await heldEvent()
    const other = await seedVenue({ name: 'Otro salón' })
    const paymentId = await pending(owner, event.id, '4500.00')
    await expect(accept(adminOf(other.id), paymentId)).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(accept(sellerOf(venue.id), paymentId)).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(accept(systemCtx('worker:holds.expire'), paymentId)).rejects.toMatchObject({ code: 'FORBIDDEN' })
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })).status).toBe('PENDING_REVIEW')
    expect(await prisma.paymentReview.count()).toBe(0)
  })

  it('decisión 10: quien registró el abono y es Administrador también lo acepta', async () => {
    const { venue, event } = await heldEvent()
    const admin = adminOf(venue.id)
    const paymentId = await pending(admin, event.id, '4500.00')
    expect(await accept(admin, paymentId)).toMatchObject({ confirmed: true })
    expect(await prisma.paymentReview.findUniqueOrThrow({ where: { paymentId } })).toMatchObject({
      byId: 'u-admin',
    })
  })

  it('CA-4: misma clave → la misma respuesta y un solo recibo nuevo; otra clave → ya revisado', async () => {
    const { event } = await heldEvent()
    const paymentId = await pending(owner, event.id, '1000.00')
    const key = randomUUID()
    const first = await accept(owner, paymentId, key)
    expect(await accept(owner, paymentId, key)).toEqual(first)
    expect(await receiptsOf(paymentId)).toHaveLength(2)
    await expect(accept(owner, paymentId)).rejects.toMatchObject({
      code: 'PAYMENT_ALREADY_REVIEWED',
      message: 'Ya fue revisado por Dueña',
    })
    await expect(
      rejectPayment(owner, paymentId, { idempotencyKey: randomUUID(), reason: 'Llegó tarde' }),
    ).rejects.toMatchObject({ code: 'PAYMENT_ALREADY_REVIEWED' })
  })

  it('un abono ya cobrado (de antes de V6a, sin revisión) no se puede aceptar', async () => {
    const { event } = await heldEvent()
    const { paymentId } = await registerPayment(owner, event.id, {
      idempotencyKey: randomUUID(),
      amount: '100.00',
      method: 'CASH',
    })
    await expect(accept(owner, paymentId)).rejects.toMatchObject({
      code: 'PAYMENT_ALREADY_REVIEWED',
      message: 'Este abono ya no está en revisión',
    })
  })
})

describe('carreras de la revisión (CA-16)', () => {
  beforeEach(resetScheduling)
  afterEach(removeTestProofFiles)

  /** Toma el candado del evento en otra conexión, suelta las dos operaciones y las deja competir. */
  async function race<A, B>(
    eventId: string,
    first: () => Promise<A>,
    second: () => Promise<B>,
  ): Promise<{ a: A | unknown; b: B | unknown }> {
    const holder = new pg.Client({ connectionString: testDatabaseUrl })
    const observer = new pg.Client({ connectionString: testDatabaseUrl })
    await holder.connect()
    await observer.connect()
    try {
      await holder.query('BEGIN')
      await holder.query('SELECT id FROM events WHERE id = $1 FOR UPDATE', [eventId])
      const a = first().catch((e: unknown) => e)
      await waitForLockWait(observer, 1)
      const b = second().catch((e: unknown) => e)
      await waitForLockWait(observer, 2)
      await holder.query('COMMIT')
      return { a: await a, b: await b }
    } finally {
      await holder.end()
      await observer.end()
    }
  }

  it('aceptar contra rechazar: gana el primero en tomar el candado; el otro ve ya revisado', async () => {
    const { event } = await heldEvent()
    const paymentId = await pending(owner, event.id, '4500.00')
    const { a, b } = await race(
      event.id,
      () => accept(owner, paymentId),
      () => rejectPayment(owner, paymentId, { idempotencyKey: randomUUID(), reason: 'No coincide' }),
    )
    expect(a).toMatchObject({ confirmed: true })
    expect(b).toMatchObject({ code: 'PAYMENT_ALREADY_REVIEWED' })
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })).status).toBe('POSTED')
    expect(await prisma.paymentReview.count()).toBe(1)
    expect(await prisma.commissionEntry.count({ where: { kind: 'ACCRUAL' } })).toBe(1)
  })

  it('dos aceptaciones con claves distintas: un solo ACCRUAL y un solo recibo nuevo', async () => {
    const { event } = await heldEvent()
    const paymentId = await pending(owner, event.id, '4500.00')
    const { a, b } = await race(
      event.id,
      () => accept(owner, paymentId),
      () => accept(adminOf(event.venueId), paymentId),
    )
    expect(a).toMatchObject({ confirmed: true })
    expect(b).toMatchObject({ code: 'PAYMENT_ALREADY_REVIEWED', message: 'Ya fue revisado por Dueña' })
    expect(await prisma.commissionEntry.count({ where: { kind: 'ACCRUAL' } })).toBe(1)
    expect(await receiptsOf(paymentId)).toHaveLength(2)
  })

  it('aceptar contra expirar: el apartado se confirma y la expiración ve el cambio', async () => {
    const { event } = await heldEvent({ holdExpiresAt: new Date(Date.now() - 3_600_000) })
    const payment = await prisma.payment.create({
      data: {
        eventId: event.id,
        amount: 450_000n,
        method: 'TRANSFER',
        paidAt: new Date(),
        recordedAt: new Date(Date.now() - 2 * 3_600_000),
        registeredById: 'u-seller',
        status: 'PENDING_REVIEW',
      },
    })
    const { a, b } = await race(
      event.id,
      () => accept(owner, payment.id),
      () => expireHoldIfDue(systemCtx('worker:holds.expire'), event.id),
    )
    expect(a).toMatchObject({ confirmed: true })
    expect(b).toEqual({ expired: false })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('CONFIRMED')
  })
})
```

Create `tests/db/reject-payment.test.ts`:

```ts
import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { runHoldsExpire } from '@/jobs/handlers/holds-expire'
import { systemCtx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { parseSnapshot } from '@/modules/documents/domain/snapshot'
import { registerPayment } from '@/usecases/register-payment'
import { rejectPayment } from '@/usecases/reject-payment'
import { removeTestProofFiles, stageTestProof } from '../helpers/proofs-seed'
import {
  adminOf,
  auditOf,
  owner,
  resetScheduling,
  seedHeldEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'

const REASON = 'No coincide el monto con el comprobante'
const reject = (paymentId: string, reason = REASON, ctx = owner) =>
  rejectPayment(ctx, paymentId, { idempotencyKey: randomUUID(), reason })

async function pendingOnHeld() {
  const venue = await seedVenue()
  const event = await seedHeldEvent(venue.id, { holdExpiresAt: new Date(Date.now() + 3_600_000) })
  await prisma.event.update({ where: { id: event.id }, data: { commissionRateBps: 1000 } })
  await prisma.eventLine.create({
    data: { eventId: event.id, kind: 'BASE', description: 'Renta', unitAmount: 1_500_000n, amount: 1_500_000n },
  })
  const proof = await stageTestProof(owner)
  const { paymentId } = await registerPayment(owner, event.id, {
    idempotencyKey: randomUUID(),
    amount: '4500.00',
    method: 'TRANSFER',
    proofId: proof.proofId,
  })
  return { venue, event, paymentId }
}

describe('rechazar un abono pendiente (decisión 7 de V6a)', () => {
  beforeEach(resetScheduling)
  afterEach(removeTestProofFiles)

  it('no tiene efecto contable: sin comisión, el apartado sigue y el motivo queda guardado', async () => {
    const { event, paymentId } = await pendingOnHeld()
    expect(await reject(paymentId)).toEqual({ paymentId, eventId: event.id })
    expect(await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })).toMatchObject({
      status: 'REJECTED',
    })
    expect(await prisma.paymentReview.findUniqueOrThrow({ where: { paymentId } })).toMatchObject({
      decision: 'REJECTED',
      reason: REASON,
      byId: 'u-owner',
    })
    expect(await prisma.commissionEntry.count()).toBe(0)
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('HOLD')
    expect((await auditOf(event.id)).map((a) => a.action)).toContain('payment.reject')
  })

  it('re-emite el recibo como «Rechazado» sin el motivo, y el original queda como versión anterior', async () => {
    const { paymentId } = await pendingOnHeld()
    await reject(paymentId)
    const docs = await prisma.issuedDocument.findMany({
      where: { paymentId, kind: 'RECEIPT' },
      orderBy: [{ issuedAt: 'asc' }, { id: 'asc' }],
    })
    expect(docs).toHaveLength(2)
    const snapshot = parseSnapshot(docs[1]!.dataSnapshot)
    if (snapshot.kind !== 'RECEIPT') throw new Error('se esperaba un recibo')
    expect(snapshot.receipt.reviewStatus).toBe('REJECTED')
    expect(docs[1]!.supersedesId).toBe(docs[0]!.id)
    expect(JSON.stringify(docs[1]!.dataSnapshot)).not.toContain(REASON)
    expect(snapshot.balance.collected).toBe('0')
  })

  it('si no queda otro dinero, el apartado vuelve a poder expirar', async () => {
    const { event, paymentId } = await pendingOnHeld()
    await prisma.event.update({ where: { id: event.id }, data: { holdExpiresAt: new Date(Date.now() - 1_000) } })
    expect(await runHoldsExpire(new Date())).toEqual({ checked: 0, expired: 0 })
    await reject(paymentId)
    expect(await runHoldsExpire(new Date())).toEqual({ checked: 1, expired: 1 })
    expect((await prisma.event.findUniqueOrThrow({ where: { id: event.id } })).status).toBe('EXPIRED')
  })

  it('exige motivo, respeta el alcance y el actor de sistema no rechaza', async () => {
    const { venue, paymentId } = await pendingOnHeld()
    const other = await seedVenue({ name: 'Otro salón' })
    await expect(reject(paymentId, '  ')).rejects.toMatchObject({ code: 'VALIDATION' })
    await expect(reject(paymentId, REASON, adminOf(other.id))).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(reject(paymentId, REASON, sellerOf(venue.id))).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(reject(paymentId, REASON, systemCtx('worker:prueba'))).rejects.toMatchObject({ code: 'FORBIDDEN' })
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })).status).toBe('PENDING_REVIEW')
  })

  it('CA-4: la misma clave devuelve lo mismo y no emite otro recibo', async () => {
    const { paymentId } = await pendingOnHeld()
    const input = { idempotencyKey: randomUUID(), reason: REASON }
    const first = await rejectPayment(owner, paymentId, input)
    expect(await rejectPayment(owner, paymentId, input)).toEqual(first)
    expect(await prisma.issuedDocument.count({ where: { paymentId, kind: 'RECEIPT' } })).toBe(2)
    await expect(
      rejectPayment(owner, paymentId, { ...input, reason: 'Otro motivo distinto' }),
    ).rejects.toMatchObject({ code: 'IDEMPOTENCY_MISMATCH' })
  })
})
```

- [ ] **Step 2: Correr y ver fallar**

Run: `pnpm vitest run --project db tests/db/accept-payment.test.ts tests/db/reject-payment.test.ts`
Expected: FAIL — `@/usecases/accept-payment` no existe.

- [ ] **Step 3: Esquemas y servicio**

En `src/modules/payments/schemas.ts`, al final agrega:

```ts
export const acceptPaymentSchema = z.object({ idempotencyKey: idempotencyKeySchema })
export type AcceptPaymentInput = z.input<typeof acceptPaymentSchema>

export const rejectPaymentSchema = z.object({
  idempotencyKey: idempotencyKeySchema,
  reason: reasonSchema,
})
export type RejectPaymentInput = z.input<typeof rejectPaymentSchema>
```

En `src/modules/payments/service.ts`, después de `reverse(...)`, agrega:

```ts
  /**
   * V6a / I-03: la decisión es un hecho nuevo (`PaymentReview`); el abono solo cambia de estado, y
   * solo desde `PENDING_REVIEW`. Si ya no está pendiente dice quién lo revisó.
   */
  async review(
    tx: Tx,
    p: { paymentId: string; decision: 'ACCEPTED' | 'REJECTED'; reason: string | null; byId: string },
  ): Promise<{ reviewId: string }> {
    const updated = await tx.payment.updateMany({
      where: { id: p.paymentId, status: 'PENDING_REVIEW' },
      data: { status: p.decision === 'ACCEPTED' ? 'POSTED' : 'REJECTED' },
    })
    if (updated.count !== 1) {
      const done = await tx.paymentReview.findUnique({
        where: { paymentId: p.paymentId },
        select: { by: { select: { name: true } } },
      })
      throw new ConflictError(
        'PAYMENT_ALREADY_REVIEWED',
        done ? `Ya fue revisado por ${done.by.name}` : 'Este abono ya no está en revisión',
      )
    }
    const review = await tx.paymentReview.create({
      data: { paymentId: p.paymentId, decision: p.decision, reason: p.reason, byId: p.byId },
      select: { id: true },
    })
    return { reviewId: review.id }
  },
```

- [ ] **Step 4: Casos de uso**

Create `src/usecases/accept-payment.ts`:

```ts
import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { ForbiddenError, NotFoundError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { audit } from '@/modules/audit/service'
import { lockEventInScope } from '@/modules/events/lock'
import { balanceOf, contracted } from '@/modules/payments/domain/balance'
import { assertCanRegisterPayment } from '@/modules/payments/domain/movements'
import { holdExpiredForReview } from '@/modules/payments/domain/review'
import { acceptPaymentSchema, type AcceptPaymentInput } from '@/modules/payments/schemas'
import { paymentsService } from '@/modules/payments/service'
import { parseInput } from '@/modules/scheduling/schemas'
import { autoIssueContractInTx, reissueReceiptInTx } from './issue-document'
import { EVENT_FOR_PAYMENT, settlePaymentInTx } from './post-payment'

export type AcceptPaymentResult = { paymentId: string; eventId: string; confirmed: boolean }

/**
 * D-27 / decisión 6 de V6a: aceptar cuenta el abono con la misma regla que registrarlo en efectivo
 * (estado del evento según §3.4, confirmación por anticipo, ACCRUAL con la base de este momento) y
 * emite el recibo «Aceptado». `event_id` de un pago es inmutable (trigger I-03), así que leerlo antes
 * del candado es seguro. Todo o nada, bajo el candado del evento y con idempotencia.
 */
export async function acceptPayment(
  ctx: Ctx,
  paymentId: string,
  raw: AcceptPaymentInput,
): Promise<AcceptPaymentResult> {
  authorize(ctx, 'payment.review')
  const input = parseInput(acceptPaymentSchema, raw)
  if (ctx.actor.kind !== 'user') throw new ForbiddenError()
  const actor = ctx.actor
  const head = await prisma.payment.findUnique({ where: { id: paymentId }, select: { eventId: true } })
  if (!head) throw new NotFoundError('Pago')
  const eventId = head.eventId
  return withTx(async (tx) => {
    await lockEventInScope(tx, ctx, eventId)
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'payment.accept',
        key: input.idempotencyKey,
        actorId: actorId(ctx),
        request: { paymentId },
      },
      async (): Promise<AcceptPaymentResult> => {
        const payment = await tx.payment.findUniqueOrThrow({
          where: { id: paymentId },
          select: { amount: true, status: true, recordedAt: true },
        })
        const event = await tx.event.findUniqueOrThrow({
          where: { id: eventId },
          select: EVENT_FOR_PAYMENT,
        })
        const now = new Date()
        const contractedNow = contracted(event.lines)
        const collectedBefore = await paymentsService.collectedFor(tx, eventId)
        const before = balanceOf({
          status: event.status,
          cancellationChargeAmount: event.cancellationChargeAmount,
          contracted: contractedNow,
          collected: collectedBefore,
        })
        // T-2: vencido solo por esperar la revisión cuenta como vigente si el abono se registró antes.
        const holdExpired =
          event.status === 'HOLD' &&
          holdExpiredForReview({
            holdExpiresAt: event.holdExpiresAt,
            now,
            recordedAt: payment.recordedAt,
          })
        // Si el abono ya no está pendiente, `review` responde «ya fue revisado» con quién lo hizo.
        if (payment.status === 'PENDING_REVIEW') {
          assertCanRegisterPayment({
            role: actor.role,
            status: event.status,
            holdExpired,
            amount: payment.amount,
            pending: before.pending,
          })
        }
        const { reviewId } = await paymentsService.review(tx, {
          paymentId,
          decision: 'ACCEPTED',
          reason: null,
          byId: actor.id,
        })
        const confirmed = await settlePaymentInTx(tx, ctx, {
          eventId,
          paymentId,
          amount: payment.amount,
          collectedBefore,
          contractedNow,
          event,
          confirmable: !holdExpired,
        })
        await reissueReceiptInTx(tx, ctx, { eventId, paymentId, reviewStatus: 'ACCEPTED' })
        if (confirmed) await autoIssueContractInTx(tx, ctx, eventId)
        await audit.record(tx, {
          actorId: actorId(ctx),
          actorLabel: actorLabel(ctx),
          action: 'payment.accept',
          entity: 'Event',
          entityId: eventId,
          before: { paymentId, status: 'PENDING_REVIEW' },
          after: { paymentId, status: 'POSTED', reviewId, confirmed },
        })
        return { paymentId, eventId, confirmed }
      },
    )
    return data
  })
}
```

Create `src/usecases/reject-payment.ts`:

```ts
import { actorId, actorLabel, authorize, type Ctx } from '@/lib/authz'
import { prisma, withTx } from '@/lib/db'
import { ForbiddenError, NotFoundError } from '@/lib/errors'
import { withIdempotency } from '@/lib/idempotency'
import { audit } from '@/modules/audit/service'
import { lockEventInScope } from '@/modules/events/lock'
import { rejectPaymentSchema, type RejectPaymentInput } from '@/modules/payments/schemas'
import { paymentsService } from '@/modules/payments/service'
import { parseInput } from '@/modules/scheduling/schemas'
import { reissueReceiptInTx } from './issue-document'

export type RejectPaymentResult = { paymentId: string; eventId: string }

/**
 * D-27 / decisión 7 de V6a: rechazar no tiene efecto contable (sin asiento de comisión ni cambio de
 * saldo ni de estado del evento). Guarda el motivo, que es interno y no va en el recibo «Rechazado».
 */
export async function rejectPayment(
  ctx: Ctx,
  paymentId: string,
  raw: RejectPaymentInput,
): Promise<RejectPaymentResult> {
  authorize(ctx, 'payment.review')
  const input = parseInput(rejectPaymentSchema, raw)
  if (ctx.actor.kind !== 'user') throw new ForbiddenError()
  const actor = ctx.actor
  const head = await prisma.payment.findUnique({ where: { id: paymentId }, select: { eventId: true } })
  if (!head) throw new NotFoundError('Pago')
  const eventId = head.eventId
  return withTx(async (tx) => {
    await lockEventInScope(tx, ctx, eventId)
    const { data } = await withIdempotency(
      tx,
      {
        scope: 'payment.reject',
        key: input.idempotencyKey,
        actorId: actorId(ctx),
        request: { paymentId, reason: input.reason },
      },
      async (): Promise<RejectPaymentResult> => {
        const { reviewId } = await paymentsService.review(tx, {
          paymentId,
          decision: 'REJECTED',
          reason: input.reason,
          byId: actor.id,
        })
        await reissueReceiptInTx(tx, ctx, { eventId, paymentId, reviewStatus: 'REJECTED' })
        await audit.record(tx, {
          actorId: actorId(ctx),
          actorLabel: actorLabel(ctx),
          action: 'payment.reject',
          entity: 'Event',
          entityId: eventId,
          before: { paymentId, status: 'PENDING_REVIEW' },
          after: { paymentId, status: 'REJECTED', reviewId },
          reason: input.reason,
        })
        return { paymentId, eventId }
      },
    )
    return data
  })
}
```

- [ ] **Step 5: Correr y ver pasar**

Run: `pnpm typecheck && pnpm lint && pnpm vitest run --project db tests/db/accept-payment.test.ts tests/db/reject-payment.test.ts tests/db/ca12-commissions.test.ts tests/db/register-payment-review.test.ts`
Expected: PASS, exit 0. En las pruebas de carrera, si el orden de las dos operaciones difiere del esperado (el candado de PostgreSQL es FIFO por solicitud), vuelve a correrlas una vez; si fallan de forma estable, **no relajes la aserción**: reporta cómo se ordenaron.

- [ ] **Step 6: Commit**

```bash
git add src tests
git commit -m "feat(payments): aceptar y rechazar abonos pendientes con recibo re-emitido" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Consultas de revisión y datos del evento

**Files:**
- Create: `src/modules/payments/review-queries.ts`
- Modify: `src/modules/payments/queries.ts`
- Test: `tests/db/review-queries.test.ts` (nuevo)

**Interfaces:**
- Consumes: `paymentAvailability`, `holdExpiredForReview`, `balanceOf`, `minDeposit`, `depositRuleFor`, `paymentsQueries.collectedByEvents`.
- Produces:
  - `reviewQueries.queue(ctx, venueId?): Promise<ReviewItem[]>`; `reviewQueries.count(ctx, venueId?): Promise<number>`; `reviewQueries.holdsExpiredInReview(ctx, venueId?): Promise<{ eventId: string; customerName: string; eventDate: string }[]>`. Las tres exigen `payment.review`.
  - `ReviewItem` (campos en el Step 3).
  - `PaymentRow` gana `review: { decision: 'ACCEPTED' | 'REJECTED'; at: Date; reason: string | null; byName: string } | null` y `hasProof: boolean`; `EventMoney` gana `inReview: Cents`.

- [ ] **Step 1: Escribir la prueba que falla**

Create `tests/db/review-queries.test.ts`:

```ts
import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { paymentsQueries } from '@/modules/payments/queries'
import { reviewQueries } from '@/modules/payments/review-queries'
import { acceptPayment } from '@/usecases/accept-payment'
import { registerPayment } from '@/usecases/register-payment'
import { rejectPayment } from '@/usecases/reject-payment'
import { removeTestProofFiles, stageTestProof } from '../helpers/proofs-seed'
import {
  adminOf,
  owner,
  resetScheduling,
  seedEvent,
  seedHeldEvent,
  seedVenue,
  sellerOf,
} from '../helpers/scheduling-seed'

async function heldEvent(venueId: string, eventDate: string, holdExpiresAt = new Date(Date.now() + 3_600_000)) {
  const event = await seedHeldEvent(venueId, { eventDate, holdExpiresAt })
  await prisma.eventLine.create({
    data: { eventId: event.id, kind: 'BASE', description: 'Renta', unitAmount: 1_500_000n, amount: 1_500_000n },
  })
  return event
}
async function transfer(eventId: string, amount: string) {
  const proof = await stageTestProof(owner)
  return registerPayment(owner, eventId, {
    idempotencyKey: randomUUID(),
    amount,
    method: 'TRANSFER',
    proofId: proof.proofId,
  })
}

describe('cola de revisión (decisión 16 de V6a)', () => {
  beforeEach(resetScheduling)
  afterEach(removeTestProofFiles)

  it('lista solo lo pendiente, del más antiguo al más nuevo, con el efecto de aceptar', async () => {
    const venue = await seedVenue()
    const first = await heldEvent(venue.id, '2030-03-16')
    const second = await heldEvent(venue.id, '2030-03-17')
    const a = await transfer(first.id, '4500.00')
    const b = await transfer(second.id, '1000.00')
    await registerPayment(owner, second.id, { idempotencyKey: randomUUID(), amount: '10.00', method: 'CASH' })

    const queue = await reviewQueries.queue(owner)
    expect(queue.map((i) => i.id)).toEqual([a.paymentId, b.paymentId])
    expect(queue[0]).toMatchObject({
      eventId: first.id,
      venueName: 'Salón Jardín',
      eventDate: '2030-03-16',
      amount: 450_000n,
      method: 'TRANSFER',
      proofKind: 'IMAGE',
      registeredByName: 'Dueña',
      effect: {
        collected: 0n,
        pendingAfter: 1_050_000n,
        creditAfter: 0n,
        minDeposit: 450_000n,
        confirms: true,
        blockedMessage: null,
      },
    })
    expect(queue[1]!.effect).toMatchObject({ confirms: false, blockedMessage: null })
    expect(await reviewQueries.count(owner)).toBe(2)

    await acceptPayment(owner, a.paymentId, { idempotencyKey: randomUUID() })
    await rejectPayment(owner, b.paymentId, { idempotencyKey: randomUUID(), reason: 'No coincide' })
    expect(await reviewQueries.queue(owner)).toEqual([])
    expect(await reviewQueries.count(owner)).toBe(0)
  })

  it('avisa cuando el abono ya no se puede aceptar', async () => {
    const venue = await seedVenue()
    const cancelled = await seedEvent(venue.id, { status: 'CANCELLED', eventDate: '2030-04-01' })
    await prisma.event.update({ where: { id: cancelled.id }, data: { cancellationChargeAmount: 200_000n } })
    await prisma.payment.create({
      data: {
        eventId: cancelled.id,
        amount: 300_000n,
        method: 'OTHER',
        paidAt: new Date(),
        registeredById: 'u-owner',
        status: 'PENDING_REVIEW',
      },
    })
    const lateHold = await heldEvent(venue.id, '2030-04-02', new Date(Date.now() - 3_600_000))
    await prisma.payment.create({
      data: {
        eventId: lateHold.id,
        amount: 450_000n,
        method: 'TRANSFER',
        paidAt: new Date(),
        registeredById: 'u-owner',
        status: 'PENDING_REVIEW',
      },
    })
    const items = await reviewQueries.queue(owner)
    const byEvent = new Map(items.map((i) => [i.eventId, i]))
    expect(byEvent.get(cancelled.id)!.effect.blockedMessage).toContain('cargo pendiente')
    expect(byEvent.get(lateHold.id)!.effect.blockedMessage).toContain('Extender apartado')
    expect(byEvent.get(lateHold.id)!.effect.confirms).toBe(false)
  })

  it('CA-1: el Administrador solo ve sus salones, el filtro respeta el alcance y V no entra', async () => {
    const mine = await seedVenue({ name: 'Mi salón' })
    const theirs = await seedVenue({ name: 'Su salón' })
    const mineEvent = await heldEvent(mine.id, '2030-05-01')
    const theirEvent = await heldEvent(theirs.id, '2030-05-02')
    await transfer(mineEvent.id, '100.00')
    await transfer(theirEvent.id, '100.00')
    const admin = adminOf(mine.id)
    expect((await reviewQueries.queue(admin)).map((i) => i.eventId)).toEqual([mineEvent.id])
    expect(await reviewQueries.count(admin)).toBe(1)
    expect(await reviewQueries.queue(admin, theirs.id)).toEqual([])
    expect((await reviewQueries.queue(owner, theirs.id)).map((i) => i.eventId)).toEqual([theirEvent.id])
    await expect(reviewQueries.queue(sellerOf(mine.id))).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(reviewQueries.count(sellerOf(mine.id))).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })

  it('apartados vencidos con abono solo en revisión', async () => {
    const venue = await seedVenue()
    const stuck = await heldEvent(venue.id, '2030-06-01', new Date(Date.now() - 3_600_000))
    const paid = await heldEvent(venue.id, '2030-06-02', new Date(Date.now() - 3_600_000))
    const live = await heldEvent(venue.id, '2030-06-03')
    for (const e of [stuck, paid, live]) {
      await prisma.payment.create({
        data: {
          eventId: e.id,
          amount: 100_000n,
          method: 'TRANSFER',
          paidAt: new Date(),
          registeredById: 'u-owner',
          status: 'PENDING_REVIEW',
        },
      })
    }
    await prisma.payment.create({
      data: {
        eventId: paid.id,
        amount: 50_000n,
        method: 'CASH',
        paidAt: new Date(),
        registeredById: 'u-owner',
        status: 'POSTED',
      },
    })
    const rows = await reviewQueries.holdsExpiredInReview(owner)
    expect(rows.map((r) => r.eventId)).toEqual([stuck.id])
    expect(rows[0]).toMatchObject({ customerName: expect.any(String), eventDate: '2030-06-01' })
  })
})

describe('forEvent con el estado de revisión', () => {
  beforeEach(resetScheduling)
  afterEach(removeTestProofFiles)

  it('trae el estado, quién revisó, si tiene comprobante y el dinero en revisión', async () => {
    const venue = await seedVenue()
    const event = await heldEvent(venue.id, '2030-07-01')
    const pendingPayment = await transfer(event.id, '1000.00')
    const rejected = await transfer(event.id, '200.00')
    await rejectPayment(owner, rejected.paymentId, { idempotencyKey: randomUUID(), reason: 'Ilegible' })
    const cash = await registerPayment(owner, event.id, { idempotencyKey: randomUUID(), amount: '50.00', method: 'CASH' })

    const view = await paymentsQueries.forEvent(owner, event.id)
    expect(view.money.inReview).toBe(100_000n)
    expect(view.money.balance.collected).toBe(5_000n)
    const byId = new Map(view.payments.map((p) => [p.id, p]))
    expect(byId.get(pendingPayment.paymentId)).toMatchObject({ status: 'PENDING_REVIEW', review: null, hasProof: true })
    expect(byId.get(rejected.paymentId)).toMatchObject({
      status: 'REJECTED',
      hasProof: true,
      review: { decision: 'REJECTED', reason: 'Ilegible', byName: 'Dueña' },
    })
    expect(byId.get(cash.paymentId)).toMatchObject({ status: 'POSTED', review: null, hasProof: false })
  })
})
```

- [ ] **Step 2: Correr y ver fallar**

Run: `pnpm vitest run --project db tests/db/review-queries.test.ts`
Expected: FAIL — `@/modules/payments/review-queries` no existe.

- [ ] **Step 3: Crear `review-queries.ts`**

Create `src/modules/payments/review-queries.ts`:

```ts
import type { EventStatus } from '@/generated/prisma/enums'
import { authorize, scopeFilter, type Ctx } from '@/lib/authz'
import { prisma } from '@/lib/db'
import { ForbiddenError } from '@/lib/errors'
import { formatMoney, type Cents } from '@/lib/money'
import { balanceOf, contracted, depositRuleFor, minDeposit } from './domain/balance'
import { paymentAvailability } from './domain/movements'
import { holdExpiredForReview, type PaymentMethodName } from './domain/review'
import { paymentsQueries } from './queries'

export type ReviewItem = {
  id: string
  eventId: string
  venueId: string
  venueName: string
  customerName: string
  eventDate: string
  timeZone: string
  eventStatus: EventStatus
  amount: Cents
  method: PaymentMethodName
  paidAt: Date
  recordedAt: Date
  reference: string | null
  note: string | null
  registeredByName: string
  proofKind: 'IMAGE' | 'PDF' | null
  /** Lo que pasaría al aceptar: el revisor lo lee antes de decidir. */
  effect: {
    collected: Cents
    pendingAfter: Cents
    creditAfter: Cents
    minDeposit: Cents | null
    confirms: boolean
    /** Por qué ya no se puede aceptar (se puede rechazar con motivo); `null` si se puede. */
    blockedMessage: string | null
  }
}

/** Alcance del usuario más el filtro de salón de la URL, que nunca se confía por sí solo (CA-1). */
function eventScope(ctx: Ctx, venueId: string | undefined) {
  const scope = scopeFilter(ctx)
  if (!venueId) return scope
  if (ctx.venueIds === 'ALL') return { venueId }
  return { venueId: { in: ctx.venueIds.filter((id) => id === venueId) } }
}

export const reviewQueries = {
  /** Decisión 16: abonos `PENDING_REVIEW` en alcance, del más antiguo al más nuevo. */
  async queue(ctx: Ctx, venueId?: string): Promise<ReviewItem[]> {
    authorize(ctx, 'payment.review')
    if (ctx.actor.kind !== 'user') throw new ForbiddenError()
    const role = ctx.actor.role
    const rows = await prisma.payment.findMany({
      where: { status: 'PENDING_REVIEW', event: eventScope(ctx, venueId) },
      orderBy: [{ recordedAt: 'asc' }, { id: 'asc' }],
      include: {
        registeredBy: { select: { name: true } },
        proof: { select: { kind: true } },
        event: {
          select: {
            venueId: true,
            status: true,
            holdExpiresAt: true,
            eventDate: true,
            timeZone: true,
            cancellationChargeAmount: true,
            customer: { select: { name: true } },
            venue: { select: { name: true, depositRuleType: true, depositRuleValue: true } },
            lines: { where: { removedAt: null }, select: { amount: true } },
          },
        },
      },
    })
    if (rows.length === 0) return []
    const settings = await prisma.settings.findUniqueOrThrow({ where: { id: 1 } })
    const collectedByEvent = await paymentsQueries.collectedByEvents([
      ...new Set(rows.map((r) => r.eventId)),
    ])
    const now = new Date()
    return rows.map((r) => {
      const e = r.event
      const contractedNow = contracted(e.lines)
      const collectedNow = collectedByEvent.get(r.eventId) ?? 0n
      const balance = balanceOf({
        status: e.status,
        cancellationChargeAmount: e.cancellationChargeAmount,
        contracted: contractedNow,
        collected: collectedNow,
      })
      const holdExpired =
        e.status === 'HOLD' &&
        holdExpiredForReview({ holdExpiresAt: e.holdExpiresAt, now, recordedAt: r.recordedAt })
      const availability = paymentAvailability({ role, status: e.status, holdExpired })
      let blockedMessage = availability.allowed ? null : availability.message
      if (availability.allowed && e.status === 'CANCELLED' && r.amount > balance.pending) {
        blockedMessage = `El abono pasa del cargo pendiente (${formatMoney(balance.pending)}). No se puede aceptar; puedes rechazarlo con motivo.`
      }
      const min = minDeposit(depositRuleFor(e.venue, settings), contractedNow)
      const after = collectedNow + r.amount
      return {
        id: r.id,
        eventId: r.eventId,
        venueId: e.venueId,
        venueName: e.venue.name,
        customerName: e.customer.name,
        eventDate: e.eventDate,
        timeZone: e.timeZone,
        eventStatus: e.status,
        amount: r.amount,
        method: r.method,
        paidAt: r.paidAt,
        recordedAt: r.recordedAt,
        reference: r.reference,
        note: r.note,
        registeredByName: r.registeredBy.name,
        proofKind: r.proof?.kind ?? null,
        effect: {
          collected: collectedNow,
          pendingAfter: balance.exigible > after ? balance.exigible - after : 0n,
          creditAfter: after > balance.exigible ? after - balance.exigible : 0n,
          minDeposit: min,
          confirms:
            blockedMessage === null &&
            e.status === 'HOLD' &&
            !holdExpired &&
            min !== null &&
            after >= min,
          blockedMessage,
        },
      }
    })
  },

  async count(ctx: Ctx, venueId?: string): Promise<number> {
    authorize(ctx, 'payment.review')
    return prisma.payment.count({
      where: { status: 'PENDING_REVIEW', event: eventScope(ctx, venueId) },
    })
  },

  /** Pendientes de P/A en Inicio (decisión 5): HOLD vencido con dinero solo en revisión y cobrado 0. */
  async holdsExpiredInReview(
    ctx: Ctx,
    venueId?: string,
  ): Promise<{ eventId: string; customerName: string; eventDate: string }[]> {
    authorize(ctx, 'payment.review')
    const events = await prisma.event.findMany({
      where: {
        status: 'HOLD',
        holdExpiresAt: { lte: new Date() },
        payments: { some: { status: 'PENDING_REVIEW' } },
        ...eventScope(ctx, venueId),
      },
      select: { id: true, eventDate: true, customer: { select: { name: true } } },
      orderBy: [{ eventDate: 'asc' }, { id: 'asc' }],
    })
    const collected = await paymentsQueries.collectedByEvents(events.map((e) => e.id))
    return events
      .filter((e) => (collected.get(e.id) ?? 0n) === 0n)
      .map((e) => ({ eventId: e.id, customerName: e.customer.name, eventDate: e.eventDate }))
  },
}
```

- [ ] **Step 4: Ampliar `paymentsQueries.forEvent`**

En `src/modules/payments/queries.ts`:

(a) En `type PaymentRow` agrega, debajo de `reversal: …`:

```ts
  review: { decision: 'ACCEPTED' | 'REJECTED'; at: Date; reason: string | null; byName: string } | null
  hasProof: boolean
```
y en `type EventMoney` agrega `inReview: Cents`:

```ts
export type EventMoney = {
  balance: Balance
  minDeposit: Cents | null
  indicators: Indicators
  /** V6a: dinero de abonos `PENDING_REVIEW`; informativo, no resta del pendiente. */
  inReview: Cents
}
```

(b) En el `include` de `prisma.payment.findMany` de `forEvent`, debajo de `reversal: { select: { at: true, reason: true } },` agrega:

```ts
          review: {
            select: { decision: true, at: true, reason: true, by: { select: { name: true } } },
          },
          proof: { select: { id: true } },
```

(c) En el objeto `money` devuelto, debajo de `minDeposit: min,` agrega `inReview: inReviewNow,`.

(d) En el `payments: rows.map((r) => ({ … }))`, debajo de `reversal: r.reversal,` agrega:

```ts
        review: r.review
          ? { decision: r.review.decision, at: r.review.at, reason: r.review.reason, byName: r.review.by.name }
          : null,
        hasProof: r.proof !== null,
```

- [ ] **Step 5: Correr y ver pasar**

Run: `pnpm typecheck && pnpm lint && pnpm vitest run --project db tests/db/review-queries.test.ts tests/db/payments-queries.test.ts tests/db/ca1-isolation.test.ts`
Expected: PASS, exit 0. `pnpm typecheck` puede marcar `src/app/(app)/eventos/[id]/page.tsx` por los campos nuevos de `PaymentRow`/`EventMoney` solo si el tipo de `payments` de la vista los exige; no los exige todavía (la Task 9 los consume), así que debe pasar.

- [ ] **Step 6: Commit**

```bash
git add src tests
git commit -m "feat(payments): consultas de la cola de revisión y estado de revisión en el detalle del evento" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 9: Pantalla del evento — comprobante, «En revisión» y cabecera

**Files:**
- Create: `src/app/(app)/eventos/[id]/upload-proof.ts`, `src/app/(app)/eventos/[id]/proof-field.tsx`
- Modify: `src/app/(app)/payment-form.ts`, `src/app/(app)/eventos/[id]/payment-fields.tsx` (reescritura), `src/app/(app)/eventos/[id]/payments-tab.tsx`, `src/app/(app)/eventos/[id]/event-header.tsx`, `src/app/(app)/eventos/[id]/page.tsx`, `src/app/(app)/eventos/[id]/actions.ts`
- Test: `tests/unit/payment-form.test.ts` (nuevo), `tests/unit/proof-upload-check.test.ts` (nuevo)

**Interfaces:**
- Consumes: `PROOF_MAX_UPLOAD_BYTES`, `PROOF_ACCEPT` (Task 3); `POST /api/payment-proofs` (Task 4) → `{ proofId, kind, bytes }` (201) o `{ error, message }`; `paymentsQueries.forEvent` con `review`, `hasProof` y `money.inReview` (Task 8); `PAYMENT_METHOD_LABEL` (Task 2).
- Produces:
  - `checkProofFile(file: { size: number; type: string }): string | null` y `uploadProof(file: File, onProgress: (percent: number) => void): Promise<{ ok: true; proofId: string } | { ok: false; message: string }>`.
  - `<ProofField prefix={'' | 'pay'} />`: sube al elegir el archivo, escribe un `<input type="hidden" name="proofId"|"payProofId">` y bloquea el envío del formulario mientras no esté listo.
  - `PaymentFields` acepta `onMethodChange?: (method: PaymentMethodName) => void` y muestra `ProofField` con Transferencia y «Depósito u otro».
  - `readPaymentFields(fd, prefix)` lee `proofId` / `payProofId`.
  - `PaymentView` gana `review: { decision; on; reason; byName } | null` y `hasProof`; `MoneyView` gana `inReview` y `apartadoVencidoEnRevision`.

- [ ] **Step 1: Escribir las pruebas que fallan**

Create `tests/unit/payment-form.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { paymentFieldName, readPaymentFields } from '@/app/(app)/payment-form'

function form(entries: Record<string, string>): FormData {
  const fd = new FormData()
  for (const [key, value] of Object.entries(entries)) fd.set(key, value)
  return fd
}

describe('campos de un abono en el formulario', () => {
  it('el comprobante usa proofId, o payProofId en los formularios combinados', () => {
    expect(paymentFieldName('', 'proofId')).toBe('proofId')
    expect(paymentFieldName('pay', 'proofId')).toBe('payProofId')
  })

  it('lee el comprobante ya subido y lo omite si está vacío', () => {
    expect(
      readPaymentFields(form({ amount: '4500', method: 'TRANSFER', proofId: 'abc123' })),
    ).toEqual({ amount: '4500', method: 'TRANSFER', proofId: 'abc123' })
    expect(
      readPaymentFields(form({ payAmount: '10', payMethod: 'OTHER', payProofId: 'xyz' }), 'pay'),
    ).toEqual({ amount: '10', method: 'OTHER', proofId: 'xyz' })
    expect(readPaymentFields(form({ amount: '10', method: 'CASH', proofId: '  ' }))).toEqual({
      amount: '10',
      method: 'CASH',
    })
  })
})
```

Create `tests/unit/proof-upload-check.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { checkProofFile } from '@/app/(app)/eventos/[id]/upload-proof'

describe('revisión del archivo antes de subirlo', () => {
  it('acepta imágenes JPEG, PNG y WebP y PDF dentro del peso', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']) {
      expect(checkProofFile({ size: 1_000_000, type })).toBeNull()
    }
  })

  it('rechaza vacío, más de 10 MB y otros tipos (el servidor decide por los bytes igualmente)', () => {
    expect(checkProofFile({ size: 0, type: 'image/png' })).toBe('El archivo está vacío')
    expect(checkProofFile({ size: 10 * 1024 * 1024 + 1, type: 'image/png' })).toBe(
      'El comprobante no puede pasar de 10 MB',
    )
    expect(checkProofFile({ size: 100, type: 'image/heic' })).toBe(
      'Usa una imagen JPEG, PNG o WebP, o un PDF',
    )
    expect(checkProofFile({ size: 100, type: '' })).toBe('Usa una imagen JPEG, PNG o WebP, o un PDF')
  })
})
```

- [ ] **Step 2: Correr y ver fallar**

Run: `pnpm vitest run --project unit tests/unit/payment-form.test.ts tests/unit/proof-upload-check.test.ts`
Expected: FAIL — `upload-proof` no existe y `readPaymentFields` no lee `proofId`.

- [ ] **Step 3: Lectura de campos y subida**

Replace the whole content of `src/app/(app)/payment-form.ts` with:

```ts
import type { PaymentInput } from '@/modules/payments/schemas'

type Field = 'amount' | 'method' | 'paidOn' | 'reference' | 'note' | 'proofId'

/** `pay` + campo produce `payAmount`, `payMethod`, …; sin prefijo, el nombre del campo. */
export function paymentFieldName(prefix: '' | 'pay', field: Field): string {
  return prefix ? `${prefix}${field[0]!.toUpperCase()}${field.slice(1)}` : field
}

/** Lee los campos de `PaymentFields`. Con `prefix = 'pay'` (formularios combinados) son `payAmount`… */
export function readPaymentFields(fd: FormData, prefix: '' | 'pay' = ''): PaymentInput {
  const text = (field: Field) => String(fd.get(paymentFieldName(prefix, field)) ?? '').trim()
  return {
    amount: text('amount'),
    method: text('method') as PaymentInput['method'],
    ...(text('paidOn') ? { paidOn: text('paidOn') } : {}),
    ...(text('reference') ? { reference: text('reference') } : {}),
    ...(text('note') ? { note: text('note') } : {}),
    ...(text('proofId') ? { proofId: text('proofId') } : {}),
  }
}
```

Create `src/app/(app)/eventos/[id]/upload-proof.ts`:

```ts
import { PROOF_MAX_UPLOAD_BYTES } from '@/modules/payments/domain/proof-file'

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']

/** Aviso temprano para no subir 10 MB que el servidor va a rechazar; el servidor decide por los bytes. */
export function checkProofFile(file: { size: number; type: string }): string | null {
  if (file.size === 0) return 'El archivo está vacío'
  if (file.size > PROOF_MAX_UPLOAD_BYTES) return 'El comprobante no puede pasar de 10 MB'
  if (!ALLOWED_TYPES.includes(file.type)) return 'Usa una imagen JPEG, PNG o WebP, o un PDF'
  return null
}

export type UploadResult = { ok: true; proofId: string } | { ok: false; message: string }

const NOT_SAVED = 'No se pudo subir el comprobante. No se guardó nada.'

/**
 * Decisión 11, paso 1. `XMLHttpRequest` y no `fetch` para tener el avance de la subida. Nunca lanza:
 * cualquier fallo vuelve como mensaje y no deja nada guardado.
 */
export function uploadProof(file: File, onProgress: (percent: number) => void): Promise<UploadResult> {
  return new Promise((resolve) => {
    const fail = (message: string) => resolve({ ok: false, message })
    const request = new XMLHttpRequest()
    request.open('POST', '/api/payment-proofs')
    request.responseType = 'json'
    request.timeout = 120_000
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100))
    }
    request.onerror = () =>
      fail('No se pudo subir el comprobante. Revisa tu conexión: no se guardó nada.')
    request.ontimeout = () => fail('La subida tardó demasiado. Inténtalo de nuevo: no se guardó nada.')
    request.onload = () => {
      const body = request.response as { proofId?: string; message?: string } | null
      if (request.status === 201 && body?.proofId) resolve({ ok: true, proofId: body.proofId })
      else fail(body?.message ?? NOT_SAVED)
    }
    const form = new FormData()
    form.set('file', file)
    request.send(form)
  })
}
```

- [ ] **Step 4: Componente del comprobante**

Create `src/app/(app)/eventos/[id]/proof-field.tsx`:

```tsx
'use client'

import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react'
import { Field, controlClass } from '@/components/ui/field'
import { PROOF_ACCEPT } from '@/modules/payments/domain/proof-file'
import { paymentFieldName } from '../../payment-form'
import { checkProofFile, uploadProof } from './upload-proof'

type State =
  | { kind: 'idle' }
  | { kind: 'uploading'; percent: number }
  | { kind: 'ready'; proofId: string; name: string }
  | { kind: 'error'; message: string }

/**
 * Decisión 11, paso 1, en pantalla. Sube el archivo apenas se elige y guarda solo el `proofId` en un
 * campo oculto. El `<input type="file">` **no lleva `name`**: el archivo nunca viaja en la Server
 * Action (toparía con el límite de 1 MB). El navegador no deja enviar el formulario mientras el
 * comprobante no esté listo (`setCustomValidity`), y `useSubmit` lo vacía al tener éxito.
 */
export function ProofField({ prefix }: { prefix: '' | 'pay' }) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [state, setState] = useState<State>({ kind: 'idle' })

  useEffect(() => {
    input.current?.setCustomValidity(
      state.kind === 'ready'
        ? ''
        : state.kind === 'uploading'
          ? 'Espera a que termine la subida del comprobante'
          : 'Adjunta el comprobante del abono',
    )
  }, [state])

  // `useSubmit` hace `form.reset()` tras un éxito: el comprobante ya se usó y hay que pedir otro.
  useEffect(() => {
    const form = input.current?.form
    if (!form) return
    const reset = () => setState({ kind: 'idle' })
    form.addEventListener('reset', reset)
    return () => form.removeEventListener('reset', reset)
  }, [])

  async function onChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) {
      setState({ kind: 'idle' })
      return
    }
    const problem = checkProofFile(file)
    if (problem) {
      setState({ kind: 'error', message: problem })
      return
    }
    setState({ kind: 'uploading', percent: 0 })
    const result = await uploadProof(file, (percent) => setState({ kind: 'uploading', percent }))
    setState(
      result.ok
        ? { kind: 'ready', proofId: result.proofId, name: file.name }
        : { kind: 'error', message: result.message },
    )
  }

  return (
    <div className="grid gap-1.5">
      <Field
        label="Comprobante (imagen o PDF)"
        htmlFor={`proof-${id}`}
        hint="Foto o captura de la transferencia o de la ficha de depósito. Hasta 10 MB."
        error={state.kind === 'error' ? state.message : null}
      >
        <input ref={input} type="file" accept={PROOF_ACCEPT} onChange={onChange} className={controlClass} />
      </Field>
      <input
        type="hidden"
        name={paymentFieldName(prefix, 'proofId')}
        value={state.kind === 'ready' ? state.proofId : ''}
      />
      <p aria-live="polite" className="text-sm">
        {state.kind === 'uploading' ? `Subiendo el comprobante… ${state.percent}%` : null}
        {state.kind === 'ready' ? `Comprobante listo: ${state.name}` : null}
      </p>
    </div>
  )
}
```

- [ ] **Step 5: `PaymentFields` con método controlado**

Replace the whole content of `src/app/(app)/eventos/[id]/payment-fields.tsx` with:

```tsx
'use client'

import { useEffect, useRef, useState } from 'react'
import { Field, controlClass } from '@/components/ui/field'
import { PAYMENT_METHOD_LABEL } from '@/modules/payments/domain/labels'
import { requiresProof, type PaymentMethodName } from '@/modules/payments/domain/review'
import { paymentFieldName } from '../../payment-form'
import { ProofField } from './proof-field'

type FieldName = 'amount' | 'method' | 'paidOn' | 'reference' | 'note'

/**
 * Campos de un abono (§7.2). Los usan "Registrar abono" y los formularios combinados de Apartar y
 * Extender (`prefix = 'pay'`). El importe es controlado para mostrar el saldo resultante, y el método
 * también: con Transferencia y «Depósito u otro» aparece el comprobante (D-27) y el formulario avisa
 * al padre (`onMethodChange`) para que diga que el abono quedará «En revisión».
 */
export function PaymentFields({
  prefix = '',
  amount,
  onAmountChange,
  onMethodChange,
  canBackdate,
  today,
}: {
  prefix?: '' | 'pay'
  amount: string
  onAmountChange: (value: string) => void
  onMethodChange?: (method: PaymentMethodName) => void
  canBackdate: boolean
  today: string
}) {
  const name = (field: FieldName) => paymentFieldName(prefix, field)
  const [method, setMethod] = useState<PaymentMethodName>('CASH')
  const select = useRef<HTMLSelectElement>(null)

  // `form.reset()` (tras un éxito) deja el `<select>` en Efectivo: el estado lo sigue.
  useEffect(() => {
    const form = select.current?.form
    if (!form) return
    const reset = () => {
      setMethod('CASH')
      onMethodChange?.('CASH')
    }
    form.addEventListener('reset', reset)
    return () => form.removeEventListener('reset', reset)
  }, [onMethodChange])

  return (
    <>
      <Field label="Importe" htmlFor="payme-1">
        <input
          name={name('amount')}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          required
          placeholder="0.00"
          value={amount}
          onChange={(e) => onAmountChange(e.target.value)}
          className={controlClass}
        />
      </Field>
      <Field label="Método" htmlFor="payme-2">
        <select
          ref={select}
          name={name('method')}
          value={method}
          onChange={(e) => {
            const next = e.target.value as PaymentMethodName
            setMethod(next)
            onMethodChange?.(next)
          }}
          className={controlClass}
        >
          <option value="CASH">{PAYMENT_METHOD_LABEL.CASH}</option>
          <option value="TRANSFER">{PAYMENT_METHOD_LABEL.TRANSFER}</option>
          <option value="OTHER">{PAYMENT_METHOD_LABEL.OTHER}</option>
        </select>
      </Field>
      {requiresProof(method) ? <ProofField prefix={prefix} /> : null}
      {canBackdate ? (
        <label className="grid gap-1">
          <span>Fecha efectiva</span>
          <input name={name('paidOn')} type="date" max={today} className={controlClass} />
          <span className="text-sm text-muted-foreground">Déjala vacía si el abono es de hoy.</span>
        </label>
      ) : (
        <p className="text-sm text-muted-foreground">Fecha efectiva: hoy.</p>
      )}
      <Field label="Referencia (opcional)" htmlFor="payme-3">
        <input
          name={name('reference')}
          maxLength={120}
          autoComplete="off"
          className={controlClass}
        />
      </Field>
      <Field label="Nota (opcional)" htmlFor="payme-4">
        <input name={name('note')} maxLength={500} autoComplete="off" className={controlClass} />
      </Field>
    </>
  )
}
```

- [ ] **Step 6: Pestaña Pagos**

En `src/app/(app)/eventos/[id]/payments-tab.tsx` aplica estos cambios (cada uno es un reemplazo de texto exacto o de una función completa):

(a) Imports: reemplaza la línea `import type { PaymentStatusName } from '@/modules/payments/domain/review'` por

```tsx
import { PAYMENT_METHOD_LABEL } from '@/modules/payments/domain/labels'
import type { PaymentMethodName, PaymentStatusName } from '@/modules/payments/domain/review'
```

(b) Borra la constante local `const METHOD_LABEL = { CASH: 'Efectivo', TRANSFER: 'Transferencia', OTHER: 'Otro' } as const` (y su línea en blanco).

(c) En `MoneyView`, reemplaza
```tsx
  apartadoVencidoConAbono: boolean
  liquidacionVencida: boolean
```
por
```tsx
  apartadoVencidoConAbono: boolean
  apartadoVencidoEnRevision: boolean
  inReview: string
  liquidacionVencida: boolean
```

(d) En `PaymentView`, reemplaza
```tsx
  reversal: { on: string; reason: string } | null
  available: string
```
por
```tsx
  reversal: { on: string; reason: string } | null
  review: { decision: 'ACCEPTED' | 'REJECTED'; on: string; reason: string | null; byName: string } | null
  hasProof: boolean
  available: string
```

(e) En `RefundForm`, en el `<select name="method" …>` de la devolución, reemplaza
```tsx
          <option value="TRANSFER">Transferencia</option>
          <option value="OTHER">Otro</option>
```
por
```tsx
          <option value="TRANSFER">Transferencia</option>
          <option value="OTHER">Depósito u otro</option>
```

(f) Reemplaza la función completa `PaymentItem` (desde `function PaymentItem({` hasta la llave que la cierra, justo antes de `function RegisterPaymentForm`) por:

```tsx
function PaymentItem({
  eventId,
  payment,
  documents,
  canReverse,
  canRefund,
  refundAllowed,
  canBackdate,
  today,
}: {
  eventId: string
  payment: PaymentView
  documents: DocumentsView
  canReverse: boolean
  canRefund: boolean
  refundAllowed: boolean
  canBackdate: boolean
  today: string
}) {
  const posted = payment.status === 'POSTED'
  const reversed = payment.status === 'REVERSED'
  const pendingReview = payment.status === 'PENDING_REVIEW'
  const rejected = payment.status === 'REJECTED'
  return (
    <li className="border-t border-border py-3">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-semibold [overflow-wrap:anywhere]">
          {formatShortDate(payment.paidOn as LocalDate)}
        </p>
        <p
          className={`whitespace-nowrap tabular-nums ${reversed || rejected ? 'line-through' : ''}`}
        >
          {formatMoney(BigInt(payment.amount))}
        </p>
      </div>
      <p className="mt-0.5 text-sm text-muted-foreground [overflow-wrap:anywhere]">
        {PAYMENT_METHOD_LABEL[payment.method]} · {payment.registeredByName}
        {payment.reference ? ` · ${payment.reference}` : ''}
      </p>
      {pendingReview ? (
        <p className="text-sm font-semibold text-warning">
          En revisión · todavía no cuenta como cobrado
        </p>
      ) : null}
      {rejected && payment.review ? (
        <p className="text-sm font-semibold text-destructive [overflow-wrap:anywhere]">
          Rechazado el {formatShortDate(payment.review.on as LocalDate)} · Motivo:{' '}
          {payment.review.reason}
        </p>
      ) : null}
      {posted && payment.review?.decision === 'ACCEPTED' ? (
        <p className="text-sm text-muted-foreground">
          Aceptado el {formatShortDate(payment.review.on as LocalDate)} por {payment.review.byName}
        </p>
      ) : null}
      {payment.recordedOn !== payment.paidOn ? (
        <p className="text-sm text-muted-foreground">
          Registrado el {formatShortDate(payment.recordedOn as LocalDate)}
        </p>
      ) : null}
      {payment.note ? <p className="text-sm">{payment.note}</p> : null}
      {payment.reversal ? (
        <p className="text-sm font-semibold text-destructive">
          Anulado el {formatShortDate(payment.reversal.on as LocalDate)} · Motivo:{' '}
          {payment.reversal.reason}
        </p>
      ) : null}
      {payment.hasProof ? (
        <a
          href={`/api/payment-proofs/${payment.id}`}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-1 inline-flex min-h-11 items-center font-semibold text-primary-on-page underline-offset-4 hover:underline"
        >
          Ver comprobante
        </a>
      ) : null}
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
      {payment.refunds.length > 0 ? (
        <ul className="mt-2 grid gap-2 border-l-2 border-border pl-3">
          {payment.refunds.map((refund) => (
            <li key={refund.id}>
              <p className={`text-sm ${refund.status === 'VOIDED' ? 'line-through' : ''}`}>
                Devuelto {formatShortDate(refund.refundedOn as LocalDate)} ·{' '}
                {formatMoney(BigInt(refund.amount))} · {refund.reason}
              </p>
              {refund.void ? (
                <p className="text-sm font-semibold text-destructive">
                  Devolución anulada el {formatShortDate(refund.void.on as LocalDate)} · Motivo:{' '}
                  {refund.void.reason}
                </p>
              ) : canRefund ? (
                <div className="mt-1">
                  <VoidRefundForm eventId={eventId} refund={refund} />
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {canReverse && posted ? (
        <div className="mt-2">
          <ReverseForm eventId={eventId} payment={payment} />
        </div>
      ) : null}
      {canRefund && refundAllowed && posted && BigInt(payment.available) > 0n ? (
        <div className="mt-2">
          <RefundForm eventId={eventId} payment={payment} canBackdate={canBackdate} today={today} />
        </div>
      ) : null}
    </li>
  )
}
```

(g) Reemplaza la función completa `RegisterPaymentForm` por:

```tsx
function RegisterPaymentForm({
  eventId,
  status,
  money,
  canBackdate,
  today,
}: {
  eventId: string
  status: EventStatus
  money: MoneyView
  canBackdate: boolean
  today: string
}) {
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<PaymentMethodName>('CASH')
  const { onSubmit, pending, error } = useSubmit((fd) => registerPaymentAction(eventId, fd), {
    idempotent: true,
    onSuccess: () => setAmount(''),
  })
  const typed = typedCents(amount)
  const counts = method === 'CASH'
  const collectedAfter = BigInt(money.collected) + typed
  const exigible = BigInt(money.exigible)
  const pendingAfter = exigible > collectedAfter ? exigible - collectedAfter : 0n
  const creditAfter = collectedAfter > exigible ? collectedAfter - exigible : 0n
  const confirms =
    counts &&
    status === 'HOLD' &&
    typed > 0n &&
    money.minDeposit !== null &&
    collectedAfter >= BigInt(money.minDeposit)
  return (
    <form onSubmit={onSubmit} className="mt-6 grid max-w-md gap-3 border-t border-border pt-4">
      <h2 className="text-sm font-semibold">Registrar abono</h2>
      <PaymentFields
        amount={amount}
        onAmountChange={setAmount}
        onMethodChange={setMethod}
        canBackdate={canBackdate}
        today={today}
      />
      {counts ? (
        <p aria-live="polite">
          Saldo después de este abono: pendiente {formatMoney(pendingAfter)} · a favor{' '}
          {formatMoney(creditAfter)}
        </p>
      ) : (
        <div aria-live="polite" className="grid gap-1">
          <p className="font-semibold">
            Este abono quedará «En revisión»: no cuenta como cobrado ni confirma el evento hasta
            que un administrador lo acepte.
          </p>
          <p className="text-sm">
            Si se acepta, el saldo queda: pendiente {formatMoney(pendingAfter)} · a favor{' '}
            {formatMoney(creditAfter)}
          </p>
        </div>
      )}
      {confirms ? (
        <p className="font-semibold">Con este abono el evento queda confirmado.</p>
      ) : null}
      <FormError message={error} />
      <Button loading={pending} type="submit">
        {pending ? 'Registrando…' : 'Registrar abono'}
      </Button>
    </form>
  )
}
```

- [ ] **Step 7: Cabecera, página y acciones**

En `src/app/(app)/eventos/[id]/event-header.tsx`, justo antes del bloque `{money.anticipoInsuficiente && money.minDeposit !== null ? (` agrega:

```tsx
        {BigInt(money.inReview) > 0n ? (
          <Callout tone="info">
            En revisión: {formatMoney(BigInt(money.inReview))}. Todavía no cuenta como cobrado ni
            confirma el evento.
          </Callout>
        ) : null}
        {money.apartadoVencidoEnRevision ? (
          <Callout tone="warning">
            Apartado vencido con abono en revisión: un administrador debe aceptarlo o rechazarlo.
          </Callout>
        ) : null}
```

En `src/app/(app)/eventos/[id]/page.tsx`:
- En el objeto `money={{ … }}` agrega, debajo de `apartadoVencidoConAbono: indicators.apartadoVencidoConAbono,`:

```tsx
          apartadoVencidoEnRevision: indicators.apartadoVencidoEnRevision,
          inReview: paid.money.inReview.toString(),
```
- En el `payments={paid.payments.map((p) => ({ … }))}`, debajo de `reversal: p.reversal ? { on: localDay(p.reversal.at), reason: p.reversal.reason } : null,` agrega:

```tsx
          review: p.review
            ? {
                decision: p.review.decision,
                on: localDay(p.review.at),
                reason: p.review.reason,
                byName: p.review.byName,
              }
            : null,
          hasProof: p.hasProof,
```

En `src/app/(app)/eventos/[id]/actions.ts`, reemplaza `revalidateEvent` por:

```ts
function revalidateEvent(eventId: string): void {
  revalidatePath(`/eventos/${eventId}`)
  revalidatePath('/calendario')
  // V6a: registrar un abono pendiente mueve la cola de Cobros y los pendientes de Inicio.
  revalidatePath('/cobros')
  revalidatePath('/inicio')
}
```

- [ ] **Step 8: Correr y ver pasar**

Run: `pnpm vitest run --project unit tests/unit/payment-form.test.ts tests/unit/proof-upload-check.test.ts && pnpm typecheck && pnpm lint && pnpm build`
Expected: PASS y exit 0 en los tres. `pnpm build` confirma que las dos rutas nuevas compilan.

- [ ] **Step 9: Commit**

```bash
git add src tests
git commit -m "feat(evento): comprobante en el formulario de abono, abonos «En revisión» y cabecera" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 10: `/cobros` — cola «Por revisar», navegación y pendientes de Inicio

**Files:**
- Modify: `src/components/shell/nav.ts`, `src/components/shell/nav-links.tsx`, `src/components/shell/app-shell.tsx`, `src/app/(app)/layout.tsx`, `src/app/(app)/(v0)/inicio/page.tsx`
- Create: `src/app/(app)/cobros/page.tsx`, `review-card.tsx`, `review-actions.tsx`, `actions.ts`, `skip.ts`, `effect-text.ts`
- Create: `src/app/(app)/(v0)/inicio/pending.ts`
- Test: `tests/unit/nav.test.ts` (modifica), `tests/unit/cobros-skip.test.ts` (nuevo), `tests/unit/cobros-effect.test.ts` (nuevo), `tests/db/home-pending.test.ts` (nuevo)

**Interfaces:**
- Consumes: `reviewQueries.queue/count/holdsExpiredInReview` y `ReviewItem` (Task 8), `acceptPayment`/`rejectPayment` (Task 7), `useSubmit` (`src/app/(app)/use-submit.ts`), `can(ctx, 'payment.review')`.
- Produces:
  - `navItems(opts?: { cobros: boolean })` (por defecto apagado); `AppShell`, `NavLinks` y `NavLinksFallback` reciben `cobros: boolean`; `VENUE_FILTER_PATHS` incluye `/cobros`.
  - `skip.ts`: `parseSkipped(raw: string | undefined): string[]`, `currentItem<T extends { id: string }>(queue: readonly T[], skipped: readonly string[]): T | undefined`, `skipHref(p: { skipped: readonly string[]; currentId: string; venue: string }): string`, `restartHref(venue: string): string`.
  - `effect-text.ts`: `describeEffect(item: Pick<ReviewItem, 'eventStatus' | 'amount' | 'effect'>): string`.
  - `acceptPaymentAction(paymentId, fd)` y `rejectPaymentAction(paymentId, fd)` (Server Actions).
  - `loadHomePending(ctx, venueId?): Promise<HomePending[]>`.

- [ ] **Step 1: Escribir las pruebas que fallan**

Modify `tests/unit/nav.test.ts`:
- Reemplaza el primer `it('Inicio, Calendario, Clientes, Cobros y Más …')` completo por:

```ts
  it('Inicio, Calendario, Clientes, Cobros y Más en el orden de §7.2; Cobros apagado salvo para quien revisa abonos', () => {
    const off = navItems()
    expect(off.map((i) => i.id)).toEqual(['inicio', 'calendario', 'clientes', 'cobros', 'mas'])
    expect(off.filter((i) => i.enabled).map((i) => i.id)).toEqual([
      'inicio',
      'calendario',
      'clientes',
      'mas',
    ])
    expect(off.find((i) => i.id === 'cobros')).toMatchObject({ enabled: false, label: 'Cobros' })
    expect(navItems({ cobros: false }).find((i) => i.id === 'cobros')?.enabled).toBe(false)
    const on = navItems({ cobros: true })
    expect(on.filter((i) => i.enabled).map((i) => i.id)).toEqual([
      'inicio',
      'calendario',
      'clientes',
      'cobros',
      'mas',
    ])
    expect(on.find((i) => i.id === 'cobros')).toMatchObject({ enabled: true, href: '/cobros' })
  })
```
- En el `it('el selector de salón solo vive …')` agrega `expect(showsVenueSelect('/cobros')).toBe(true)` junto a los `true`.
- En `it('marca la sección por ruta')` agrega `expect(activeNav('/cobros')).toBe('cobros')`.

Create `tests/unit/cobros-skip.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import {
  currentItem,
  parseSkipped,
  restartHref,
  skipHref,
} from '@/app/(app)/cobros/skip'

describe('Saltar en la cola (decisión 9 de V6a: no deja rastro, vive en la URL)', () => {
  const queue = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]

  it('parseSkipped lee ids separados por coma y descarta vacíos', () => {
    expect(parseSkipped(undefined)).toEqual([])
    expect(parseSkipped('')).toEqual([])
    expect(parseSkipped('a,,b')).toEqual(['a', 'b'])
  })

  it('el actual es el primero que no se saltó; sin ninguno, undefined', () => {
    expect(currentItem(queue, [])).toEqual({ id: 'a' })
    expect(currentItem(queue, ['a'])).toEqual({ id: 'b' })
    expect(currentItem(queue, ['a', 'b', 'x'])).toEqual({ id: 'c' })
    expect(currentItem(queue, ['a', 'b', 'c'])).toBeUndefined()
    expect(currentItem([], [])).toBeUndefined()
  })

  it('el enlace de saltar agrega el actual y conserva el salón', () => {
    expect(skipHref({ skipped: [], currentId: 'a', venue: 'todos' })).toBe('/cobros?omitidos=a')
    expect(skipHref({ skipped: ['a'], currentId: 'b', venue: 'v1' })).toBe(
      '/cobros?omitidos=a%2Cb&salon=v1',
    )
    expect(restartHref('todos')).toBe('/cobros')
    expect(restartHref('v1')).toBe('/cobros?salon=v1')
  })
})
```

Create `tests/unit/cobros-effect.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { describeEffect } from '@/app/(app)/cobros/effect-text'

const base = {
  collected: 0n,
  pendingAfter: 1_050_000n,
  creditAfter: 0n,
  minDeposit: 450_000n as bigint | null,
  confirms: false,
  blockedMessage: null as string | null,
}

describe('lo que pasa al aceptar, en palabras', () => {
  it('confirma el apartado cuando alcanza el anticipo', () => {
    expect(describeEffect({ eventStatus: 'HOLD', amount: 450_000n, effect: { ...base, confirms: true } })).toBe(
      'Con este abono el apartado se confirma. Saldo después: pendiente $10,500.00 · a favor $0.00.',
    )
  })

  it('dice cuánto falta de anticipo si no alcanza', () => {
    expect(
      describeEffect({
        eventStatus: 'HOLD',
        amount: 100_000n,
        effect: { ...base, pendingAfter: 1_400_000n },
      }),
    ).toBe('Aún faltan $3,500.00 de anticipo. Saldo después: pendiente $14,000.00 · a favor $0.00.')
  })

  it('en un evento que no es apartado solo dice el saldo', () => {
    expect(
      describeEffect({
        eventStatus: 'CONFIRMED',
        amount: 100_000n,
        effect: { ...base, collected: 450_000n, pendingAfter: 950_000n },
      }),
    ).toBe('Saldo después: pendiente $9,500.00 · a favor $0.00.')
  })

  it('con saldo a favor lo muestra', () => {
    expect(
      describeEffect({
        eventStatus: 'CONFIRMED',
        amount: 100_000n,
        effect: { ...base, pendingAfter: 0n, creditAfter: 50_000n },
      }),
    ).toBe('Saldo después: pendiente $0.00 · a favor $500.00.')
  })
})
```

Create `tests/db/home-pending.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { loadHomePending } from '@/app/(app)/(v0)/inicio/pending'
import { prisma } from '@/lib/db'
import { adminOf, owner, resetScheduling, seedHeldEvent, seedVenue, sellerOf } from '../helpers/scheduling-seed'

async function pendingOn(eventId: string, amount = 100_000n) {
  await prisma.payment.create({
    data: {
      eventId,
      amount,
      method: 'TRANSFER',
      paidAt: new Date(),
      registeredById: 'u-owner',
      status: 'PENDING_REVIEW',
    },
  })
}

describe('pendientes de Inicio para quien revisa abonos', () => {
  beforeEach(resetScheduling)

  it('sin abonos en revisión no hay pendientes', async () => {
    expect(await loadHomePending(owner)).toEqual([])
  })

  it('cuenta los abonos por revisar y lista el apartado vencido con dinero solo en revisión', async () => {
    const venue = await seedVenue()
    const live = await seedHeldEvent(venue.id, { eventDate: '2030-03-16', holdExpiresAt: new Date(Date.now() + 3_600_000) })
    const stuck = await seedHeldEvent(venue.id, { eventDate: '2030-03-17', holdExpiresAt: new Date(Date.now() - 3_600_000) })
    await pendingOn(live.id)
    await pendingOn(stuck.id)
    const items = await loadHomePending(owner)
    expect(items.map((i) => i.id)).toEqual(['abonos-por-revisar', `apartado-en-revision:${stuck.id}`])
    expect(items[0]).toMatchObject({
      title: 'Abonos por revisar (2)',
      href: '/cobros',
      tone: 'warning',
    })
    expect(items[1]).toMatchObject({
      title: 'Apartado vencido con abono en revisión',
      href: `/eventos/${stuck.id}`,
      tone: 'danger',
    })
  })

  it('el Vendedor no ve pendientes de revisión y el Administrador solo los de sus salones', async () => {
    const mine = await seedVenue({ name: 'Mi salón' })
    const theirs = await seedVenue({ name: 'Su salón' })
    const a = await seedHeldEvent(mine.id, { eventDate: '2030-04-01', holdExpiresAt: new Date(Date.now() + 3_600_000) })
    const b = await seedHeldEvent(theirs.id, { eventDate: '2030-04-02', holdExpiresAt: new Date(Date.now() + 3_600_000) })
    await pendingOn(a.id)
    await pendingOn(b.id)
    expect(await loadHomePending(sellerOf(mine.id))).toEqual([])
    const admin = await loadHomePending(adminOf(mine.id))
    expect(admin).toHaveLength(1)
    expect(admin[0]!.title).toBe('Abonos por revisar (1)')
    expect(await loadHomePending(owner, theirs.id)).toHaveLength(1)
  })
})
```

- [ ] **Step 2: Correr y ver fallar**

Run: `pnpm vitest run --project unit tests/unit/nav.test.ts tests/unit/cobros-skip.test.ts tests/unit/cobros-effect.test.ts && pnpm vitest run --project db tests/db/home-pending.test.ts`
Expected: FAIL — módulos de `cobros/` y `pending.ts` inexistentes; `navItems({ cobros })` no existe.

- [ ] **Step 3: Navegación**

En `src/components/shell/nav.ts`:

(a) Reemplaza las tres líneas del comentario y el ítem de Cobros:

```ts
  // V6 lo enciende y agrega /cobros. Mientras esté apagado se pinta deshabilitado, como hoy
  // (no es enlace, aria-disabled, «(pronto)» / «(próximamente)»). Decisión del usuario n.º 1.
  { id: 'cobros', href: '/cobros', label: 'Cobros', enabled: false },
```
por
```ts
  // V6a lo enciende para quien revisa abonos (`payment.review`); V6b, para todos. Mientras esté
  // apagado se pinta deshabilitado: no es enlace, aria-disabled, «(pronto)» / «(próximamente)».
  { id: 'cobros', href: '/cobros', label: 'Cobros', enabled: false },
```

(b) Reemplaza `navItems` por:

```ts
export function navItems(opts: { cobros: boolean } = { cobros: false }): NavItem[] {
  return NAV.map((item) => ({
    ...item,
    enabled: item.id === 'cobros' ? opts.cobros : item.enabled,
  }))
}
```

(c) Cambia `VENUE_FILTER_PATHS` a `['/inicio', '/calendario', '/citas', '/cobros']`.

En `src/components/shell/nav-links.tsx`:
- `NavLinks` recibe `cobros: boolean`: cambia su firma a `({ placement, venueCount, more, cobros }: { placement: 'side' | 'bottom'; venueCount: number; more: MoreItem[]; cobros: boolean })` y su `return renderItems({ placement, venueCount, venue, current, withActive: true, more, cobros })`.
- `NavLinksFallback` recibe `cobros: boolean`: `({ placement, cobros }: { placement: 'side' | 'bottom'; cobros: boolean })` y pasa `cobros` a `renderItems({ …, more: [], cobros })`.
- `renderItems` agrega `cobros` a su desestructuración y a su tipo (`cobros: boolean`) y usa `navItems({ cobros }).map(...)` en lugar de `navItems().map(...)`.

En `src/components/shell/app-shell.tsx`: agrega `cobros` a las props (`cobros: boolean`) y pásalo: `<NavLinksFallback placement="side" cobros={cobros} />`, `<NavLinks placement="side" venueCount={venues.length} more={more} cobros={cobros} />`, y lo mismo para `placement="bottom"` (fallback y enlaces).

En `src/app/(app)/layout.tsx`: cambia el import a `import { can } from '@/lib/authz'` (junto a los demás) y agrega al `<AppShell …>` la prop `cobros={can(ctx, 'payment.review')}`.

- [ ] **Step 4: Utilidades de la cola**

Create `src/app/(app)/cobros/skip.ts`:

```ts
/** Decisión 9 de V6a: saltar no guarda nada; los saltados viajan en la URL de esta sesión. */
export function parseSkipped(raw: string | undefined): string[] {
  return (raw ?? '').split(',').filter(Boolean)
}

export function currentItem<T extends { id: string }>(
  queue: readonly T[],
  skipped: readonly string[],
): T | undefined {
  return queue.find((item) => !skipped.includes(item.id))
}

function withVenue(params: URLSearchParams, venue: string): string {
  if (venue !== 'todos') params.set('salon', venue)
  const query = params.toString()
  return query ? `/cobros?${query}` : '/cobros'
}

export function skipHref(p: { skipped: readonly string[]; currentId: string; venue: string }): string {
  const params = new URLSearchParams({ omitidos: [...p.skipped, p.currentId].join(',') })
  return withVenue(params, p.venue)
}

export function restartHref(venue: string): string {
  return withVenue(new URLSearchParams(), venue)
}
```

Create `src/app/(app)/cobros/effect-text.ts`:

```ts
import { formatMoney } from '@/lib/money'
import type { ReviewItem } from '@/modules/payments/review-queries'

/** Lo que el revisor lee antes de aceptar: qué pasa con el apartado y cómo queda el saldo. */
export function describeEffect(item: Pick<ReviewItem, 'eventStatus' | 'amount' | 'effect'>): string {
  const e = item.effect
  const parts: string[] = []
  if (e.confirms) {
    parts.push('Con este abono el apartado se confirma.')
  } else if (
    item.eventStatus === 'HOLD' &&
    e.minDeposit !== null &&
    e.collected + item.amount < e.minDeposit
  ) {
    parts.push(`Aún faltan ${formatMoney(e.minDeposit - e.collected - item.amount)} de anticipo.`)
  }
  parts.push(
    `Saldo después: pendiente ${formatMoney(e.pendingAfter)} · a favor ${formatMoney(e.creditAfter)}.`,
  )
  return parts.join(' ')
}
```

- [ ] **Step 5: Acciones del servidor**

Create `src/app/(app)/cobros/actions.ts`:

```ts
'use server'

import { revalidatePath } from 'next/cache'
import { requireCtx } from '@/lib/authz/server'
import { ok, type Result } from '@/lib/result'
import { acceptPayment, type AcceptPaymentResult } from '@/usecases/accept-payment'
import { rejectPayment, type RejectPaymentResult } from '@/usecases/reject-payment'
import { formError } from '../form-error'

function revalidateReview(eventId: string): void {
  revalidatePath('/cobros')
  revalidatePath('/inicio')
  revalidatePath(`/eventos/${eventId}`)
  revalidatePath('/calendario')
}

export async function acceptPaymentAction(
  paymentId: string,
  fd: FormData,
): Promise<Result<AcceptPaymentResult>> {
  try {
    const ctx = await requireCtx()
    const result = await acceptPayment(ctx, paymentId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
    })
    revalidateReview(result.eventId)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}

export async function rejectPaymentAction(
  paymentId: string,
  fd: FormData,
): Promise<Result<RejectPaymentResult>> {
  try {
    const ctx = await requireCtx()
    const result = await rejectPayment(ctx, paymentId, {
      idempotencyKey: String(fd.get('idempotencyKey') ?? ''),
      reason: String(fd.get('reason') ?? ''),
    })
    revalidateReview(result.eventId)
    return ok(result)
  } catch (e) {
    return formError(e)
  }
}
```

- [ ] **Step 6: Componentes y página**

Create `src/app/(app)/cobros/review-actions.tsx`:

```tsx
'use client'

import Link from 'next/link'
import { useState } from 'react'
import { cn } from 'cn'
import { Button, buttonVariants } from '@/components/ui/button'
import { Callout } from '@/components/ui/callout'
import { Field, controlClass } from '@/components/ui/field'
import { FormError } from '@/components/ui/form-alert'
import { useSubmit } from '../use-submit'
import { acceptPaymentAction, rejectPaymentAction } from './actions'

/**
 * Aceptar, Rechazar o Saltar (decisiones 6, 7 y 9). Aceptar y rechazar piden confirmación con el
 * resumen y nunca anuncian éxito antes de la respuesta del servidor; al tenerlo, la página se vuelve
 * a pintar con el siguiente abono. Saltar es un enlace: no cambia nada.
 */
export function ReviewActions({
  paymentId,
  amount,
  effectText,
  blockedMessage,
  skipHref,
}: {
  paymentId: string
  amount: string
  effectText: string
  blockedMessage: string | null
  skipHref: string | null
}) {
  const [mode, setMode] = useState<'idle' | 'accept' | 'reject'>('idle')
  const accept = useSubmit((fd) => acceptPaymentAction(paymentId, fd), {
    idempotent: true,
    onSuccess: () => setMode('idle'),
  })
  const reject = useSubmit((fd) => rejectPaymentAction(paymentId, fd), {
    idempotent: true,
    onSuccess: () => setMode('idle'),
  })
  return (
    <div className="grid gap-3">
      {blockedMessage ? <Callout tone="warning">{blockedMessage}</Callout> : null}
      {mode === 'idle' ? (
        <div className="flex flex-wrap gap-2">
          <Button type="button" disabled={blockedMessage !== null} onClick={() => setMode('accept')}>
            Aceptar
          </Button>
          <Button type="button" variant="destructive" onClick={() => setMode('reject')}>
            Rechazar
          </Button>
          {skipHref ? (
            <Link href={skipHref} className={cn(buttonVariants({ variant: 'outline' }))}>
              Saltar
            </Link>
          ) : null}
        </div>
      ) : null}
      {mode === 'accept' ? (
        <form onSubmit={accept.onSubmit} className="grid gap-2 border border-border p-3">
          <p className="font-semibold">Aceptar el abono de {amount}</p>
          <p className="text-sm">{effectText}</p>
          <FormError message={accept.error} />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" loading={accept.pending}>
              {accept.pending ? 'Aceptando…' : 'Confirmar aceptación'}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setMode('idle')}>
              Todavía no
            </Button>
          </div>
        </form>
      ) : null}
      {mode === 'reject' ? (
        <form onSubmit={reject.onSubmit} className="grid gap-2 border border-destructive p-3">
          <p className="font-semibold">Rechazar el abono de {amount}</p>
          <p className="text-sm">
            El abono no cuenta como cobrado y queda en el historial. El motivo es interno: no se
            imprime en el recibo.
          </p>
          <Field label="Motivo del rechazo" htmlFor="review-reason">
            <input name="reason" required minLength={3} maxLength={500} autoComplete="off" className={controlClass} />
          </Field>
          <FormError message={reject.error} />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="destructive" loading={reject.pending}>
              {reject.pending ? 'Rechazando…' : 'Confirmar rechazo'}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setMode('idle')}>
              No rechazar
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  )
}
```

Create `src/app/(app)/cobros/review-card.tsx`:

```tsx
import { buttonVariants } from '@/components/ui/button'
import { Callout } from '@/components/ui/callout'
import { Card } from '@/components/ui/card'
import { formatLongDate } from '@/lib/calendar-format'
import { formatMoney } from '@/lib/money'
import { instantToLocal, type LocalDate } from '@/lib/time'
import { PAYMENT_METHOD_LABEL } from '@/modules/payments/domain/labels'
import type { ReviewItem } from '@/modules/payments/review-queries'
import { describeEffect } from './effect-text'
import { ReviewActions } from './review-actions'

function when(at: Date, timeZone: string): string {
  const local = instantToLocal(at, timeZone)
  return `${formatLongDate(local.date)}, ${local.time}`
}

/** Un abono por revisar: el comprobante grande y los datos para compararlo, y las tres acciones. */
export function ReviewCard({ item, skipHref }: { item: ReviewItem; skipHref: string | null }) {
  const proofHref = `/api/payment-proofs/${item.id}`
  const amount = formatMoney(item.amount)
  return (
    <Card className="px-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div className="min-w-0">
          {item.proofKind === 'IMAGE' ? (
            <a href={proofHref} target="_blank" rel="noopener noreferrer" className="block">
              {/* Ruta autenticada y sin caché: `next/image` no aplica. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={proofHref}
                alt={`Comprobante del abono de ${item.customerName}`}
                className="max-h-[70vh] w-full rounded-md border border-border bg-muted object-contain"
              />
              <span className="mt-1 inline-flex min-h-11 items-center font-semibold text-primary-on-page">
                Abrir la imagen completa
              </span>
            </a>
          ) : item.proofKind === 'PDF' ? (
            <a
              href={proofHref}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: 'outline' })}
            >
              Abrir el comprobante (PDF)
            </a>
          ) : (
            <Callout tone="warning">Este abono no tiene comprobante.</Callout>
          )}
        </div>
        <div className="grid min-w-0 content-start gap-4">
          <div>
            <h2 className="text-xl font-semibold [overflow-wrap:anywhere]">{item.customerName}</h2>
            <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
              {formatLongDate(item.eventDate as LocalDate)} · {item.venueName}
            </p>
          </div>
          <dl className="grid gap-2 text-sm">
            <Row label="Importe" value={amount} strong />
            <Row label="Método" value={PAYMENT_METHOD_LABEL[item.method]} />
            <Row label="Fecha efectiva" value={formatLongDate(instantToLocal(item.paidAt, item.timeZone).date)} />
            <Row label="Registrado" value={`${when(item.recordedAt, item.timeZone)} por ${item.registeredByName}`} />
            {item.reference ? <Row label="Referencia" value={item.reference} /> : null}
            {item.note ? <Row label="Nota" value={item.note} /> : null}
          </dl>
          <ReviewActions
            paymentId={item.id}
            amount={amount}
            effectText={describeEffect(item)}
            blockedMessage={item.effect.blockedMessage}
            skipHref={skipHref}
          />
        </div>
      </div>
    </Card>
  )
}

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={`[overflow-wrap:anywhere] ${strong ? 'font-semibold' : ''}`}>{value}</dd>
    </div>
  )
}
```

Create `src/app/(app)/cobros/page.tsx`:

```tsx
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { resolveVenue } from '@/app/(app)/(v0)/inicio/home-kpis'
import { Page } from '@/components/layout/page'
import { buttonVariants } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { PageHeader } from '@/components/ui/page-header'
import { can } from '@/lib/authz'
import { requireCtx } from '@/lib/authz/server'
import { reviewQueries } from '@/modules/payments/review-queries'
import { venuesQueries } from '@/modules/venues/queries'
import { ReviewCard } from './review-card'
import { currentItem, parseSkipped, restartHref, skipHref } from './skip'

export const instant = false

export const metadata = { title: 'Cobros' }

export default async function CobrosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const ctx = await requireCtx()
  // §4.3 y decisión 16: sin permiso de revisar, la pantalla no existe (V6b la abrirá a todos).
  if (!can(ctx, 'payment.review')) notFound()
  const q = await searchParams
  const venues = await venuesQueries.listForCtx(ctx)
  const venue = resolveVenue(typeof q.salon === 'string' ? q.salon : undefined, venues)
  const skipped = parseSkipped(typeof q.omitidos === 'string' ? q.omitidos : undefined)
  const queue = await reviewQueries.queue(ctx, venue === 'todos' ? undefined : venue)
  const current = currentItem(queue, skipped)
  const left = queue.filter((item) => !skipped.includes(item.id)).length

  return (
    <Page>
      <PageHeader
        title="Cobros"
        description="Abonos por revisar: transferencias y depósitos con comprobante"
      />
      {queue.length === 0 ? (
        <EmptyState
          title="No hay abonos por revisar."
          description="Cuando alguien registre una transferencia o un depósito con comprobante, aparecerá aquí."
        />
      ) : !current ? (
        <EmptyState
          title={queue.length === 1 ? 'Saltaste el abono. Sigue en la cola.' : `Saltaste los ${queue.length} abonos. Siguen en la cola.`}
          action={
            <Link href={restartHref(venue)} className={buttonVariants()}>
              Volver a empezar
            </Link>
          }
        />
      ) : (
        <div className="grid gap-3">
          <p className="text-sm text-muted-foreground" aria-live="polite">
            Por revisar: {queue.length}
            {skipped.length > 0 ? ` · saltados en esta sesión: ${queue.length - left}` : ''}
          </p>
          <ReviewCard
            key={current.id}
            item={current}
            skipHref={left > 1 ? skipHref({ skipped, currentId: current.id, venue }) : null}
          />
        </div>
      )}
    </Page>
  )
}
```

- [ ] **Step 7: Pendientes de Inicio**

Create `src/app/(app)/(v0)/inicio/pending.ts`:

```ts
import { can, type Ctx } from '@/lib/authz'
import { formatShortDate } from '@/lib/calendar-format'
import type { LocalDate } from '@/lib/time'
import { reviewQueries } from '@/modules/payments/review-queries'
import type { HomePending } from './home-kpis'

/** Solo P/A (decisión 5 de V6a): abonos por revisar y apartados vencidos con dinero solo en revisión. */
export async function loadHomePending(ctx: Ctx, venueId?: string): Promise<HomePending[]> {
  if (!can(ctx, 'payment.review')) return []
  const [count, stuck] = await Promise.all([
    reviewQueries.count(ctx, venueId),
    reviewQueries.holdsExpiredInReview(ctx, venueId),
  ])
  const items: HomePending[] = []
  if (count > 0) {
    items.push({
      id: 'abonos-por-revisar',
      title: `Abonos por revisar (${count})`,
      detail: 'Transferencias y depósitos esperando que los revises',
      href: '/cobros',
      tone: 'warning',
    })
  }
  for (const event of stuck) {
    items.push({
      id: `apartado-en-revision:${event.eventId}`,
      title: 'Apartado vencido con abono en revisión',
      detail: `${event.customerName} · ${formatShortDate(event.eventDate as LocalDate)}`,
      href: `/eventos/${event.eventId}`,
      tone: 'danger',
    })
  }
  return items
}
```

En `src/app/(app)/(v0)/inicio/page.tsx`:
- Agrega `import { loadHomePending } from './pending'` junto a los imports de `./home-*`.
- Reemplaza `<HomePendingPanel items={[]} />` por:

```tsx
      <Suspense fallback={null}>
        <PendingSection ctx={ctx} salon={salon} />
      </Suspense>
```
- Al final del archivo agrega:

```tsx
async function PendingSection({ ctx, salon }: { ctx: Ctx; salon: string | undefined }) {
  const { venue } = await loadHomeScope(ctx, salon)
  return <HomePendingPanel items={await loadHomePending(ctx, venue === 'todos' ? undefined : venue)} />
}
```
- En `src/app/(app)/(v0)/inicio/home-pending.tsx` actualiza el comentario de la función a `/** Solo P/A. V6a lo llena con abonos por revisar y apartados vencidos en revisión. */`.

- [ ] **Step 8: Correr y ver pasar**

Run: `pnpm vitest run --project unit tests/unit/nav.test.ts tests/unit/cobros-skip.test.ts tests/unit/cobros-effect.test.ts tests/unit/home-kpis.test.ts && pnpm vitest run --project db tests/db/home-pending.test.ts && pnpm typecheck && pnpm lint && pnpm build`
Expected: PASS y exit 0. `pnpm build` no debe agregar warnings nuevos (los 4 previos son `prettier.config.mjs` y `jsx-a11y/alt-text` de los layouts de react-pdf).

- [ ] **Step 9: Commit**

```bash
git add src tests
git commit -m "feat(cobros): cola Por revisar con aceptar, rechazar y saltar; Cobros en la navegación y pendientes de Inicio" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 11: Pruebas de extremo a extremo

**Files:**
- Create: `tests/e2e/v6a-comprobantes.spec.ts`
- Modify: `tests/e2e/v3a-pagos.spec.ts`, `tests/e2e/v5.5-front.spec.ts`

**Interfaces:**
- Consumes: la pantalla completa de las Tasks 9 y 10; helpers de `tests/e2e/helpers.ts` (`login`, `createDraftAndOpen`, `addFreeLine`, `eventStatus`, `test`) y `withPgClient`.

- [ ] **Step 1: Ajustar los e2e que asumían el comportamiento anterior**

En `tests/e2e/v3a-pagos.spec.ts`, en el test `CA-11 (tramo V3): …`:
- Borra la línea `  await page.getByLabel('Método').selectOption('TRANSFER')`.
- Cambia `await expect(page.getByText('Transferencia · E2E · SPEI 778')).toBeVisible()` por `await expect(page.getByText('Efectivo · E2E · SPEI 778')).toBeVisible()`.
- Agrega encima de `test('CA-11 (tramo V3)…` el comentario `// V6a: el anticipo en efectivo confirma al momento; con transferencia queda en revisión (v6a-comprobantes.spec.ts).`

En `tests/e2e/v5.5-front.spec.ts`:
- Reemplaza la función `expectCobrosDisabled` completa (y su comentario `/** Cobros se pinta como hoy … */`) por:

```ts
/** V6a: «Cobros» es un enlace para quien revisa abonos (el Propietario de estos e2e), de 44 px. */
async function expectCobrosEnabled(nav: Locator) {
  const cobros = nav.getByRole('link', { name: /^Cobros$/ })
  await expect(cobros).toBeVisible()
  await expect(cobros).toHaveAttribute('href', /\/cobros/)
  await expect(nav.locator('[aria-disabled="true"]')).toHaveCount(0)
  const box = await cobros.boundingBox()
  expect(box!.height).toBeGreaterThanOrEqual(44)
}
```
- Reemplaza `await expectCobrosDisabled(nav, /^Cobros\s*\(pronto\)$/)` por `await expectCobrosEnabled(nav)`.
- En el `describe('barra lateral a 1280 px')` renombra el test a `'Cobros se ve habilitado en la barra lateral'` y reemplaza `await expectCobrosDisabled(nav, /^Cobros\s*\(próximamente\)$/)` por `await expectCobrosEnabled(nav)`.

- [ ] **Step 2: Escribir el e2e nuevo**

Create `tests/e2e/v6a-comprobantes.spec.ts`:

```ts
import { expect, type Page } from '@playwright/test'
import sharp from 'sharp'
import { withPgClient } from '../helpers/db'
import { addFreeLine, createDraftAndOpen, eventStatus, login, test } from './helpers'

const proofImage = () =>
  sharp({ create: { width: 40, height: 30, channels: 3, background: '#2255aa' } }).png().toBuffer()

/** Borrador con 15 000.00 contratados y apartado; deja la pestaña Pagos abierta. */
async function heldEventOnPayments(page: Page, p: { name: string; phone: string; date: string }) {
  await login(page)
  await createDraftAndOpen(page, p)
  await addFreeLine(page, 'Renta del salón', '15000.00')
  await page.getByRole('tab', { name: 'Datos' }).click()
  await page.getByRole('button', { name: 'Apartar', exact: true }).click()
  await expect(eventStatus(page, 'Apartado')).toBeVisible()
  await page.getByRole('tab', { name: 'Pagos' }).click()
}

async function registerTransfer(page: Page, amount: string) {
  await page.getByLabel('Importe').fill(amount)
  await page.getByLabel('Método').selectOption('TRANSFER')
  await expect(page.getByText('Este abono quedará «En revisión»')).toBeVisible()
  // Sin comprobante el formulario no se envía: no se crea ningún abono.
  await page.getByRole('button', { name: 'Registrar abono' }).click()
  await expect(page.getByText('Todavía no hay abonos.')).toBeVisible()
  await page.getByLabel('Comprobante (imagen o PDF)').setInputFiles({
    name: 'transferencia.png',
    mimeType: 'image/png',
    buffer: await proofImage(),
  })
  await expect(page.getByText('Comprobante listo: transferencia.png')).toBeVisible()
  await page.getByRole('button', { name: 'Registrar abono' }).click()
  await expect(page.getByText('En revisión · todavía no cuenta como cobrado')).toBeVisible()
}

test('V6a: transferencia con comprobante → «En revisión» → se acepta en Cobros → el evento queda confirmado', async ({
  page,
}) => {
  await heldEventOnPayments(page, { name: 'Cliente Revisión', phone: '6645550601', date: '2026-12-26' })
  const eventUrl = page.url()
  await registerTransfer(page, '4500.00')
  await expect(eventStatus(page, 'Apartado')).toBeVisible()
  await expect(page.getByText(/En revisión: \$4,500\.00/)).toBeVisible()
  await expect(page.getByRole('link', { name: 'Ver comprobante' })).toBeVisible()

  await page.goto('/cobros')
  await expect(page.getByRole('heading', { name: 'Cobros' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Cliente Revisión' })).toBeVisible()
  await expect(page.getByRole('img', { name: /Comprobante del abono de Cliente Revisión/ })).toBeVisible()
  await expect(page.getByText('Con este abono el apartado se confirma')).toBeVisible()
  await page.getByRole('button', { name: 'Aceptar' }).click()
  await page.getByRole('button', { name: 'Confirmar aceptación' }).click()
  await expect(page.getByText('No hay abonos por revisar.')).toBeVisible()

  await page.goto(eventUrl)
  await expect(eventStatus(page, 'Confirmado')).toBeVisible()
  await page.getByRole('tab', { name: 'Pagos' }).click()
  await expect(page.getByText(/Aceptado el .* por E2E/)).toBeVisible()
  await expect(page.getByText('En revisión · todavía no cuenta como cobrado')).toHaveCount(0)

  const rows = await withPgClient(async (c) => {
    const r = await c.query<{ status: string; accruals: number; receipts: number }>(
      `SELECT p.status::text AS status,
         (SELECT count(*)::int FROM commission_entries ce WHERE ce.event_id = e.id AND ce.kind = 'ACCRUAL') AS accruals,
         (SELECT count(*)::int FROM issued_documents d WHERE d.payment_id = p.id AND d.kind = 'RECEIPT') AS receipts
       FROM payments p JOIN events e ON e.id = p.event_id JOIN customers cu ON cu.id = e.customer_id
       WHERE cu.phone = '6645550601'`,
    )
    return r.rows
  })
  expect(rows).toEqual([{ status: 'POSTED', accruals: 1, receipts: 2 }])
})

test('V6a: rechazar con motivo deja el abono rechazado, sin comisión, y el apartado sigue', async ({
  page,
}) => {
  await heldEventOnPayments(page, { name: 'Cliente Rechazo', phone: '6645550602', date: '2026-12-27' })
  const eventUrl = page.url()
  await registerTransfer(page, '1000.00')

  await page.goto('/cobros')
  await expect(page.getByRole('heading', { name: 'Cliente Rechazo' })).toBeVisible()
  await page.getByRole('button', { name: 'Rechazar' }).click()
  await page.getByLabel('Motivo del rechazo').fill('El monto no coincide con el comprobante')
  await page.getByRole('button', { name: 'Confirmar rechazo' }).click()
  await expect(page.getByText('No hay abonos por revisar.')).toBeVisible()

  await page.goto(eventUrl)
  await expect(eventStatus(page, 'Apartado')).toBeVisible()
  await page.getByRole('tab', { name: 'Pagos' }).click()
  await expect(
    page.getByText(/Rechazado el .* · Motivo: El monto no coincide con el comprobante/),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: /Anular abono de/ })).toHaveCount(0)

  const rows = await withPgClient(async (c) => {
    const r = await c.query<{ status: string; accruals: number }>(
      `SELECT p.status::text AS status,
         (SELECT count(*)::int FROM commission_entries ce WHERE ce.event_id = e.id) AS accruals
       FROM payments p JOIN events e ON e.id = p.event_id JOIN customers cu ON cu.id = e.customer_id
       WHERE cu.phone = '6645550602'`,
    )
    return r.rows
  })
  expect(rows).toEqual([{ status: 'REJECTED', accruals: 0 }])
})
```

Nota: si `createDraftAndOpen` o «Apartar» dicen que la fecha ya está ocupada por otro e2e, cambia el día (`date`) de estos dos tests a uno libre; el resto del test no depende de la fecha.

- [ ] **Step 3: Correr los e2e**

Run: `pnpm test:e2e tests/e2e/v6a-comprobantes.spec.ts tests/e2e/v3a-pagos.spec.ts tests/e2e/v5.5-front.spec.ts`
Expected: PASS (incluye `pnpm build` y el arranque de `next start` en el puerto 3100; no los corras en paralelo con otra sesión).

Run: `pnpm test:e2e`
Expected: todo el conjunto en verde; anota el conteo exacto (la línea base de V5.5 ajustes fue 52, más los 2 nuevos = 54 si ninguno más cambió).

- [ ] **Step 4: Commit**

```bash
git add tests
git commit -m "test(v6a): e2e de transferencia con comprobante, aceptar y rechazar; ajusta e2e de V3a y V5.5" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 12: Documentación de la entrega

**Files (todos bajo `docs/`):**
- Modify: `funciones/pagos-y-saldo.md`, `funciones/documentos.md`, `funciones/calendario-y-disponibilidad.md`, `funciones/comisiones.md`, `funciones/caja-gastos-cobros.md`, `funciones/operacion.md`
- Modify: `manual/vendedor.md`, `manual/administrador.md`, `manual/propietario.md`
- Modify: `qa/casos/pagos-y-saldo.md`, `qa/casos/calendario-y-disponibilidad.md`, `qa/casos/documentos.md`, `qa/permisos.md`, `qa/preparacion.md`
- Modify: `tecnica/datos.md`, `tecnica/modulos.md`, `tecnica/trabajos.md`, `tecnica/arquitectura.md`, `tecnica/operacion.md`
- Modify: `glosario.md`
- **No tocar:** `docs/producto/` (requiere aprobación del usuario; anota en el informe que se propone una línea sobre «comprobantes de transferencia y depósito»), el spec, `docs/status.md`, `docs/decisions.md`, `docs/agent/*` ni el plan maestro.

**Interfaces:**
- Consumes: el comportamiento ya implementado y probado (Tasks 1–11). Lo que se documenta como Disponible tiene prueba o está marcado «sin prueba automática propia; QA la cubrirá».
- Produces: `pnpm docs:check` en verde y `prettier --check` limpio en los archivos tocados.

Reglas del verificador que importan aquí (`scripts/docs/check.mjs`): cada ID `PAG-RN-nn`/`CAJ-RN-nn`/`QA-PAG-nn` es único; toda cita `CA-n`/`D-nn` debe existir en el spec, así que **no cites CA-27** (existirá cuando el coordinador publique el spec r7); cada página del catálogo tiene la cabecera `> Estado: … · Revisado: AAAA-MM-DD contra `<hash>` · Fuente: …` con `git rev-parse --short HEAD` y la fecha de hoy; las rutas de pruebas citadas deben existir.

- [ ] **Step 1: Catálogo — `funciones/pagos-y-saldo.md`**

(a) Cabecera: cambia `Estado: Disponible (V3)` por `Estado: Disponible (V3; comprobante y revisión: V6a)`, actualiza `Revisado:` (fecha de hoy, `git rev-parse --short HEAD`) y agrega `alcance de V6a` al final de la lista de fuentes.

(b) En PAG-RN-05 cambia `método (Efectivo, Transferencia u Otro)` por `método (Efectivo, Transferencia o Depósito u otro)`.

(c) Reemplaza la regla PAG-RN-06 completa por:

```
- **PAG-RN-06** Disponible (V6a). Las transferencias y los depósitos (el método «Depósito u otro») llevan comprobante y nacen «En revisión»: no cuentan como cobrado ni confirman la reserva hasta que un Propietario o un Administrador los acepta. El efectivo cuenta al momento y no lleva comprobante. Lo registrado antes de V6a no pasó por revisión: sigue contando. Fuente: spec §7.2, D-27; alcance de V6a (decisiones 2, 3 y 4).
```

(d) Al final de PAG-RN-09 (antes de «Fuente») agrega: `Con Transferencia o «Depósito u otro» dice en cambio «Este abono quedará «En revisión»: no cuenta como cobrado ni confirma el evento hasta que un administrador lo acepte.» y el saldo que quedaría si se acepta.`

(e) Después de PAG-RN-29 agrega estas reglas:

```
- **PAG-RN-30** Disponible (V6a). Transferencia y «Depósito u otro» piden un comprobante: una imagen (JPEG, PNG o WebP) o un PDF, de hasta 10 MB (el PDF, hasta 5 MB). El tipo se revisa por el contenido del archivo, no por su nombre. El efectivo no lo pide; si se adjunta uno, se ignora. Sin comprobante el formulario no se envía («Adjunta el comprobante del abono»). Fuente: D-27; alcance de V6a (decisiones 3, 12 y 13).
- **PAG-RN-31** Disponible (V6a). El comprobante se sube al elegirlo, antes de registrar el abono, con el avance «Subiendo el comprobante… n %» y el aviso «Comprobante listo: <nombre>». Si la subida se corta, no se guarda nada y la pantalla lo dice. «Registrar abono» no deja enviar hasta que el comprobante esté listo. Las imágenes se reducen (lado mayor de 2000 px) y pierden los datos ocultos de la foto, como la ubicación; un archivo que no es una imagen real se rechaza. Los comprobantes que nadie usó se borran al día siguiente. Fuente: alcance de V6a (decisiones 11 y 12).
- **PAG-RN-32** Disponible (V6a). Un abono con comprobante nace «En revisión»: no cuenta como cobrado, no confirma el apartado, no genera comisión y no se puede anular ni devolver (se rechaza). La cabecera lo muestra aparte («En revisión: $…») y su recibo dice «Revisión del abono: Pendiente». Fuente: D-27; alcance de V6a (decisión 2).
- **PAG-RN-33** Disponible (V6a). Un Propietario, o un Administrador en sus salones, acepta el abono en Cobros. Al aceptarlo el abono cuenta como cobrado, confirma el apartado si llega al anticipo mínimo, genera la comisión con la base que quedaba por comisionar en ese momento y su recibo se emite de nuevo con «Aceptado». Quien registró el abono y es Administrador o Propietario también puede aceptarlo; el Vendedor nunca revisa. Si el evento ya no admite ese abono (por ejemplo, un cancelado por encima del cargo pendiente), no se acepta y el abono sigue en revisión. Fuente: D-27; alcance de V6a (decisiones 6 y 10).
- **PAG-RN-34** Disponible (V6a). Rechazar pide un motivo (de 3 a 500 caracteres) y no cambia el saldo, ni la comisión, ni el estado del evento. El abono queda en la lista como «Rechazado el … · Motivo: …» y su recibo se emite de nuevo con «Rechazado», sin el motivo. Un abono rechazado no se reabre: si el cliente manda otro comprobante, se registra un abono nuevo. Fuente: D-27; alcance de V6a (decisión 7).
- **PAG-RN-35** Disponible (V6a). Mientras un abono espera revisión, el apartado no vence solo aunque pase su plazo: la cabecera y Inicio lo marcan («Apartado vencido con abono en revisión»). Si se rechaza el abono y no queda otro dinero, el apartado vuelve a poder vencer. Si se acepta un abono que se registró antes del vencimiento, el apartado se confirma aunque ya haya pasado el plazo. Fuente: D-14; alcance de V6a (decisiones 5 y 6 bis).
- **PAG-RN-36** Disponible (V6a). La fecha efectiva de un abono es la que se capturó al registrarlo, no el día en que se acepta: una transferencia registrada el 30 de octubre y aceptada el 3 de noviembre queda en octubre. La fecha de registro y la de la revisión quedan guardadas. Fuente: spec §8.5; alcance de V6a (decisión 8).
- **PAG-RN-37** Disponible (V6a). El enlace «Ver comprobante» lo ve quien ya ve los pagos de ese evento, incluido el Vendedor del salón asignado. Con un evento de un salón fuera de su alcance, la dirección responde como no encontrada. Fuente: CA-1; alcance de V6a (decisión 14).
```

(f) En «Estados y cambios de estado», agrega a la tabla de transiciones (misma forma de columnas que las filas existentes) estas tres filas:

```
| (alta con comprobante) | Abono en revisión | P, A, V (V solo con fecha de hoy) | «Registrar abono» con Transferencia o «Depósito u otro» y «Comprobante (imagen o PDF)»; el abono no cuenta como cobrado. |
| Abono en revisión | Abono vigente | P, A | «Aceptar» y «Confirmar aceptación» en Cobros; cuenta como cobrado y su recibo dice «Aceptado». |
| Abono en revisión | Abono rechazado | P, A | «Rechazar» con «Motivo del rechazo» en Cobros; no cuenta y queda en la lista. |
```

(g) En «Límites actuales» reemplaza la línea que empieza `- **Comprobante y revisión de transferencias y depósitos**: Planeado (V6, D-27)…` por:

```
- **Revisión de comprobantes**: un solo comprobante por abono, no se acepta el formato HEIC de algunos teléfonos y no hay lectura automática del comprobante: la persona lo compara a ojo con lo capturado.
```

(h) En «Dónde se ve» agrega esta viñeta:

```
- Cobros (/cobros): la cola «Por revisar» para el Propietario y el Administrador (ver CAJ-RN-15).
```

(i) En «Referencias» reemplaza la línea `PAG-RN-06 (Planeado) y PAG-RN-10: sin prueba automática propia; QA las cubrirá.` por `PAG-RN-10: sin prueba automática propia; QA la cubrirá.` y agrega:

```
  - PAG-RN-06 y PAG-RN-32: `tests/db/register-payment-review.test.ts`, `tests/unit/balance.test.ts`, `tests/unit/payment-review-domain.test.ts`, `tests/e2e/v6a-comprobantes.spec.ts`.
  - PAG-RN-30 y PAG-RN-31: `tests/unit/payment-proof-file.test.ts`, `tests/unit/payment-proof-image.test.ts`, `tests/unit/proof-upload-check.test.ts`, `tests/db/payment-proofs.test.ts`, `tests/e2e/v6a-comprobantes.spec.ts`.
  - PAG-RN-33 y PAG-RN-34: `tests/db/accept-payment.test.ts`, `tests/db/reject-payment.test.ts`, `tests/e2e/v6a-comprobantes.spec.ts`.
  - PAG-RN-35: `tests/db/expire-pending-review.test.ts`, `tests/db/accept-payment.test.ts`.
  - PAG-RN-36: `tests/db/accept-payment.test.ts`.
  - PAG-RN-37: `tests/db/payment-proofs.test.ts`, `tests/db/review-queries.test.ts`.
```

- [ ] **Step 2: Catálogo — documentos, calendario, comisiones, operación**

`funciones/documentos.md`: reemplaza DCM-RN-02 completo por

```
- **DCM-RN-02** El recibo dice «Revisión del abono: Pendiente», «Aceptado» o «Rechazado». Un abono en efectivo sale «Aceptado». Uno con comprobante sale «Pendiente»; al aceptarlo o rechazarlo se emite un recibo nuevo, con folio nuevo, que sustituye al anterior: el anterior sigue disponible como versión anterior. El motivo del rechazo no se imprime. Los recibos emitidos antes de V6a siguen diciendo «Pendiente» (eran de prueba y no se corrigen). Fuente: spec §7.2, D-27. Ver PAG-RN-32 a PAG-RN-34.
```
En la misma página busca con `grep -n "Planeado (V6)\|PAG-RN-06" docs/funciones/documentos.md` y ajusta cada mención al estado nuevo; en sus «Referencias» agrega a DCM-RN-02 las pruebas `tests/db/accept-payment.test.ts`, `tests/db/reject-payment.test.ts` y `tests/db/register-payment-review.test.ts`.

`funciones/calendario-y-disponibilidad.md`: al final de CAL-RN-10, antes de «Fuente», agrega `Un abono en revisión (PAG-RN-32) cuenta como dinero: mientras haya uno, el apartado no vence solo.`; al final de CAL-RN-11, antes de «Fuente», agrega `Lo mismo ocurre con un abono que solo está en revisión; el detalle dice entonces «Apartado vencido con abono en revisión: un administrador debe aceptarlo o rechazarlo.» (PAG-RN-35).` En «Referencias», agrega `tests/db/expire-pending-review.test.ts` a la línea de CAL-RN-10 y CAL-RN-11.

`funciones/comisiones.md`: reemplaza COM-RN-01 completo por

```
- **COM-RN-01** Disponible (V3; V6a para transferencias y depósitos). Al registrar un abono en efectivo, el sistema escribe siempre un asiento de devengo para el vendedor del evento, aunque el módulo Comisiones esté apagado, aunque la tasa sea 0 o aunque no quede base por comisionar (en ese caso el asiento sale en cero). Con una transferencia o un depósito el asiento se escribe cuando el abono se acepta (PAG-RN-33), no al registrarlo, y un abono rechazado nunca genera asiento. Se escribe en la misma operación que el cambio de estado del abono: o quedan los dos o ninguno. Fuente: spec §3.6, §5.6, D-19, D-27; alcance de V3 (decisión 1) y de V6a (decisión 6). Ver PAG-RN-27 y H-35.
```
y después de COM-RN-15 agrega:

```
- **COM-RN-16** Disponible (V6a). Como el devengo de un abono con comprobante se escribe al aceptarlo, el orden de los asientos y la base por comisionar siguen el orden de aceptación, no el de registro: si dos abonos juntos pasan de lo contratado, el que se acepta primero se lleva la base y el otro recibe la que quede. Fuente: spec §5.6 (comisión por movimiento); alcance de V6a (decisión 6).
```
En «Referencias» agrega `COM-RN-01 (transferencias y depósitos) y COM-RN-16: `tests/db/accept-payment.test.ts`, `tests/db/register-payment-review.test.ts`.`

`funciones/operacion.md`: en OPE-RN-07 cambia `(PDF y logo)` por `(PDF, logo y comprobantes de abonos)`; en `tecnica/operacion.md` busca con `grep -n "PDF y logo\|logo" docs/tecnica/operacion.md` y haz el mismo cambio donde hable de qué archivos guarda el respaldo.

- [ ] **Step 3: Catálogo — `funciones/caja-gastos-cobros.md`**

(a) Cabecera: `> Estado: Disponible en parte (V6a: cola «Por revisar») · Planeado (V6b: caja, movimientos y gastos) · Revisado: <hoy> contra `<hash>` · Fuente: …` (conserva la lista de fuentes y agrega `alcance de V6a`).

(b) En «Qué resuelve» reemplaza el párrafo «Esta función aún no está disponible. Lo que sigue describe lo aprobado y puede cambiar.» por `Esta función está disponible en parte. Con V6a ya existen el comprobante de transferencias y depósitos y la cola «Por revisar»; la caja diaria, los movimientos y los gastos (V6b) todavía no, y lo marcado como Planeado puede cambiar.` y el párrafo que empieza «Hoy nada de esto existe como pantalla.» por `Hoy las transferencias y los depósitos llevan comprobante y el Propietario y el Administrador los revisan en Cobros (ver [Pagos y saldo](pagos-y-saldo.md), PAG-RN-30 a PAG-RN-37). Todavía no hay lista de movimientos, ni reporte diario, ni gastos.`

(c) En «Quién puede hacerlo» cambia el párrafo de arriba de la tabla a `Lo de la fila de revisar abonos está Disponible (V6a). Todo lo demás es Planeado (V6b) y puede cambiar.` y agrega esta fila a la tabla (mismas columnas):

```
| Revisar abonos en Cobros: aceptar, rechazar y saltar | Sí | Sí, en sus salones | No: no ve Cobros |
```

(d) Reemplaza CAJ-RN-07 a CAJ-RN-11 completas por:

```
- **CAJ-RN-07** Disponible (V6a). Una transferencia o un depósito se registran con un comprobante: una imagen (JPEG, PNG o WebP) o un PDF. El tipo se revisa por el contenido del archivo, la imagen se compacta y hay un tope de peso (10 MB; el PDF, 5 MB). Si la subida no termina, no se guarda nada. Fuente: spec §7.2 (Cobros), D-27; alcance de V6a (decisiones 11 y 12). Ver PAG-RN-30 y PAG-RN-31.
- **CAJ-RN-08** Disponible (V6a). Un abono con comprobante nace «En revisión»: no cuenta como cobrado ni confirma el evento mientras no se acepte. Fuente: spec §7.2 (Cobros), D-27. Ver PAG-RN-32.
- **CAJ-RN-09** Disponible (V6a). La revisión es una cola de uno en uno: la pantalla muestra el comprobante en grande, los datos del abono y tres opciones. Aceptar lo cuenta como cobrado. Rechazar deja el motivo y no cuenta. Saltar pasa al siguiente sin guardar nada y el abono sigue en la cola. Fuente: spec §7.2 (Cobros), D-27. Ver CAJ-RN-15 a CAJ-RN-17.
- **CAJ-RN-10** Disponible (V6a). El efectivo cuenta al momento: se registra sin archivo y no pasa por la cola de revisión. Fuente: spec §7.2 (Cobros), D-27.
- **CAJ-RN-11** Disponible (V6a). Al aceptar o rechazar un abono, el recibo se emite de nuevo con la palabra nueva (Aceptado o Rechazado). Mientras no se revise, el recibo dice «Pendiente». Esta palabra no se confunde con el estado técnico del PDF. Fuente: spec §7.2, D-27. Ver DCM-RN-02.
```

(e) En las demás reglas (CAJ-RN-01 a CAJ-RN-06 y CAJ-RN-12 a CAJ-RN-14) cambia la etiqueta `Planeado (V6)` por `Planeado (V6b)`.

(f) Después de CAJ-RN-14 agrega:

```
- **CAJ-RN-15** Disponible (V6a). «Cobros» está disponible para el Propietario y el Administrador y muestra «Por revisar»: los abonos en revisión de sus salones (el selector de salón filtra), del más antiguo al más nuevo, de uno en uno. El Vendedor no ve Cobros («Cobros (pronto)» deshabilitado): ve el estado de sus abonos en el evento. Fuente: spec §7.2; alcance de V6a (decisión 16).
- **CAJ-RN-16** Disponible (V6a). Cada abono por revisar muestra el comprobante grande (la imagen, o un botón para abrir el PDF), el cliente, el evento, el importe, el método, la fecha efectiva, quién lo registró y cuándo, la referencia y la nota, y dice qué pasaría al aceptarlo: «Con este abono el apartado se confirma», «Aún faltan $… de anticipo» y el saldo que quedaría. Si el abono ya no se puede aceptar, lo dice y solo deja rechazarlo. Fuente: alcance de V6a (decisiones 6 y 16).
- **CAJ-RN-17** Disponible (V6a). Aceptar y rechazar piden confirmación con resumen y rechazar pide un motivo. Si otra persona ya lo revisó, la pantalla dice «Ya fue revisado por …». Saltar no guarda nada: los saltados de esta sesión siguen en la cola. Sin abonos pendientes dice «No hay abonos por revisar.». Fuente: alcance de V6a (decisiones 7 y 9).
- **CAJ-RN-18** Disponible (V6a). Inicio avisa al Propietario y al Administrador cuántos abonos hay por revisar («Abonos por revisar (n)») y qué apartados vencieron con dinero solo en revisión. Fuente: spec §7.2 (Inicio); alcance de V6a (decisión 5).
```

(g) En «Dónde se ve» agrega la pantalla `/cobros` («Por revisar») y el enlace «Ver comprobante» de la pestaña Pagos del evento. En «Límites actuales» agrega `- **Caja, movimientos, reporte diario y gastos**: Planeado (V6b). Cobros solo tiene «Por revisar».` y en «Referencias» agrega:

```
  - CAJ-RN-07 a CAJ-RN-11: `tests/db/payment-proofs.test.ts`, `tests/db/register-payment-review.test.ts`, `tests/db/accept-payment.test.ts`, `tests/db/reject-payment.test.ts`, `tests/e2e/v6a-comprobantes.spec.ts`.
  - CAJ-RN-15 a CAJ-RN-18: `tests/db/review-queries.test.ts`, `tests/db/home-pending.test.ts`, `tests/unit/cobros-skip.test.ts`, `tests/unit/cobros-effect.test.ts`, `tests/unit/nav.test.ts`, `tests/e2e/v6a-comprobantes.spec.ts`, `tests/e2e/v5.5-front.spec.ts`.
```
(deja sin prueba, como están, las reglas Planeado de V6b).

- [ ] **Step 4: Etiqueta «Otro» y textos que cambian**

Run: `grep -rn "Transferencia u Otro\|«Otro»\|OTHER: 'Otro'\|Revisión del abono" docs`
Corrige cada resultado al estado nuevo: `Efectivo, Transferencia u Otro` → `Efectivo, Transferencia o Depósito u otro`; `«Otro»` (en el método de pago) → `«Depósito u otro»` (incluye `qa/casos/calendario-y-disponibilidad.md` línea 208 y `manual/administrador.md` línea 275 sobre el método de la devolución); `Revisión del abono: Pendiente` queda correcto solo para abonos con comprobante: para abonos en efectivo di «Aceptado». **No** cambies los «Otro» que no son el método (por ejemplo el nombre de un salón de ejemplo).

- [ ] **Step 5: Glosario**

En `docs/glosario.md` (misma forma de columnas que las filas vecinas):
- Fila «Método de pago»: texto `Cómo se recibió el abono: Efectivo, Transferencia o Depósito u otro. Las transferencias y los depósitos llevan comprobante y quedan en revisión.`
- Fila «Cobrado»: agrega al final de su definición `Un abono en revisión no cuenta.`
- Fila «Vencimiento del apartado»: cambia `Si pasa el plazo sin ningún abono, el apartado se libera solo; con un abono, no.` por `Si pasa el plazo sin ningún abono, el apartado se libera solo; con un abono, o con uno en revisión, no.`
- Filas nuevas (junto a «Abono (pago)»): «Abono en revisión» — `Abono con comprobante (transferencia o depósito) que todavía no acepta un administrador. No cuenta como cobrado ni confirma el apartado; en el evento dice «En revisión».`; «Comprobante» — `Imagen o PDF de la transferencia o de la ficha de depósito. Se sube al registrar el abono y se revisa en Cobros.`; «Depósito u otro» — `Método de pago para depósitos bancarios y para cualquier forma distinta de efectivo y transferencia. No es el anticipo (que es lo que hay que cobrar para confirmar un apartado).`

- [ ] **Step 6: Manual**

`manual/vendedor.md`, sección «Registrar un abono» (sigue `docs/plantillas/tarea-manual.md`):
- Paso 3: `Elige el «Método»: Efectivo, Transferencia o Depósito u otro.` y agrega un paso nuevo 4: `Con Transferencia o Depósito u otro aparece «Comprobante (imagen o PDF)»: tócalo y elige la foto o el PDF (hasta 10 MB). Espera a ver «Comprobante listo: <nombre>». Sin comprobante el botón no envía.` (renumera los siguientes).
- En «Al terminar ves» agrega: `Si el abono llevó comprobante, aparece «En revisión · todavía no cuenta como cobrado», «Cobrado» no sube, el apartado no se confirma y la cabecera dice «En revisión: $…». Toca «Ver comprobante» para abrirlo. Cuando un administrador lo acepta aparece «Aceptado el … por …»; si lo rechaza, «Rechazado el … · Motivo: …» y puedes registrar otro abono con otro comprobante.`
- En «Si algo sale mal» agrega: «Adjunta el comprobante del abono» (falta el comprobante), «El comprobante no puede pasar de 10 MB», «Usa una imagen JPEG, PNG o WebP, o un PDF», «El comprobante debe ser una imagen JPEG, PNG o WebP, o un PDF», «No se pudo leer la imagen. Prueba con otra foto o con un PDF» y «No se pudo subir el comprobante. No se guardó nada.» (con la regla [PAG-RN-30](../funciones/pagos-y-saldo.md#reglas) o [PAG-RN-31](../funciones/pagos-y-saldo.md#reglas) según corresponda).
- En «Apartar y abonar» (líneas del método) aplica el mismo cambio de nombre del método y una frase: `Con Transferencia o Depósito u otro el abono queda en revisión y el apartado no se confirma hasta que se acepte.`
- En «Próximamente» quita lo que ya existe y deja `Cobros con movimientos y gastos (V6b)`.

`manual/administrador.md`: antes de `## Disponibilidad` agrega esta sección y actualiza «Próximamente» igual que arriba:

```
## Revisar abonos

### Revisar los abonos en Cobros

**Para qué:** aceptar o rechazar las transferencias y los depósitos que registró el equipo, mirando su comprobante.
**Quién:** Administrador (en sus salones) y Propietario ([permisos](../qa/permisos.md)).

1. Toca «Cobros» en la barra. Si tienes varios salones, usa el selector de salón de arriba.
2. Mira el comprobante grande y compáralo con el importe, el método, la fecha efectiva y la referencia. Toca «Abrir la imagen completa» o «Abrir el comprobante (PDF)» para verlo aparte.
3. Lee qué pasaría al aceptar: «Con este abono el apartado se confirma.» o «Aún faltan $… de anticipo.», y el saldo que quedaría.
4. Toca «Aceptar» y luego «Confirmar aceptación». O toca «Saltar» para dejarlo para después y ver el siguiente.

**Al terminar ves:** el siguiente abono, o «No hay abonos por revisar.». En el evento, el abono dice «Aceptado el … por …», «Cobrado» sube y, si llegó al anticipo, queda Confirmado. Se emite un recibo nuevo que dice «Aceptado»; el anterior queda como versión anterior.
**Si algo sale mal:**

- «Ya fue revisado por …» significa que otra persona lo decidió antes ([regla PAG-RN-33](../funciones/pagos-y-saldo.md#reglas)).
- Un aviso sobre el apartado vencido o el cargo pendiente, con «Aceptar» deshabilitado, significa que el abono ya no se puede aceptar; puedes rechazarlo con motivo ([regla CAJ-RN-16](../funciones/caja-gastos-cobros.md#reglas)).
- «No se pudo completar. Revisa tu conexión e inténtalo de nuevo.» significa que se cortó la conexión; vuelve a tocar el botón, no se duplica nada.

### Rechazar un abono

**Para qué:** dejar sin efecto un abono cuyo comprobante no coincide.
**Quién:** Administrador (en sus salones) y Propietario.

1. En «Cobros», con el abono a la vista, toca «Rechazar».
2. Escribe el «Motivo del rechazo» (de 3 a 500 caracteres). No se imprime en el recibo.
3. Toca «Confirmar rechazo».

**Al terminar ves:** el siguiente abono. En el evento el abono queda «Rechazado el … · Motivo: …», sin efecto en lo cobrado ni en la comisión. Si ya no queda otro dinero y el apartado había vencido, vuelve a poder vencer ([regla PAG-RN-34](../funciones/pagos-y-saldo.md#reglas)).
```
En «Decidir un apartado vencido con abono» agrega una frase: `Si el dinero está en un abono «En revisión», primero acéptalo o recházalo en Cobros (PAG-RN-35).`

`manual/propietario.md`: agrega, donde el manual remite a las tareas del Administrador, una línea `Revisar abonos en Cobros: igual que el Administrador, en todos los salones; ver [Revisar los abonos en Cobros](administrador.md#revisar-los-abonos-en-cobros).`

- [ ] **Step 7: QA**

En `qa/casos/pagos-y-saldo.md` agrega, después de `QA-PAG-23` (con la forma de `docs/plantillas/caso-qa.md`; cada caso lleva su tabla de campos, **Precondición**, **Pasos**, **Resultado esperado** y **Negativos**):

```
### QA-PAG-24 — Una transferencia con comprobante queda «En revisión»

| Campo        | Valor                                                                                                                      |
| ------------ | -------------------------------------------------------------------------------------------------------------------------- |
| Prioridad    | alta                                                                                                                       |
| Cubre        | [PAG-RN-30](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-31](../../funciones/pagos-y-saldo.md#reglas) · [PAG-RN-32](../../funciones/pagos-y-saldo.md#reglas) · D-27 |
| Rol          | Vendedor (Salón A)                                                                                                         |
| Dispositivo  | Móvil 390×844 y escritorio ≥1280                                                                                           |
| Automatizado | parcial: `tests/e2e/v6a-comprobantes.spec.ts` (como Propietario)                                                           |

**Precondición:** un evento Apartado vigente en el Salón A, contratado $15,000.00, sin abonos. Una foto JPEG de menos de 10 MB.

**Pasos:**

1. Abre el evento y toca la pestaña «Pagos».
2. Escribe «Importe» `4500` y elige «Método» «Transferencia».
3. Toca «Registrar abono» sin elegir archivo.
4. Toca «Comprobante (imagen o PDF)» y elige la foto. Espera.
5. Toca «Registrar abono».

**Resultado esperado:** Paso 2: aparece «Comprobante (imagen o PDF)» y el texto «Este abono quedará «En revisión»: no cuenta como cobrado ni confirma el evento hasta que un administrador lo acepte.». Paso 3: el navegador pide adjuntar el comprobante y la lista sigue en «Todavía no hay abonos.». Paso 4: se ve «Subiendo el comprobante… n %» y luego «Comprobante listo: <nombre>». Paso 5: el abono aparece con «En revisión · todavía no cuenta como cobrado» y «Ver comprobante»; «Cobrado» sigue en $0.00; la cabecera dice «En revisión: $4,500.00. Todavía no cuenta como cobrado ni confirma el evento.»; la insignia sigue en «Apartado».

**Negativos:**

- Elige «Efectivo»: el comprobante desaparece y el abono cuenta al momento.
- Un archivo de texto renombrado `.jpg` → «El comprobante debe ser una imagen JPEG, PNG o WebP, o un PDF».
- Un archivo de más de 10 MB → «El comprobante no puede pasar de 10 MB».
- Un `.heic` → «Usa una imagen JPEG, PNG o WebP, o un PDF».
- Sin conexión durante la subida → «No se pudo subir el comprobante. Revisa tu conexión: no se guardó nada.» y la lista sigue sin abonos.
```

Y con la misma forma agrega estos casos:
- **QA-PAG-25 — El Administrador acepta un abono en Cobros** (Cubre PAG-RN-33, PAG-RN-36, CAJ-RN-15 a CAJ-RN-17, COM-RN-16; Rol Administrador (Salón A); ambos tamaños; automatizado parcial `tests/e2e/v6a-comprobantes.spec.ts`). Precondición: el abono de QA-PAG-24. Pasos: entra a «Cobros»; compara el comprobante; toca «Aceptar»; lee el resumen; toca «Confirmar aceptación». Esperado: encabezado «Cobros», el comprobante grande y los datos, «Con este abono el apartado se confirma. Saldo después: pendiente $10,500.00 · a favor $0.00.»; al confirmar, «No hay abonos por revisar.»; en el evento queda Confirmado, «Cobrado» $4,500.00, «Aceptado el … por <nombre>» y, en Documentos, un recibo nuevo (el anterior como versión anterior) y el contrato. Negativo: dos administradores aceptan el mismo abono a la vez → el segundo ve «Ya fue revisado por <nombre>».
- **QA-PAG-26 — Rechazar un abono con motivo** (Cubre PAG-RN-34; Administrador; ambos; automatizado parcial). Pasos: en «Cobros» toca «Rechazar»; deja el motivo vacío y toca «Confirmar rechazo»; escribe «El monto no coincide con el comprobante» y confirma. Esperado: con el motivo vacío el navegador lo pide; después «No hay abonos por revisar.»; en el evento: importe tachado, «Rechazado el … · Motivo: El monto no coincide con el comprobante», «Cobrado» $0.00, sigue Apartado y no hay botón de anular; el recibo nuevo dice «Rechazado» y no trae el motivo.
- **QA-PAG-27 — Un apartado vencido con abono en revisión no vence** (Cubre PAG-RN-35, CAL-RN-11; Administrador; escritorio; automatizado: `tests/db/expire-pending-review.test.ts`; requiere esperar el plazo del apartado con `pnpm worker` corriendo, porque la interfaz no permite acortarlo). Esperado: pasado el plazo el evento sigue Apartado con «Apartado vencido con abono en revisión: un administrador debe aceptarlo o rechazarlo.»; Inicio lista «Apartado vencido con abono en revisión»; otro apartado sobre esa fecha choca; al rechazar el abono, en unos 2 minutos el apartado pasa a Vencido; si en cambio se acepta un abono registrado antes del vencimiento, el evento queda Confirmado.
- **QA-PAG-28 — Alcance de los comprobantes** (Cubre PAG-RN-37, CAJ-RN-15; Vendedor (Salón A) y Propietario; ambos; automatizado parcial `tests/db/payment-proofs.test.ts`). Precondición: un abono con comprobante en el Salón A y otro en el Salón B. Pasos: como Vendedor abre el evento del Salón A y toca «Ver comprobante»; pega la dirección `/api/payment-proofs/<id>` del abono del Salón B (cópiala siendo Propietario); abre `/cobros` por su dirección; mira la barra. Esperado: el comprobante del Salón A se abre; el del Salón B responde «no encontrado»; `/cobros` responde «Página no encontrada»; la barra dice «Cobros (pronto)» deshabilitado.
- **QA-PAG-29 — Cobros: vacío, saltar, error y contenido extenso** (Cubre CAJ-RN-15 a CAJ-RN-17; Administrador; ambos; automatizado parcial `tests/unit/cobros-skip.test.ts`). Pasos: entra sin abonos pendientes; con dos abonos toca «Saltar» en el primero; registra una referencia de 120 caracteres y una nota de 500; corta la conexión y toca «Confirmar aceptación»; con un evento Cancelado y un abono por encima del cargo abre su revisión. Esperado: «No hay abonos por revisar.»; «Saltar» muestra el segundo, con «saltados en esta sesión: 1», y en el último ya no hay «Saltar»; el texto largo no rompe la pantalla ni a 390 px; sin conexión «No se pudo completar. Revisa tu conexión e inténtalo de nuevo.» y el abono sigue en la cola; con el cargo superado un aviso y «Aceptar» deshabilitado.
- **QA-PAG-30 — El recibo dice la palabra de la revisión** (Cubre DCM-RN-02; Administrador; escritorio; automatizado parcial `tests/db/accept-payment.test.ts`). Precondición: un abono en efectivo y uno con comprobante ya aceptado. Esperado: el recibo del efectivo dice «Revisión del abono: Aceptado»; el del abono aceptado también, con el recibo anterior («Pendiente») como versión anterior en Documentos; en un abono rechazado el recibo nuevo dice «Rechazado» sin motivo.

Cuida que cada caso lleve la tabla de campos completa (Prioridad, Cubre, Rol, Dispositivo, Automatizado), **Precondición**, **Pasos** numerados, **Resultado esperado** y **Negativos** donde apliquen. Cada ID, de `QA-PAG-24` a `QA-PAG-30`, debe ser único.

`qa/permisos.md`: en la sección de pagos agrega estas filas (misma forma de columnas que las vecinas: acción, Propietario, Administrador, Vendedor, Regla) y actualiza `Estado:` a `Disponible (V0–V6a)` con `Revisado:` de hoy:

```
| Registrar un abono con Transferencia o «Depósito u otro» (con comprobante) | Permitido | Permitido en sus salones | Permitido en sus salones (solo con fecha de hoy) | PAG-RN-30, PAG-RN-32 |
| Abrir «Ver comprobante» de un abono | Permitido | Permitido en sus salones | Permitido en sus salones | PAG-RN-37 |
| Abrir «Cobros» (`/cobros`) | Permitido | Permitido en sus salones | Bloqueado: página no encontrada (la barra dice «Cobros (pronto)») | CAJ-RN-15 |
| Aceptar o rechazar un abono en revisión | Permitido | Permitido en sus salones | Oculto (no hay Cobros) | PAG-RN-33, PAG-RN-34 |
```

`qa/preparacion.md`: en el apartado de preparación agrega esta frase: «Para los casos QA-PAG-24 en adelante ten a la mano una foto JPEG o PNG de menos de 10 MB, un PDF de prueba, un archivo de texto renombrado a .jpg y un archivo de más de 10 MB.» En `qa/casos/documentos.md` y `qa/casos/calendario-y-disponibilidad.md` ajusta lo que Step 4 haya marcado.

- [ ] **Step 8: Técnica**

`tecnica/datos.md`: junto a la mención de `payments`/`refunds`, agrega:
- `payments.status` ahora es `PENDING_REVIEW | POSTED | REJECTED | REVERSED`; el disparador `payments_guard` solo deja pasar `PENDING_REVIEW → POSTED | REJECTED` y `POSTED → REVERSED` (I-03), y hay un índice `payments(status, recorded_at)` para la cola.
- `payment_reviews`: la decisión de revisión (aceptada o rechazada, con motivo obligatorio al rechazar, quién y cuándo); un hecho inmutable, único por abono.
- `payment_proofs`: el comprobante (tipo, ruta en `FILES_DIR/proofs`, hash SHA-256, tamaño, quién lo subió); en espera con `payment_id` nulo (borrable) y, adjunto, histórico (I-10): un disparador impide borrarlo, editarlo o reasignarlo.

`tecnica/modulos.md`: en la fila de `payments` agrega las tablas `payment_reviews` y `payment_proofs` y, en el servicio, `review`, `stageProof`, `attachProof` e `inReviewFor`; en la tabla de casos de uso agrega `accept-payment` («Acepta un abono en revisión: candado, idempotencia, cuenta el abono con la regla común de `post-payment`, escribe la comisión y re-emite el recibo»), `reject-payment` («Rechaza un abono en revisión con motivo y re-emite el recibo como Rechazado; sin efecto contable»), `stage-payment-proof` («Valida, compacta y deja un comprobante en espera; lo adjunta `registerPayment`») y `open-payment-proof` («Sirve un comprobante con el alcance del salón y verifica su hash»); cambia la descripción de `expirable-holds` por `Filtra, de una lista de apartados vencidos, los que no tienen dinero cobrado ni abonos en revisión (withoutMoneyInPlay).`; cambia la de `expire-hold` por `Expira un apartado vencido sin cobros ni abonos en revisión.`; y la de `post-payment` por `Regla común de abono: pago (en revisión o cobrado), comprobante, saldo, confirmación por anticipo y comisión (settlePaymentInTx, que reutiliza accept-payment), recibo y contrato automático.`

`tecnica/trabajos.md`: en la fila de `maintenance.cleanup` agrega `y los comprobantes en espera (sin abono) de más de un día, con su archivo`.

`tecnica/arquitectura.md`: en «Recorrido real: registrar un abono» agrega el paso previo de subida del comprobante (`POST /api/payment-proofs`, paso 1) y la bifurcación: el efectivo cuenta y escribe comisión en el acto; la transferencia y el depósito quedan `PENDING_REVIEW` hasta `acceptPayment` / `rejectPayment`.

- [ ] **Step 9: Formato y verificación**

Run: `pnpm prettier --write docs/funciones docs/manual docs/qa docs/tecnica docs/glosario.md` (solo los archivos que tocaste; no reformatees `docs/agent/README.md`, que ya falla por otra causa)
Run: `pnpm docs:check`
Expected: `docs:check OK`.
Run: `node --test scripts/docs/*.mjs`
Expected: 12/12 (o los que haya).

- [ ] **Step 10: Commit**

```bash
git add docs
git commit -m "docs(v6a): comprobantes y revisión de abonos en catálogo, manual, QA, técnica y glosario" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 13: Puerta de V6a — verificación completa y revisión renderizada

**Files:**
- Create (git-ignorado): `.superpowers/v6a/revision/` con las capturas y el informe.
- No se edita código salvo para corregir lo que esta revisión encuentre (cada corrección, con su prueba y su commit).

**Interfaces:**
- Consumes: todo lo anterior.
- Produces: el informe de cierre que el coordinador registra en `docs/status.md` (el ejecutor **no** edita `docs/status.md`, ni fusiona, ni hace push).

- [ ] **Step 1: Verificación automática completa**

Run:
```bash
pnpm check:versions && pnpm typecheck && pnpm lint && pnpm test && pnpm test:db && pnpm build && pnpm test:e2e && pnpm prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma && pnpm docs:check
git diff main -- package.json pnpm-lock.yaml
```
Expected: todo exit 0; `lint` con 0 errores (warnings previos: `prettier.config.mjs` y `jsx-a11y/alt-text` de los layouts de react-pdf; ninguno nuevo); `migrate diff` → `No difference detected.`; el `diff` de `package.json`/`pnpm-lock.yaml` solo agrega `sharp` 0.35.5 como dependencia directa. Anota el conteo exacto de cada suite (`pnpm test`, `pnpm test:db`, `pnpm test:e2e`). Si algo falla, corrige con una prueba y un commit; no marques nada como verificado sin el comando corrido.

- [ ] **Step 2: Preparar el entorno de la revisión renderizada**

Con la base de desarrollo migrada (`pnpm prisma migrate dev`) y el Propietario creado (`OPERATOR=<tu nombre> pnpm cli create-owner …`), arranca `pnpm dev` y `pnpm worker`. Entra como Propietario y, en Configuración, crea **dos salones** (A y B), un **Administrador** y un **Vendedor** asignados solo al Salón A (ver `docs/qa/preparacion.md`). Ten a la mano: una foto JPEG grande (varios MB), un PNG, un PDF, un archivo de texto renombrado `.jpg` y uno de más de 10 MB. Guarda las capturas en `.superpowers/v6a/revision/<rol>-<ancho>-<pantalla>-<estado>.png` y un `informe.md` con una fila por celda.

- [ ] **Step 3: Revisión como Propietario, Administrador y Vendedor, a 390 y 1280 px (D-25, CA-25)**

Con el navegador integrado (o Playwright con el viewport indicado), recorre cada celda y captura. Anota cada hallazgo como Critical / Important / Minor.

| Pantalla | Estados a ver | Roles |
|---|---|---|
| Evento → Pagos, formulario de abono | Efectivo (sin comprobante); Transferencia sin archivo; subiendo (con red lenta del navegador); listo; error por archivo `.jpg` falso, por más de 10 MB y por `.heic`; sin conexión | P, A, V |
| Evento → Pagos, lista | abono En revisión; Aceptado; Rechazado con motivo; referencia de 120 caracteres y nota de 500 sin romper la retícula | P, A, V |
| Evento, cabecera | «En revisión: $…» y «Apartado vencido con abono en revisión» | P, A, V |
| `/cobros` | vacío; un abono con imagen; con PDF; sin comprobante; bloqueado (evento Cancelado por encima del cargo, «Aceptar» deshabilitado); resumen de aceptar; formulario de rechazo con error; «Saltar» y el contador de saltados; texto extenso; error al aceptar sin conexión; carga | P, A (V recibe «Página no encontrada») |
| Barra de navegación | «Cobros» habilitado para P/A; «Cobros (pronto)» deshabilitado para V, a 390 y 1280 | P, A, V |
| Inicio | «Abonos por revisar (n)» y «Apartado vencido con abono en revisión» para P/A; nada de eso para V | P, A, V |
| Comprobante por dirección | el del Salón A lo abre el Vendedor; el del Salón B responde «no encontrado»; `/cobros` por dirección para V | V |

Además verifica: foco visible y orden de tabulación del formulario de abono y de la cola; que el botón de Aceptar/Rechazar mida ≥ 44 px; que ninguna acción anuncie éxito antes de la respuesta del servidor; y el modo claro y oscuro del esquema de la instalación. Si hay un iPhone o el simulador de iOS, sube una foto desde la fototeca y anota qué formato entrega el selector (la decisión 12 deja HEIC fuera); si no, **anótalo como no verificado**.

- [ ] **Step 4: Informe de cierre**

Entrega al coordinador, en `informe.md` y en el mensaje final, esta lista (sin omitir lo que no se hizo):

1. Commits de la rama (`git log --oneline main..v6a-comprobantes`).
2. Conteos exactos de `pnpm test`, `pnpm test:db`, `pnpm test:e2e`, y resultado de `typecheck`, `lint`, `build`, `check:versions`, `migrate diff` y `docs:check`.
3. **Verificado** (qué se corrió y cómo) frente a **implementado** (lo que solo está en el árbol).
4. La matriz de la revisión renderizada: celdas cubiertas, hallazgos por severidad y cómo se resolvió cada uno.
5. **No verificado:** `sharp` en la imagen de Docker si Docker no estaba disponible (Task 0), HEIC/Safari iOS, lectores de pantalla, y cualquier celda de la matriz sin capturar.
6. Desviaciones respecto al alcance: las decisiones técnicas T-1 a T-5 de este plan y, si las hubo, cualquier otra.
7. Propuesta de cambios al spec r7 (la lista del alcance más T-1 a T-5), de `docs/status.md` (fila de cierre de V6a) y una línea para `docs/producto/` sobre comprobantes, **sin aplicarlos**.
8. Pendientes: lo que se aparcó con su motivo.

No fusiones la rama ni hagas push: lo decide el usuario con el coordinador.

---

## Cobertura del alcance (autorrevisión)

| Decisión del alcance | Dónde se implementa y prueba |
|---|---|
| 1 V6 en dos entregas | Encabezado del plan; V6b queda fuera |
| 2 abono Pendiente = estado de `Payment` | Task 1 (enum y trigger), Task 2 (dominio), Task 5 (registro) |
| 3 métodos que piden comprobante; «Depósito u otro» | Task 2 (`requiresProof`, etiquetas), Task 5 (schemas), Task 9 (formulario), Task 12 |
| 4 lo anterior queda como está | Task 1 (la migración no toca filas), Task 12 (DCM-RN-02) |
| 5 el apartado no vence solo; se marca | Task 2 (`isExpirable`, indicador), Task 6, Task 9 (cabecera), Task 10 (Inicio) |
| 6 / 6 bis aceptar con la misma regla; apartado vencido por revisión | Task 5 (`settlePaymentInTx`), Task 7 (`acceptPayment`, pruebas T-2) |
| 7 rechazar sin efecto contable | Task 7 (`rejectPayment`), Task 6 (vuelve a poder expirar) |
| 8 la caja fecha por `paidAt` | Task 7 (prueba: `paidAt` y `recordedAt` no cambian), Task 12 (PAG-RN-36) |
| 9 saltar sin rastro | Task 10 (`skip.ts`, URL) |
| 10 quién revisa | Task 2 (`payment.review`), Task 7 (pruebas: Administrador registra y acepta, Vendedor y otro salón Forbidden) |
| 11 subida en dos pasos | Task 4 (ruta, `stagePaymentProof`, limpieza), Task 5 (`attachProof` en la transacción), Task 9 (`ProofField`) |
| 12 tipos y límites | Task 3 (`proof-file`, `proof-image`), Task 4 (pruebas), Task 9 (aviso temprano) |
| 13 un comprobante por abono; el efectivo lo ignora | Task 1 (único), Task 5 (prueba de efectivo con `proofId`) |
| 14 quién ve el comprobante | Task 4 (`openPaymentProof`, pruebas de alcance) |
| 15 recibos re-emitidos | Task 5 (`reissueReceiptInTx`), Task 7 (pruebas de recibo), Task 12 (DCM-RN-02) |
| 16 Cobros con «Por revisar» para P/A | Task 8 (consultas), Task 10 (pantalla y navegación) |
| 17 scopes de idempotencia | Task 7 (`payment.accept`, `payment.reject`; pruebas CA-4) |
| 18 fuera de V6a | No se implementa: caja, gastos y pantallas de comisiones quedan en V6b |
| T-1 índice normal | Task 1 |
| T-2 apartado vencido por revisión | Task 2 (`holdExpiredForReview`), Task 7, Task 8 (`blockedMessage`) |
| T-3 estado de cuenta | Task 5 (filtro y prueba) |
| T-4 comprobante por salón | Task 4 |
| T-5 etiqueta única | Task 2, Task 5 |

**Pruebas del alcance:** unitarias (transiciones, método → estado, archivo, `enRevision`, `expirable`): Tasks 2, 3; con PostgreSQL real (estado nuevo, aceptar, rechazar, carreras con dos conexiones —aceptar/rechazar, aceptar/aceptar, aceptar/expirar—, idempotencia, alcance, orden de comisión, trigger I-03, archivos y limpieza): Tasks 1, 4–8; e2e a 390 px (el proyecto de Playwright usa `iPhone 13`) con aceptar y rechazar: Task 11; revisión renderizada P/A/V a 390 y 1280: Task 13. CA-27 se redacta en el spec r7 (no se cita en la documentación hasta entonces).

## Fuera de este plan

Caja, movimientos y reporte diario (CA-13, CA-18), gastos, pantallas de comisiones, ajustes y pago al vendedor (CA-12 completo), varios comprobantes por abono, HEIC, OCR, comprobante en devoluciones, aviso por WhatsApp al vendedor al rechazar, el modo de mantenimiento `503` en la ruta de subida (el mecanismo llega en V9), y los cambios al spec r7, al plan maestro y a `docs/status.md`, que decide el coordinador con el usuario.
