# Ola QA de impacto bajo y medio — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Corregir los hallazgos de QA de impacto bajo y medio que el corte aprobado dejó dentro de la ola, sin abrir los de impacto mayor.

**Architecture:** Cada tarea cierra un hallazgo en la capa que ya tiene el dato o la regla. El servidor sigue siendo quien rechaza una fecha pasada y quien guarda el teléfono y el descuento; la pantalla solo impide el gesto. No hay migración ni importador.

**Tech Stack:** Next.js App Router, React 19, Zod 4, Vitest 5, Prisma 7.10.0, Tailwind con tokens semánticos. Comandos: `pnpm test` (unitarias), `pnpm test:db` (PostgreSQL). `pnpm` está en `/Users/ingbrandonmtz/.local/node/bin`.

**Spec:** `docs/superpowers/plans/2026-10-28-qa-hallazgos-causas.md`. Donde ese análisis dice «sí» y este plan lo deja fuera, gana el corte de Global Constraints.

## Global Constraints

- Base de trabajo: `main` en `0c9355d`. No mezclar la rama `planes-por-instalacion`.
- Español en la interfaz. Controles táctiles de al menos 44 px. Sin hex de marca en componentes: colores del calendario salen de los tokens que ya usa `CALENDAR_PAINT`.
- Dinero en `bigint` centavos. Fechas solo con `src/lib/time`. Prohibido `new Date(y, m, d)`.
- Un gasto ya guardado no se edita. Anularlo usa `voidExpense`. I-03 y el trigger no se tocan.
- Abonos, gastos y devoluciones pueden llevar una fecha de un día anterior. Esa fecha no crea el evento ni la cita.
- Un registro manual no puede dejar un evento o una cita en un día anterior a hoy, en la zona de ese evento o esa cita. Hoy sí. No se construye un importador ni un interruptor en el formulario.
- El descuento se captura en positivo y se guarda negativo. No hay modo de porcentaje. El tope del vendedor se mantiene.
- El teléfono de México se guarda en 10 dígitos. Se aceptan `52`, `+52`, `01` y la máscara. Un `+1` se rechaza.
- El aviso de capacidad no impide guardar. La captura rápida no pide asistentes.
- Las acciones de reserva se quedan en Datos. No se mueven a Acciones.
- Fuera de la ola: hallazgos 4, 6, 8, 9, 16, 24 y 25; el porcentaje del 3; el `+1` del 17; editar un gasto; filtrar Cobros; el arranque de Next.
- No editar `docs/status.md`, `docs/decisions.md` ni el índice maestro.
- No arreglar los fallos previos de `tests/unit/cash-day.test.ts`, `tests/unit/no-brand-hex.test.ts` ni `tests/db/auth-access.test.ts`.
- Un commit por tarea, mensaje `fix(scope): …`. Sin secretos.

---

### Task 1: Saltar se queda en Por revisar

Hallazgo 7.

**Files:**
- Modify: `src/app/(app)/cobros/skip.ts`
- Test: `tests/unit/cobros-skip.test.ts`

**Interfaces:**
- Consumes: `skipHref({ skipped, currentId, venue })` ya existe.
- Produces: la misma firma. La URL incluye `tab=revisar`.

- [ ] **Step 1: Write the failing test**

En `tests/unit/cobros-skip.test.ts`, sustituir las dos expectativas de `skipHref`:

```ts
expect(skipHref({ skipped: [], currentId: 'a', venue: 'todos' })).toBe(
  '/cobros?omitidos=a&tab=revisar',
)
expect(skipHref({ skipped: ['a'], currentId: 'b', venue: 'v1' })).toBe(
  '/cobros?omitidos=a%2Cb&salon=v1&tab=revisar',
)
```

`queueHref` y `restartHref` no llevan `tab`.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test tests/unit/cobros-skip.test.ts`

Expected: FAIL porque la URL no tiene `tab=revisar`.

- [ ] **Step 3: Write minimal implementation**

En `skipHref`, después de armar `omitidos`:

```ts
export function skipHref(p: { skipped: readonly string[]; currentId: string; venue: string }): string {
  const params = new URLSearchParams({ omitidos: [...p.skipped, p.currentId].join(',') })
  params.set('tab', 'revisar')
  return withVenue(params, p.venue)
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test tests/unit/cobros-skip.test.ts`

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/app/(app)/cobros/skip.ts tests/unit/cobros-skip.test.ts
git commit -m "$(cat <<'EOF'
fix(cobros): Saltar se queda en Por revisar

EOF
)"
```

---

### Task 2: El CSV no saca de Reportes

Hallazgo 10.

**Files:**
- Modify: `src/app/(app)/reportes/report-blocks.tsx` (los dos `<a>` de exportar, cerca de la línea 261)
- Test: `tests/unit/reportes-page.test.ts` si ya renderiza el enlace; si no, añadir ahí un caso que renderice `ReportBlock` o el componente que pinta «Exportar CSV».

**Interfaces:**
- Consumes: `reportHref` no cambia.
- Produces: el enlace sigue apuntando a `/api/exports/…` y lleva `download`.

- [ ] **Step 1: Write the failing test**

Localizar en `tests/unit/reportes-page.test.ts` el render que contiene «Exportar CSV». Añadir:

```ts
const link = container.querySelector('a[href*="/api/exports/"]')
expect(link?.getAttribute('download')).toBe('')
```

Si el archivo no renderiza el bloque, crear el assert sobre el markup de la función que exporta el enlace. El `download` vacío pide al navegador guardar el archivo y quedarse en la página.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test tests/unit/reportes-page.test.ts`

Expected: FAIL porque el enlace no tiene `download`.

- [ ] **Step 3: Write minimal implementation**

En los dos `<a className={EXPORT_LINK}>`:

```tsx
<a className={EXPORT_LINK} href={reportHref(slug, dates, venueId)} download>
  Exportar CSV
</a>
```

El segundo enlace (`extra.label`) lleva el mismo `download`. No usar `target="_blank"`. No cambiar la ruta.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test tests/unit/reportes-page.test.ts`

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/app/(app)/reportes/report-blocks.tsx tests/unit/reportes-page.test.ts
git commit -m "$(cat <<'EOF'
fix(reportes): el CSV se descarga sin salir de la pantalla

EOF
)"
```

Safari en el teléfono puede ignorar `download`. Anotarlo en el informe de la tarea; no cambiar la ruta por eso.

---

### Task 3: La nota del gasto se vuelve a ver

Hallazgo 5.

**Files:**
- Modify: `src/app/(app)/eventos/[id]/page.tsx` (el select del gasto)
- Modify: `src/app/(app)/eventos/[id]/payments-tab.tsx` (`ExpenseView` y la tarjeta)
- Modify: la consulta del detalle de Cobros que arma el movimiento de un gasto (`src/app/(app)/cobros/movements.tsx` o el query que alimenta `movement-detail.tsx`)
- Modify: `src/app/(app)/cobros/movement-detail.tsx`
- Test: `tests/unit/` del markup de la tarjeta, o un test de la función que proyecta el detalle si ya existe. Si no hay test de markup, añadir `tests/unit/expense-note.test.ts` que pruebe un helper puro.

**Interfaces:**
- Consumes: columna `expenses.note` (`string | null`).
- Produces: `ExpenseView.note: string | null`. El detalle de Cobros muestra la nota solo si tiene texto.

- [ ] **Step 1: Write the failing test**

Crear `tests/unit/expense-note.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { expenseNoteLine } from '@/app/(app)/cobros/expense-note'

describe('nota del gasto', () => {
  it('no pinta una línea si la nota está vacía', () => {
    expect(expenseNoteLine(null)).toBeNull()
    expect(expenseNoteLine('   ')).toBeNull()
  })

  it('devuelve el texto recortado', () => {
    expect(expenseNoteLine('  Flores del pasillo  ')).toBe('Flores del pasillo')
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test tests/unit/expense-note.test.ts`

Expected: FAIL porque el módulo no existe.

- [ ] **Step 3: Write minimal implementation**

`src/app/(app)/cobros/expense-note.ts`:

```ts
export function expenseNoteLine(note: string | null | undefined): string | null {
  const text = note?.trim() ?? ''
  return text.length > 0 ? text : null
}
```

En la consulta del evento, pedir `note: true` y pasarlo en `ExpenseView`. En la tarjeta, debajo de categoría y estado:

```tsx
{expenseNoteLine(expense.note) ? (
  <p className="mt-0.5 text-sm [overflow-wrap:anywhere]">{expenseNoteLine(expense.note)}</p>
) : null}
```

En el detalle de Cobros, leer `expenses.note` del gasto de ese movimiento (sin cambiar la vista `cash_movements`) y, si `expenseNoteLine` devuelve texto, añadir:

```tsx
<div>
  <dt className="text-muted-foreground">Nota</dt>
  <dd className="[overflow-wrap:anywhere]">{note}</dd>
</div>
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test tests/unit/expense-note.test.ts`

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/app/(app)/cobros/expense-note.ts src/app/(app)/cobros/movement-detail.tsx src/app/(app)/eventos/[id]/page.tsx src/app/(app)/eventos/[id]/payments-tab.tsx tests/unit/expense-note.test.ts
git commit -m "$(cat <<'EOF'
fix(gastos): la nota guardada se ve en el evento y en Cobros

EOF
)"
```

Incluir en el `git add` el archivo de consulta de Cobros que hayas tenido que tocar para leer `expenses.note`.

---

### Task 4: El detalle del abono dice quién lo aceptó

Hallazgo 12.

**Files:**
- Modify: la consulta del detalle en `src/app/(app)/cobros/` que hoy pide importe y devoluciones del abono
- Modify: `src/app/(app)/cobros/movement-detail.tsx`
- Test: `tests/unit/payment-reviewer-line.test.ts`

**Interfaces:**
- Consumes: `PaymentReview` (`byId`, `at`, `decision`). El nombre sale del usuario de `byId`, igual que «Registrado por».
- Produces: `reviewerLine(decision, name)` → `string | null`.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest'
import { reviewerLine } from '@/app/(app)/cobros/reviewer-line'

describe('quién revisó el abono', () => {
  it('un efectivo no tiene autorizador', () => {
    expect(reviewerLine(null, null)).toBeNull()
  })

  it('un aceptado nombra a quien aceptó', () => {
    expect(reviewerLine('ACCEPTED', 'Ana López')).toBe('Aceptado por Ana López')
  })

  it('un rechazado nombra a quien rechazó', () => {
    expect(reviewerLine('REJECTED', 'Ana López')).toBe('Rechazado por Ana López')
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test tests/unit/payment-reviewer-line.test.ts`

Expected: FAIL porque el módulo no existe.

- [ ] **Step 3: Write minimal implementation**

```ts
export function reviewerLine(
  decision: 'ACCEPTED' | 'REJECTED' | null,
  name: string | null,
): string | null {
  if (!decision || !name) return null
  const verb = decision === 'ACCEPTED' ? 'Aceptado' : 'Rechazado'
  return `${verb} por ${name}`
}
```

Al abrir el detalle de un abono, leer la revisión y el nombre de `byId`. Pintar el resultado de `reviewerLine` junto a «Registrado por». «Registrado por» no cambia de texto: sigue siendo quien lo capturó. Un efectivo no muestra la línea nueva.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test tests/unit/payment-reviewer-line.test.ts`

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/app/(app)/cobros/reviewer-line.ts src/app/(app)/cobros/movement-detail.tsx tests/unit/payment-reviewer-line.test.ts
git commit -m "$(cat <<'EOF'
fix(cobros): el detalle del abono dice quién lo aceptó

EOF
)"
```

Incluir el archivo de la consulta si es distinto de `movement-detail.tsx`.

---

### Task 5: Anular el gasto desde el evento

Hallazgo 2. Solo el botón de anular.

**Files:**
- Modify: `src/app/(app)/cobros/expense-actions.ts` (`voidExpenseAction` revalida el evento si el formulario trae `eventId`)
- Modify: `src/app/(app)/eventos/[id]/payments-tab.tsx`
- Test: el helper no hace falta. Probar la acción con la suite de gastos si ya cubre `voidExpense`. Añadir en `tests/db/` un caso solo si `voidExpense` desde un evento aún no tiene `it`. Buscar `voidExpense` en `tests/db` antes de crear otro.

**Interfaces:**
- Consumes: `voidExpenseAction(expenseId, fd)` y `voidExpenseSchema` (`idempotencyKey`, `reason`).
- Produces: el mismo `Result`. Si `fd` trae `eventId`, `revalidatePath(\`/eventos/${eventId}\`)`.

- [ ] **Step 1: Write the failing test**

Si no existe un `it` que anule un gasto de evento y espere `VOIDED`, añadir uno en el archivo de gastos de `tests/db` que ya usa `voidExpense`, con un propietario del salón y un motivo de al menos la longitud que exige `reasonSchema`. Expected: el gasto queda `VOIDED` y existe `ExpenseVoid`.

- [ ] **Step 2: Run test to verify it fails**

Solo si el `it` es nuevo y la vía de la pantalla aún no llama al caso de uso. Si el caso de uso ya pasa, el fallo que hay que provocar es de UI: un render de `EventExpensesSection` con un gasto `POSTED` no contiene «Anular gasto».

Run: el comando del archivo elegido.

Expected: FAIL por el texto ausente, o el `it` de base en rojo si la anulación del evento aún no está cubierta.

- [ ] **Step 3: Write minimal implementation**

En `voidExpenseAction`, después de `ok`:

```ts
const eventId = String(fd.get('eventId') ?? '').trim()
if (eventId) revalidatePath(`/eventos/${eventId}`)
```

En cada gasto `POSTED` de `EventExpensesSection`, un formulario con motivo, llave de idempotencia y `eventId` oculto. El botón dice «Anular gasto». Al enviar llama `voidExpenseAction(expense.id, fd)`. Un gasto `VOIDED` no muestra el formulario. No hay campos de importe, concepto ni nota.

- [ ] **Step 4: Run test to verify it passes**

Run: el mismo comando del step 2.

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/app/(app)/cobros/expense-actions.ts src/app/(app)/eventos/[id]/payments-tab.tsx
git commit -m "$(cat <<'EOF'
fix(gastos): el evento puede anular un gasto

EOF
)"
```

Añadir el test si se creó o se modificó.

---

### Task 6: Los puntos del calendario se distinguen

Hallazgo 14. Los colores ya son tokens (`bg-muted-foreground`, `bg-warning`, `bg-info`, `bg-success`, `bg-foreground` en `src/modules/scheduling/status-paint.ts`). No inventar hex.

**Files:**
- Modify: `src/components/calendar/month-grid.tsx`
- Test: el test de calendario que ya mire clases, o `tests/unit/month-grid.test.ts`

**Interfaces:**
- Consumes: `MonthDay.dots[].className` y `LegendItem.className`.
- Produces: el punto mide `size-3` (12 px) en la celda y en la leyenda. El `aria-label` del día no se quita.

- [ ] **Step 1: Write the failing test**

Renderizar `MonthGrid` con un día y una leyenda. El punto del día y el de la leyenda tienen la clase `size-3` y no `size-1.5`.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test tests/unit/month-grid.test.ts`

Expected: FAIL por `size-1.5`.

- [ ] **Step 3: Write minimal implementation**

Sustituir `size-1.5` por `size-3` en el punto de la leyenda y en el punto de la celda. No cambiar `CALENDAR_PAINT`.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test tests/unit/month-grid.test.ts`

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/calendar/month-grid.tsx tests/unit/month-grid.test.ts
git commit -m "$(cat <<'EOF'
fix(calendario): los puntos de estado se leen a simple vista

EOF
)"
```

---

### Task 7: Un día pasado no abre una reserva

Hallazgo 22, solo la pantalla. La compuerta del servidor es la Task 8.

**Files:**
- Modify: `src/components/calendar/month-grid.tsx` (`MonthDay` gana `past: boolean`)
- Modify: `src/app/(app)/calendario/page.tsx` (arma los días y `showReservation`)
- Test: `tests/unit/month-grid.test.ts` y, si la página tiene test de `showReservation`, ese archivo. Si la decisión vive en un helper, probar el helper.

**Interfaces:**
- Consumes: `today` ya es `YYYY-MM-DD` en la zona de la empresa. Comparar cadenas ISO es válido.
- Produces: `pastDay(iso, today) => iso < today`. `MonthDay.past`.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest'
import { pastDay } from '@/components/calendar/past-day'

describe('día pasado', () => {
  it('hoy y el futuro no son pasados', () => {
    expect(pastDay('2026-10-28', '2026-10-28')).toBe(false)
    expect(pastDay('2026-10-29', '2026-10-28')).toBe(false)
  })

  it('ayer sí', () => {
    expect(pastDay('2026-10-27', '2026-10-28')).toBe(true)
  })
})
```

Y en el render de `MonthGrid`, un día `past: true` que no es hoy lleva `bg-muted` y no `bg-background` como único fondo.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test tests/unit/month-grid.test.ts`

Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

```ts
export function pastDay(iso: string, today: string): boolean {
  return iso < today
}
```

Al armar cada `MonthDay`, `past: pastDay(iso, today)`. En la celda, si `day.past && !day.today && !day.selected`, la clase de fondo es `bg-muted text-muted-foreground`.

En `calendario/page.tsx`, un día pasado no abre la reserva aunque esté libre:

```ts
const dayIsPast = dia !== undefined && pastDay(dia, today)
const showReservation =
  !dayIsPast && !showBlockForm && (reserva || (Boolean(dia) && dayIsFree))
```

El enlace del día pasado sigue abriendo el día para ver lo que ya hay. No añade `reserva=1`. Un bloqueo que el usuario pida a mano en un día pasado no es un evento ni una cita: no se toca en esta tarea.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test tests/unit/month-grid.test.ts`

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/calendar/past-day.ts src/components/calendar/month-grid.tsx src/app/(app)/calendario/page.tsx tests/unit/month-grid.test.ts
git commit -m "$(cat <<'EOF'
fix(calendario): un día pasado no abre una reserva nueva

EOF
)"
```

---

### Task 8: El servidor rechaza el registro manual en un día pasado

Hallazgo 22. Evento y cita.

**Files:**
- Create: `src/lib/past-date.ts`
- Modify: `src/usecases/quick-capture.ts`
- Modify: `src/modules/events/service.ts` (alta y cambio de `eventDate` / `interestDate`)
- Modify: `src/usecases/hold-event.ts`
- Modify: `src/usecases/schedule-appointment.ts`
- Modify: `src/usecases/reschedule-appointment.ts`
- Modify: los `<input type="date">` de fecha del evento y de la cita: `min={today}` en captura rápida, ficha del cliente, cita nueva y reprogramar. La fecha de interés de la cita, si es el día del evento que se está anotando, lleva el mismo `min`.
- Test: `tests/unit/past-date.test.ts` y un `it` de base en el archivo que ya cubra `quick-capture` o `hold-event`, más uno de `schedule-appointment`.

**Interfaces:**
- Consumes: `instantToLocal` de `src/lib/time`.
- Produces:

```ts
export function isPastLocalDate(date: string, timeZone: string, now: Date): boolean

export function assertNotPastDate(date: string, timeZone: string, now: Date): void
```

`assertNotPastDate` lanza `ValidationError` con mensaje `Elige hoy o un día posterior` y campo `date`. Hoy no lanza. Una fecha inválida la rechaza `isValidLocalDate` antes, con el error que ya existe.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest'
import { ValidationError } from '@/lib/errors'
import { assertNotPastDate, isPastLocalDate } from '@/lib/past-date'

const now = new Date('2026-10-28T19:00:00Z') // 12:00 en Tijuana
const tz = 'America/Tijuana'

describe('fecha de registro', () => {
  it('hoy en la zona no es pasado', () => {
    expect(isPastLocalDate('2026-10-28', tz, now)).toBe(false)
    expect(() => assertNotPastDate('2026-10-28', tz, now)).not.toThrow()
  })

  it('ayer se rechaza', () => {
    expect(isPastLocalDate('2026-10-27', tz, now)).toBe(true)
    expect(() => assertNotPastDate('2026-10-27', tz, now)).toThrow(ValidationError)
  })
})
```

Y en la prueba de base de captura o apartado: crear con `interestDate` de ayer en la zona de la empresa espera `ValidationError` y no inserta el evento. Agendar una cita con `date` de ayer no inserta la cita.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test tests/unit/past-date.test.ts`

Expected: FAIL porque el módulo no existe.

Luego el `it` de base, que debe fallar porque el alta aún acepta ayer.

- [ ] **Step 3: Write minimal implementation**

```ts
import { ValidationError } from './errors'
import { instantToLocal, isValidLocalDate } from './time'

export function isPastLocalDate(date: string, timeZone: string, now: Date): boolean {
  if (!isValidLocalDate(date)) return false
  return date < instantToLocal(now, timeZone).date
}

export function assertNotPastDate(date: string, timeZone: string, now: Date): void {
  if (!isPastLocalDate(date, timeZone, now)) return
  throw new ValidationError('Elige hoy o un día posterior', 'date')
}
```

Llamar `assertNotPastDate` cuando una persona guarda:

- la fecha de la captura rápida y la reserva desde el cliente
- el cambio de fecha de un evento
- `holdEvent`, con la fecha que ya tiene el evento y la zona congelada del evento
- `scheduleAppointment` y `rescheduleAppointment`, con la fecha local de `startsAt` y la zona de la cita

`now` es `new Date()` en el caso de uso. Los tests de base pueden fijar el reloj o elegir un día que ya es anterior a la fecha real de la máquina (`2020-01-01`). No rechazar abonos, gastos ni devoluciones. No rechazar editar asistentes, notas o marcar realizado de un evento que ya está en el pasado. No añadir un parámetro `import`.

En los `input type="date"` de esas pantallas, `min` es el `today` que la página ya calcula con `instantToLocal`.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test tests/unit/past-date.test.ts` y el archivo `tests/db` que hayas extendido.

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/past-date.ts src/usecases/quick-capture.ts src/modules/events/service.ts src/usecases/hold-event.ts src/usecases/schedule-appointment.ts src/usecases/reschedule-appointment.ts tests/unit/past-date.test.ts
git commit -m "$(cat <<'EOF'
fix(agenda): un registro manual no cae en un día pasado

EOF
)"
```

Añadir los `input` y el test de base que hayas tocado.

---

### Task 9: El logo aparece en la cabecera

Hallazgo 1.

**Files:**
- Create: `src/modules/appearance/logo-src.ts` (mover la lectura cautelosa que hoy está en `apariencia/page.tsx`)
- Modify: `src/app/(app)/(v0)/configuracion/apariencia/page.tsx`
- Modify: `src/app/(app)/layout.tsx`
- Modify: `src/components/shell/app-shell.tsx` (`ShellMark`)
- Test: `tests/unit/logo-src.test.ts` para el rechazo de ruta; el binario se prueba con un directorio temporal.

**Interfaces:**
- Consumes: `logoPath` de `appearanceQueries.getAppearance()` o de `settingsQueries.getCompany()` si ese query ya trae `logoPath`. Una sola lectura en el layout.
- Produces:

```ts
export async function logoDataUrl(logoPath: string | null): Promise<string | null>
```

Misma cautela que Apariencia: la ruta resuelta tiene que quedar dentro de `FILES_DIR`. Extensiones `png`, `jpg`, `jpeg`, `webp`. Si el archivo no está, `null`.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest'
import { logoDataUrl } from '@/modules/appearance/logo-src'

describe('logo de la cabecera', () => {
  it('una ruta que sale de FILES_DIR no se lee', async () => {
    expect(await logoDataUrl('../etc/passwd')).toBeNull()
    expect(await logoDataUrl(null)).toBeNull()
  })
})
```

El test necesita `FILES_DIR` apuntando a un temporal. Seguir el patrón de `tests/unit/appearance-logo.test.ts`.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test tests/unit/logo-src.test.ts`

Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

Mover `logoDataUrl` de la página de Apariencia al módulo nuevo y usarlo en los dos sitios. `ShellMark` recibe `logoSrc: string | null`. Si hay src, pinta:

```tsx
<img src={logoSrc} alt="" className="size-9 rounded-full object-cover" />
```

`alt=""` porque el nombre de la empresa ya está al lado. Si `logoSrc` es null, se quedan las iniciales o el icono de salones, como hoy. El layout pasa el resultado de `logoDataUrl(company.logoPath)`.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test tests/unit/logo-src.test.ts tests/unit/shell-identity.test.ts`

Expected: PASS. `shell-identity` no debe romperse: la identidad del texto no cambia.

- [ ] **Step 5: Commit**

```bash
git add src/modules/appearance/logo-src.ts src/app/(app)/(v0)/configuracion/apariencia/page.tsx src/app/(app)/layout.tsx src/components/shell/app-shell.tsx tests/unit/logo-src.test.ts
git commit -m "$(cat <<'EOF'
fix(apariencia): el logo guardado se ve en la cabecera

EOF
)"
```

---

### Task 10: El comprobante se ve dentro de la app

Hallazgo 11.

**Files:**
- Create: `src/app/(app)/cobros/proof-viewer.tsx`
- Modify: `src/app/(app)/cobros/proof-image.tsx`
- Modify: `src/app/(app)/eventos/[id]/payments-tab.tsx` (el enlace «Ver comprobante»)
- Test: `tests/unit/proof-viewer.test.ts`

**Interfaces:**
- Consumes: la URL que ya sirve el archivo, `/api/payment-proofs/[id]`. No cambia la ruta.
- Produces: `ProofViewer({ href, label, kind }: { href: string; label: string; kind: 'image' | 'pdf' })`.

- [ ] **Step 1: Write the failing test**

Renderizar `ProofViewer`. El control visible es un `button` con el `label`, no un `<a target="_blank">`. Al pulsarlo aparece un diálogo con `role="dialog"` y un botón «Cerrar». La imagen usa `src={href}` dentro del diálogo. El PDF usa un `iframe` con ese `src`.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test tests/unit/proof-viewer.test.ts`

Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

Cliente. Estado abierto/cerrado. El diálogo es un `div` fijo `inset-0 z-50` con fondo `bg-foreground/40`, panel `bg-background`, botón «Cerrar» de al menos 44 px, y Escape lo cierra. `kind === 'image'` pinta `<img alt={label} className="max-h-[70dvh] w-full object-contain">`. `kind === 'pdf'` pinta `<iframe title={label} className="h-[70dvh] w-full">`.

`proof-image.tsx` y «Ver comprobante» dejan de ser `<a target="_blank">` y usan `ProofViewer`. La miniatura de la revisión también abre el visor.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test tests/unit/proof-viewer.test.ts`

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/app/(app)/cobros/proof-viewer.tsx src/app/(app)/cobros/proof-image.tsx src/app/(app)/eventos/[id]/payments-tab.tsx tests/unit/proof-viewer.test.ts
git commit -m "$(cat <<'EOF'
fix(cobros): el comprobante se abre y se cierra dentro de la app

EOF
)"
```

---

### Task 11: La barra inferior no arrastra la app

Hallazgo 13.

**Files:**
- Modify: `src/components/shell/app-shell.tsx`
- Create: `src/components/shell/lock-document-scroll.tsx`
- Modify: `src/app/(app)/layout.tsx`
- Test: `tests/unit/app-shell.test.ts` o el test de nav que ya renderice el shell

**Interfaces:**
- Consumes: el `nav` inferior (`md:hidden`) y el `main`.
- Produces: el shell de la app monta `LockDocumentScroll`, que al montar guarda y pone `document.documentElement.style.overflow = 'hidden'` y `overscrollBehavior = 'none'`, y al desmontar restaura los valores previos. Login no monta ese componente.

- [ ] **Step 1: Write the failing test**

Render del shell: el `nav` inferior tiene clase `touch-none`. El contenedor raíz del shell tiene `fixed inset-0`.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test` del archivo de shell o nav.

Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

El raíz de `AppShell` pasa de estar en el flujo (`h-dvh`) a `fixed inset-0 flex h-dvh flex-col overflow-hidden`. El `nav` suma `touch-none`. `main` sigue siendo quien hace scroll (`overflow-y-auto overscroll-contain`).

`LockDocumentScroll` es cliente, sin UI, solo el efecto sobre `documentElement`. Se monta una vez en `(app)/layout.tsx`. No ponerlo en el layout raíz: login y restablecer deben seguir pudiendo desplazar su propia página.

- [ ] **Step 4: Run test to verify it passes**

Run: el mismo test.

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/shell/app-shell.tsx src/components/shell/lock-document-scroll.tsx src/app/(app)/layout.tsx
git commit -m "$(cat <<'EOF'
fix(shell): arrastrar la barra inferior no mueve la página

EOF
)"
```

La prueba en un teléfono (hoja abierta y teclado) queda anotada como no hecha si esta sesión no tiene el aparato. No declarar la pantalla verificada.

---

### Task 12: Un aviso flotante para los guardados

Hallazgos 15, 18 y 23.

**Files:**
- Create: `src/components/toast.tsx`
- Modify: `src/app/(app)/layout.tsx`
- Modify: los formularios que hoy pintan éxito con `FormMessage` o `FormAlert`: Empresa, Políticas, Apariencia, Perfil, plantillas, Catálogo (`catalog-forms.tsx`), salones, equipo, clientes, y la reserva que sustituye la hoja por «Guardado como borrador».
- Modify: `src/app/(app)/eventos/[id]/event-data-tab.tsx` y el alta de abono en `payments-tab.tsx`, que hoy no dicen nada si salió bien.
- Test: `tests/unit/toast.test.ts`

**Interfaces:**
- Consumes: nada de tareas anteriores.
- Produces:

```ts
export function ToastProvider({ children }: { children: React.ReactNode }): JSX.Element
export function useToast(): (message: string) => void
```

El aviso se pinta al centro, `role="status"`, `bg-surface text-foreground`, y se quita a los 4 segundos o al llamar otra vez. No sustituye `FormError`.

- [ ] **Step 1: Write the failing test**

Montar `ToastProvider`. `useToast()('Cliente creado.')` muestra ese texto. Un segundo aviso sustituye al primero. No vive dentro de un `titleAction`.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test tests/unit/toast.test.ts`

Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

Proveedor cliente en el layout de la app. El texto queda en un contenedor `fixed inset-x-0 top-1/3 z-50 flex justify-center pointer-events-none` y la pastilla `pointer-events-auto max-w-sm rounded-tile px-4 py-3 shadow`.

Cada guardado que hoy escribe una frase de éxito llama `useToast` con esa misma frase y deja de pintarla al lado del botón o en la fila del título. Catálogo ya no pone «Paquete creado» ni «Servicio creado» en `titleAction`. Guardar datos del evento dice «Datos guardados». Registrar un abono dice «Abono registrado». Los errores siguen en el formulario.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test tests/unit/toast.test.ts`

Expected: PASS. Correr también el test de catálogo si afirma el texto en el título, y actualizarlo para que el texto ya no esté en esa fila.

- [ ] **Step 5: Commit**

```bash
git add src/components/toast.tsx src/app/(app)/layout.tsx tests/unit/toast.test.ts
git commit -m "$(cat <<'EOF'
fix(ui): un aviso al centro cuando un guardado sale bien

EOF
)"
```

Añadir cada formulario que haya pasado su frase de éxito al aviso.

---

### Task 13: El importe no acepta letras ni un tercer decimal

Hallazgo 19.

**Files:**
- Create: `src/lib/money-input.ts`
- Create: `src/components/money-field.tsx`
- Modify: los `<input inputMode="decimal">` de abono, gasto, precio, catálogo, devolución y comisión. El descuento entra en la Task 17; aquí el campo de descuento puede seguir como está una tarea.
- Test: `tests/unit/money-input.test.ts`

**Interfaces:**
- Consumes: nada.
- Produces:

```ts
export function sanitizeMoneyInput(raw: string): string
```

Deja dígitos y, como mucho, un punto y dos decimales. Quita letras, un segundo punto y el signo menos. `MoneyField` es un input controlado o con `onChange` que escribe ese texto. `parseMoney` no se relaja.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest'
import { sanitizeMoneyInput } from '@/lib/money-input'

describe('importe al escribir', () => {
  it('quita letras y el tercer decimal', () => {
    expect(sanitizeMoneyInput('12a3.456')).toBe('123.45')
    expect(sanitizeMoneyInput('10.2.3')).toBe('10.23')
  })

  it('conserva un decimal incompleto', () => {
    expect(sanitizeMoneyInput('10.')).toBe('10.')
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test tests/unit/money-input.test.ts`

Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

```ts
export function sanitizeMoneyInput(raw: string): string {
  const cleaned = raw.replace(/[^\d.]/g, '')
  const [whole, ...rest] = cleaned.split('.')
  if (rest.length === 0) return whole
  return `${whole}.${rest.join('').slice(0, 2)}`
}
```

`MoneyField` usa `inputMode="decimal"`, `inputMode` no basta, así que el `onChange` guarda `sanitizeMoneyInput`. Sustituir los inputs de importe de abono, gasto, precio (línea que no es descuento), catálogo, devolución y comisión. El servidor sigue con `parseMoney`.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test tests/unit/money-input.test.ts tests/unit/money.test.ts`

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/money-input.ts src/components/money-field.tsx tests/unit/money-input.test.ts
git commit -m "$(cat <<'EOF'
fix(dinero): el importe solo acepta dígitos y dos decimales

EOF
)"
```

Añadir los formularios tocados.

---

### Task 14: Avisar si los asistentes pasan la capacidad

Hallazgo 20. El guardado sigue.

**Files:**
- Modify: la consulta del evento para incluir `venue.capacity`
- Modify: `src/app/(app)/eventos/[id]/event-data-tab.tsx`
- Test: `tests/unit/capacity-warning.test.ts`

**Interfaces:**
- Consumes: `capacity` del salón (entero, 0 a 100 000) y los asistentes escritos.
- Produces:

```ts
export function capacityWarning(guests: number, capacity: number): string | null
```

Si `capacity <= 0` o `guests <= capacity`, `null`. Si no, `Este salón cabe ${capacity} personas. Puedes guardar de todas formas.`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest'
import { capacityWarning } from '@/modules/events/capacity-warning'

describe('capacidad', () => {
  it('no avisa dentro del cupo ni si el salón no tiene cupo', () => {
    expect(capacityWarning(80, 100)).toBeNull()
    expect(capacityWarning(10, 0)).toBeNull()
  })

  it('avisa y no es un rechazo', () => {
    expect(capacityWarning(120, 100)).toBe(
      'Este salón cabe 100 personas. Puedes guardar de todas formas.',
    )
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test tests/unit/capacity-warning.test.ts`

Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

Función pura como arriba. En Datos, al cambiar asistentes, mostrar el texto en un párrafo `text-sm` si no es null. El esquema del servidor no lee la capacidad y no lanza. La captura rápida no gana un campo de asistentes.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test tests/unit/capacity-warning.test.ts`

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/modules/events/capacity-warning.ts src/app/(app)/eventos/[id]/event-data-tab.tsx tests/unit/capacity-warning.test.ts
git commit -m "$(cat <<'EOF'
fix(eventos): avisa si los asistentes pasan la capacidad del salón

EOF
)"
```

Añadir la página del evento si ahí se pasa `capacity`.

---

### Task 15: Elegir el mes

Hallazgo 21. Calendario, Cobros y Reportes. Citas no.

**Files:**
- Create: `src/components/month-switch.tsx`
- Modify: `src/app/(app)/calendario/page.tsx`, `src/app/(app)/cobros/movements.tsx`, `src/app/(app)/reportes/page.tsx`
- Test: `tests/unit/month-switch.test.ts`

**Interfaces:**
- Consumes: `?mes=` como `YYYY-MM-01`, que esas pantallas ya leen.
- Produces:

```ts
export function monthHref(base: string, params: URLSearchParams, monthStart: string): string

export function monthChoices(today: string, selected: string): { value: string; label: string }[]
```

`monthStart` es `YYYY-MM-01`. `monthChoices` devuelve desde 24 meses antes de `today` hasta 24 después, e incluye `selected` si cae fuera. La etiqueta es el nombre del mes en `es-MX`, por ejemplo `octubre 2026`.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest'
import { monthChoices, monthHref } from '@/components/month-switch'

describe('selector de mes', () => {
  it('escribe mes=YYYY-MM-01 y conserva el resto', () => {
    const params = new URLSearchParams('salon=v1')
    expect(monthHref('/calendario', params, '2026-12-01')).toBe(
      '/calendario?salon=v1&mes=2026-12-01',
    )
  })

  it('incluye el mes elegido y lo nombra en español', () => {
    const choices = monthChoices('2026-10-28', '2026-10-01')
    expect(choices.some((c) => c.value === '2026-10-01' && c.label === 'octubre 2026')).toBe(
      true,
    )
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test tests/unit/month-switch.test.ts`

Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

El componente conserva las flechas. El `<h2>` se sustituye por un `<select>` cuyo `onChange` navega al `monthHref`. Cada option usa `value` `YYYY-MM-01`. Citas no importa este componente.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test tests/unit/month-switch.test.ts`

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/month-switch.tsx src/app/(app)/calendario/page.tsx src/app/(app)/cobros/movements.tsx src/app/(app)/reportes/page.tsx tests/unit/month-switch.test.ts
git commit -m "$(cat <<'EOF'
fix(fechas): el mes se elige, no solo se avanza de uno en uno

EOF
)"
```

---

### Task 16: Teléfono de México a 10 dígitos

Hallazgo 17, sin `+1`.

**Files:**
- Create: `src/lib/phone-mx.ts`
- Modify: `src/modules/customers/schemas.ts`, `src/modules/events/schemas.ts`, `src/modules/auth-access/schemas.ts`, `src/modules/appointments/schemas.ts`
- Modify: los inputs de teléfono de cliente, cita, reserva, equipo y perfil para que al salir del campo muestren `(664) 123-4567` si ya son 10 dígitos
- Test: `tests/unit/phone-mx.test.ts`

**Interfaces:**
- Consumes: el mensaje actual `Teléfono a 10 dígitos`.
- Produces:

```ts
export function normalizeMxPhone(raw: string): string
export function formatMxPhone(digits: string): string
```

`normalizeMxPhone` devuelve 10 dígitos o lanza `ValidationError('Teléfono a 10 dígitos', 'phone')`.

Acepta:

- 10 dígitos, con o sin espacios, guiones o paréntesis
- 12 dígitos que empiezan por `52` (`+52 664 123 4567`)
- 12 dígitos que empiezan por `01`
- 13 dígitos que empiezan por `521` (el móvil mexicano que WhatsApp ya entiende)

Rechaza `+1`, 11 dígitos y cualquier otro largo. `formatMxPhone` de 10 dígitos devuelve `(664) 123-4567`.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest'
import { ValidationError } from '@/lib/errors'
import { formatMxPhone, normalizeMxPhone } from '@/lib/phone-mx'

describe('teléfono de México', () => {
  it('guarda 10 dígitos desde la máscara, la lada 52 y el 01', () => {
    expect(normalizeMxPhone('(664) 123-4567')).toBe('6641234567')
    expect(normalizeMxPhone('+52 664 123 4567')).toBe('6641234567')
    expect(normalizeMxPhone('01 664 123 4567')).toBe('6641234567')
    expect(normalizeMxPhone('5216641234567')).toBe('6641234567')
  })

  it('rechaza un número de Estados Unidos', () => {
    expect(() => normalizeMxPhone('+1 664 123 4567')).toThrow(ValidationError)
  })

  it('muestra la máscara', () => {
    expect(formatMxPhone('6641234567')).toBe('(664) 123-4567')
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test tests/unit/phone-mx.test.ts`

Expected: FAIL

- [ ] **Step 3: Write minimal implementation**

Quitar lo que no sea dígito. Aplicar las cuatro formas de arriba. En cada esquema, el campo deja de ser solo `/^\d{10}$/` sobre el texto crudo: primero `normalizeMxPhone` dentro de `z.string().trim().transform` o de un `superRefine`, y el valor que sigue en el caso de uso son los 10 dígitos. El mensaje de error no cambia.

En el cliente, `onBlur` formatea si `normalizeMxPhone` no lanza. Mientras se escribe no se borra el `+`.

WhatsApp sigue anteponiendo `52` a los 10 dígitos guardados. No cambiar `src/modules/notifications/domain/phone.ts` salvo que un test de ese archivo falle porque ahora el alta ya no guarda 12 dígitos.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test tests/unit/phone-mx.test.ts`

Expected: PASS. Correr también el test de clientes o citas que cree con un teléfono de 10 dígitos, para ver que el esquema transformado no rompe el caso feliz.

- [ ] **Step 5: Commit**

```bash
git add src/lib/phone-mx.ts src/modules/customers/schemas.ts src/modules/events/schemas.ts src/modules/auth-access/schemas.ts src/modules/appointments/schemas.ts tests/unit/phone-mx.test.ts
git commit -m "$(cat <<'EOF'
fix(telefono): un número de México se guarda en 10 dígitos

EOF
)"
```

Añadir los inputs tocados.

---

### Task 17: El descuento se escribe en positivo

Hallazgo 3, solo el signo.

**Files:**
- Modify: `src/usecases/quote-event-line.ts` (`resolveLine` del kind `DISCOUNT`)
- Modify: `src/app/(app)/eventos/[id]/event-price-tab.tsx`
- Modify: `src/modules/events/schemas.ts` si el descuento exige el signo en el esquema
- Test: el `it` de `tests/db` que ya cotiza un descuento, y `tests/unit` si el esquema se prueba ahí

**Interfaces:**
- Consumes: `MoneyField` y `sanitizeMoneyInput` de la Task 13. `parseMoney` sin `allowNegative` para este campo.
- Produces: el importe guardado de un `DISCOUNT` es negativo. La entrada del formulario es positiva.

- [ ] **Step 1: Write the failing test**

En el test de base que agrega un descuento, enviar `amount: '500.00'` (positivo) y esperar la línea guardada en `-50000` centavos. Un `amount: '-500.00'` espera `ValidationError` con `El descuento se escribe en positivo`. Cero o vacío se rechaza con el error de importe que ya usa `parseMoney`.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test:db` del archivo de cotización, con la ruta del archivo y sin `--` delante, para no correr toda la suite de base.

Expected: FAIL porque hoy el positivo se rechaza con «El descuento debe ser negativo».

- [ ] **Step 3: Write minimal implementation**

En `resolveLine`, para `DISCOUNT`:

```ts
const amount = parseMoney(input.amount)
if (amount <= 0n) throw new ValidationError('El descuento se escribe en positivo', 'amount')
resolved.amount = -amount
```

Quitar `allowNegative: true` de esa rama. El tope del vendedor sigue comparando el valor absoluto.

En el formulario, el campo deja de decir «Importe (negativo)» y el placeholder deja de ser `-500.00`. Etiqueta: `Importe`. Placeholder: `500.00`. Usar `MoneyField`. No añadir un selector de porcentaje.

- [ ] **Step 4: Run test to verify it passes**

Run: el mismo `pnpm test:db` del step 2.

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/usecases/quote-event-line.ts src/app/(app)/eventos/[id]/event-price-tab.tsx
git commit -m "$(cat <<'EOF'
fix(eventos): el descuento se captura en positivo

EOF
)"
```

Añadir esquema y tests tocados.

---

### Task 18: Documentar las reglas que cambiaron

**Files:**
- Modify: `docs/funciones/` donde estén CLI-RN-01, EVT-RN-03, EVT-RN-10, la capacidad del salón, el logo de la cabecera y la fecha de una cita
- Modify: el manual del rol que diga que el descuento lleva signo menos, que el teléfono son solo 10 dígitos tecleados, o que se puede apartar en un día pasado
- Modify: el caso de QA que describa esas capturas

**Interfaces:**
- Consumes: el comportamiento ya commiteado en las tareas 8, 9, 14, 16 y 17.
- Produces: frases en presente. No copiar invariantes nuevas que el spec de producto no tenga; si una frase contradice el spec, anotarla en el informe y no inventar un `R-xx`.

- [ ] **Step 1: Write the failing test**

`pnpm docs:check` es el verificador. Antes de editar, anotar las líneas que aún dicen el comportamiento viejo:

```bash
rg -n "importe negativo|10 dígitos|signo menos" docs/funciones docs/manual docs/qa
```

- [ ] **Step 2: Run test to verify it fails**

No hay un test rojo de documentación. El step 1 es la lista de líneas viejas. Si `pnpm docs:check` ya está rojo por otra causa, no aprovechar esta tarea para arreglarla.

- [ ] **Step 3: Write minimal implementation**

Actualizar solo las frases de esta ola:

- El descuento se escribe en positivo y se guarda como importe negativo. No hay porcentaje.
- Una reserva manual y una cita manual usan hoy o un día posterior, en su zona. Un abono, un gasto y una devolución sí pueden ir a un día anterior.
- Un teléfono de México se puede escribir con lada `52`, con `01` o con máscara, y queda en 10 dígitos.
- Si los asistentes pasan la capacidad, se avisa y se puede guardar.
- El logo guardado se ve en la cabecera y en los PDF.

No decir que existe un importador. No mover las acciones de reserva en el manual.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm docs:check`

Expected: `docs:check OK`

- [ ] **Step 5: Commit**

```bash
git add docs/funciones docs/manual docs/qa
git commit -m "$(cat <<'EOF'
docs(qa): la ola deja el descuento, el teléfono y el día pasado en presente

EOF
)"
```

---

## Self-review

- Cobertura del corte: 7 (T1), 10 (T2), 5 (T3), 12 (T4), 2 (T5), 14 (T6), 22 visual (T7), 22 servidor (T8), 1 (T9), 11 (T10), 13 (T11), 15+18+23 (T12), 19 (T13), 20 (T14), 21 (T15), 17 México (T16), 3 signo (T17), docs (T18).
- Fuera, sin tarea: 4, 6, 8, 9, 16, 24, 25, porcentaje, `+1`, importador, editar gasto, fechas de dinero hacia atrás.
- `MoneyField` se produce en T13 y se consume en T17.
- `assertNotPastDate` se produce en T8. T7 compara cadenas en la página y no depende de ese módulo.
- Los tres tests previos en rojo no tienen tarea.
