# Pulido móvil de V8 — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cerrar el «pulido móvil» de V8 con lo que el usuario eligió el 2026-11-03:
- la pestaña Pagos tiene un vacío ilustrado y un botón «Registrar abono»; el botón abre el formulario en el mismo lugar en escritorio y como hoja desde abajo en el teléfono;
- las acciones de reserva salen de Datos (hallazgo 4 de QA): apartar, confirmar y extender pasan a Pagos; Reprogramar y Marcar realizado pasan a Acciones;
- un salón nuevo trae capacidad 100 ya escrita;
- el error de un campo del asistente se quita en cuanto se corrige ese campo.

**Architecture:** Sin migración ni regla de negocio nueva. El servidor sigue decidiendo si se puede abonar (`paymentAvailability`, `assertCanRegisterPayment`) y apartar (`holdEvent`). La pantalla solo cambia dónde están los formularios. Una función pura decide qué abre el botón. Un componente de interfaz pinta el formulario en línea en escritorio y en `Sheet` en el teléfono, con el patrón de `clientes/new-customer-panel.tsx`.

**Tech Stack:** El de V0–V8. Next.js App Router, React 19, Vitest, Playwright (`devices['iPhone 13']`), Tailwind con tokens semánticos, `lucide-react`. Comandos en `AGENTS.md`. En esta máquina `pnpm` puede no estar en el PATH: usar `node_modules/.bin` y un `pnpm` provisional, como en el cierre de V8.

**Origen:**
- Hallazgos de QA: `docs/superpowers/plans/2026-10-28-qa-hallazgos-causas.md`, hallazgo 4.
- Menores (b) y (c) de la fila «V8 Task 16» en `docs/status.md`.
- La decisión del usuario del 2026-11-03. Spec §7.2 (Detalle): «acciones por permiso y estado (§4.3)». El spec no fija la pestaña, así que no cambia.

## Decisiones (usuario, 2026-11-03)

1. **El hallazgo 9 ya está reparado.** Solo se anota; este plan no lo toca.
2. **La sección «Reserva» sale de Datos y se reparte.**
   - A Pagos van Apartar o Re-apartar, Confirmar sin anticipo y Extender apartado. El vendedor sigue viendo Apartar, porque ve Pagos.
   - A Acciones van Reprogramar y Marcar realizado. Ya eran solo de P/A, igual que la pestaña.
   - Datos queda solo con los datos del evento.
3. **Vacío de Pagos con imagen y botón**, igual que los vacíos de Citas y Mensajes (`IllustratedEmpty`).
4. **El primer abono suele ser el apartado.** En un evento sin apartar, «Registrar abono» abre el formulario de apartar con «Registrar abono ahora» ya marcado. En un evento apartado o confirmado, abre el registro de abono normal.
5. **En escritorio, «ahí mismo»; en el teléfono, hoja desde abajo**, como las demás altas.
6. **Capacidad 100 por defecto** en un salón nuevo, en el asistente y en Configuración → Salones.
7. **El error viejo de un campo se arregla:** se quita al editar ese campo.
8. **Los pendientes de V5 solo se documentan.** Ya están en `docs/status.md`, «Pendientes de V5».
9. **Revisión en iPhone real:** la hace el usuario después de las últimas implementaciones. No es parte de este plan.
10. **Con abonos ya registrados, el formulario también queda detrás del mismo botón**, encima de la lista. Hoy está siempre abierto debajo de la lista. Así Pagos se ve igual con y sin abonos. La propuso el coordinador y el usuario la aprobó.

**No entra:**
- la barra del asistente que cuenta por posición (Menor «a» de V8), a menos que el usuario la agregue;
- el error en inglés de Catálogo en Configuración (Menor «f»);
- los pendientes de V5;
- los hallazgos mayores (6, 8, 16, 24, 25).

## Global Constraints

- Base de trabajo: `main` actualizado. Rama `cursor/pulido-movil`. No mezclar con `cursor/seed-dev-wipe-v8`.
- Sin migración y sin tocar `prisma/`. No cambiar `paymentAvailability`, `assertCanRegisterPayment`, `holdEvent` ni sus permisos.
- Español, táctil ≥ 44 px, tokens semánticos (sin hex), etiquetas además de color. Nunca mostrar éxito antes de que el servidor confirme (el aviso flotante sale en `onSuccess`).
- Dinero en `bigint` centavos y fechas con `src/lib/time`, como ya hace el formulario.
- Un commit por tarea, `feat|fix|test|docs(scope): …`, sin secretos.
- No editar `docs/status.md`, `docs/decisions.md`, el spec ni el plan maestro (coordinador).
- Tras mover la reserva, ninguna prueba de extremo a extremo puede abrir Datos para apartar.

## File Map

| Archivo | Acción | Tarea |
|---|---|---|
| `src/app/(app)/eventos/[id]/payment-entry-kind.ts` | Nuevo: qué abre «Registrar abono» | 1 |
| `tests/unit/payment-entry-kind.test.ts` | Nuevo | 1 |
| `src/components/ui/inline-or-sheet.tsx` | Nuevo: en línea en `lg`, `Sheet` debajo de 1024 px | 2 |
| `src/app/(app)/eventos/[id]/payment-entry.tsx` | Nuevo: botón y panel | 2 |
| `src/app/(app)/eventos/[id]/scheduling-actions.tsx` | Exporta `HoldForm`; `holdInEntry`; `onDone` | 2, 3 |
| `src/app/(app)/eventos/[id]/payments-tab.tsx` | Vacío ilustrado, botón, ranura de reserva | 2, 3 |
| `src/app/(app)/eventos/[id]/event-detail-view.tsx` | Quita la reserva de Datos; la reparte entre Pagos y Acciones | 3 |
| `src/app/(app)/eventos/[id]/event-actions.tsx` | Reprogramar y Marcar realizado | 3 |
| `tests/e2e/helpers.ts` | `openPaymentEntry(page)` | 3 |
| `tests/e2e/pagos-entrada.spec.ts` | Nuevo: vacío, apartar con abono, escritorio en línea | 3 |
| `tests/e2e/*.spec.ts` que apartan o abonan | Pasan de Datos a Pagos | 3 |
| `src/modules/venues/schemas.ts` | `NEW_VENUE_CAPACITY = 100` | 4 |
| `src/app/(onboarding)/empezar/salon/page.tsx` | Usa la constante | 4 |
| `src/app/(app)/(v0)/configuracion/salones/venue-form.tsx` | Usa la constante | 4 |
| `src/app/(onboarding)/empezar/field-errors.ts` | Nuevo: lógica pura del error visible | 5 |
| `src/app/(onboarding)/empezar/use-field-errors.ts` | Nuevo: hook | 5 |
| `src/app/(onboarding)/empezar/*/…-step-form.tsx` (4) | Usan el hook | 5 |
| `tests/unit/wizard-field-errors.test.ts` | Nuevo | 5 |
| `docs/funciones/`, `docs/manual/`, `docs/qa/` | Reserva en Pagos, capacidad 100 | 6 |

---

### Task 1: Qué abre «Registrar abono»

Decisiones 2 y 4.

**Files:**
- Create: `src/app/(app)/eventos/[id]/payment-entry-kind.ts`
- Test: `tests/unit/payment-entry-kind.test.ts`

**Interfaces:**
- Consumes: `EventStatus`; el `availability.allowed` que `page.tsx` ya calcula; `canHold` y `canManage` de `EventDetailView`; `occupancyMode` del salón.
- Produces: `paymentEntryKind(input): 'register' | 'hold' | 'none'`.

Reglas:
- `'register'` si `availability.allowed`. Esto cubre Apartado vigente, Confirmado, Realizado y Cancelado para P/A.
- `'hold'` si se cumplen las cuatro:
  - el estado es `DRAFT`, `QUOTED` o `EXPIRED`;
  - `canHold`;
  - el salón no es `SHIFTS`;
  - no es `EXPIRED`, o quien entra es P/A. Re-apartar con abono es de P/A (§4.3, como `paymentAllowed` en `HoldForm`).
- `'none'` en cualquier otro caso. La pestaña muestra `availability.message`, como hoy. En un Apartado vencido ese mensaje manda a «Extender apartado», que ahora está en la misma pestaña.

- [x] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest'
import { paymentEntryKind } from '@/app/(app)/eventos/[id]/payment-entry-kind'

const base = { canHold: true, canManage: true, occupancyMode: 'FULL_DAY' as const }

describe('paymentEntryKind', () => {
  it('evento apartado o confirmado: registro normal', () => {
    for (const status of ['HOLD', 'CONFIRMED', 'COMPLETED'] as const) {
      expect(paymentEntryKind({ ...base, status, paymentAllowed: true })).toBe('register')
    }
  })
  it('sin apartar: el primer abono aparta', () => {
    for (const status of ['DRAFT', 'QUOTED', 'EXPIRED'] as const) {
      expect(paymentEntryKind({ ...base, status, paymentAllowed: false })).toBe('hold')
    }
  })
  it('vendedor en vencido: no re-aparta con abono', () => {
    expect(
      paymentEntryKind({ ...base, canManage: false, status: 'EXPIRED', paymentAllowed: false }),
    ).toBe('none')
    expect(
      paymentEntryKind({ ...base, canManage: false, status: 'QUOTED', paymentAllowed: false }),
    ).toBe('hold')
  })
  it('sin permiso de apartar o salón por turnos: nada', () => {
    expect(paymentEntryKind({ ...base, canHold: false, status: 'QUOTED', paymentAllowed: false })).toBe('none')
    expect(
      paymentEntryKind({ ...base, occupancyMode: 'SHIFTS', status: 'QUOTED', paymentAllowed: false }),
    ).toBe('none')
  })
  it('apartado vencido o cancelado sin permiso: nada', () => {
    expect(paymentEntryKind({ ...base, status: 'HOLD', paymentAllowed: false })).toBe('none')
    expect(paymentEntryKind({ ...base, status: 'CANCELLED', paymentAllowed: false })).toBe('none')
  })
})
```

- [x] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run --project unit tests/unit/payment-entry-kind.test.ts`
Expected: FAIL, module not found.

- [x] **Step 3: Write minimal implementation**

```ts
import type { EventStatus } from '@/generated/prisma/enums'

export type PaymentEntryKind = 'register' | 'hold' | 'none'

/** Qué abre «Registrar abono» en Pagos. El servidor vuelve a validar al enviar. */
export function paymentEntryKind(p: {
  status: EventStatus
  paymentAllowed: boolean
  canHold: boolean
  canManage: boolean
  occupancyMode: 'FULL_DAY' | 'SHIFTS' | 'TIME_RANGE'
}): PaymentEntryKind {
  if (p.paymentAllowed) return 'register'
  const unheld = p.status === 'DRAFT' || p.status === 'QUOTED' || p.status === 'EXPIRED'
  // §4.3: re-apartar con abono es de P/A.
  if (unheld && p.canHold && p.occupancyMode !== 'SHIFTS' && (p.status !== 'EXPIRED' || p.canManage)) {
    return 'hold'
  }
  return 'none'
}
```

- [x] **Step 4: Run test to verify it passes** — mismo comando, PASS.
- [x] **Step 5: Commit** — `feat(pagos): regla de qué abre «Registrar abono»`

---

### Task 2: Vacío de Pagos y botón que abre el formulario

Decisiones 3, 4 y 5.

**Files:**
- Create: `src/components/ui/inline-or-sheet.tsx`
- Create: `src/app/(app)/eventos/[id]/payment-entry.tsx`
- Modify: `src/app/(app)/eventos/[id]/payments-tab.tsx`
- Modify: `src/app/(app)/eventos/[id]/scheduling-actions.tsx`

**Interfaces:**
- `InlineOrSheet({ open, onOpenChange, title, children })`:
  - debajo de 1024 px pinta `<Sheet open title onOpenChange>`;
  - en `lg` pinta una `<section aria-labelledby>` en el lugar del botón, con el título y una X de 44 px que llama `onOpenChange(false)`;
  - el ancho se detecta con `matchMedia('(max-width: 1023px)')`, como en `NewCustomerPanel`. Mientras `open` es falso no pinta nada, así que no hay diferencia de hidratación.
- `HoldForm` se exporta con dos props nuevas: `defaultWithPayment?: boolean` (estado inicial de la casilla) y `onDone?: () => void` (se llama en `onSuccess`).
- `RegisterPaymentForm` gana `onDone?: () => void`. Dentro del panel pierde `mt-6 border-t pt-4` y el `<h2>`, porque el panel ya tiene título.
- `PaymentEntry({ kind, register, hold })` pinta el botón «Registrar abono» (icono `Plus`, `min-h-11`) y el panel:
  - el botón se oculta mientras el panel está abierto, para que no haya dos «Registrar abono» a la vista;
  - con `kind === 'register'` el panel tiene `RegisterPaymentForm`;
  - con `kind === 'hold'` tiene `HoldForm` con `defaultWithPayment`.
  - El título del panel es «Registrar abono» o «Apartar y registrar abono».
  - Al terminar, cierra el panel y avisa: el registro ya llama `toast('Abono registrado')`; el apartado llama `toast('Fecha apartada')`.
- `PaymentsTab` recibe:
  - `entry: { kind: PaymentEntryKind; hold: HoldEntryProps | null }`, donde `HoldEntryProps` es lo que `HoldForm` ya pide: `event`, `canManage`, `canBackdate`, `today`, `requireProof`;
  - `reservation?: ReactNode`, que se usa en la Task 3.

Comportamiento de la pestaña:

| Situación | Se ve |
|---|---|
| Sin abonos y `kind !== 'none'` | `IllustratedEmpty`: icono `Wallet` (`relative size-12`, `strokeWidth={1.5}`), título «Todavía no hay abonos», texto «El primer abono aparta la fecha.» si `kind === 'hold'` o «Aquí verás cada abono con su recibo.» si no, y `action` = botón |
| Sin abonos y `kind === 'none'` | El mismo vacío sin botón. El texto es `availability.message` si existe |
| Con abonos | Fila con «Abonos» a la izquierda y el botón a la derecha (si `kind !== 'none'`), y debajo la lista de siempre |
| Panel abierto en `lg` | El panel en lugar del vacío o de la fila del botón |
| Panel abierto en el teléfono | Hoja desde abajo sobre la pestaña |

- [x] **Step 1:** Crear `inline-or-sheet.tsx`. Reusar `Sheet` sin cambiarlo.
- [x] **Step 2:** En `scheduling-actions.tsx`, exportar `HoldForm` y agregar `defaultWithPayment` y `onDone`. `useState(defaultWithPayment ?? false)`, y en `onSuccess` dejar la casilla en su estado inicial y llamar `onDone?.()`.
- [x] **Step 3:** En `payments-tab.tsx`, agregar `onDone` a `RegisterPaymentForm` y una variante sin borde ni `<h2>` para el panel (prop `inPanel`).
- [x] **Step 4:** Crear `payment-entry.tsx` con la tabla de arriba.
- [x] **Step 5:** En `PaymentsTab`, quitar el `RegisterPaymentForm` siempre abierto y pintar el vacío o la fila con `PaymentEntry`. El aviso de «el recibo tarda» y los gastos quedan igual.
- [x] **Step 6:** `pnpm typecheck && pnpm lint`. Exit 0.
- [x] **Step 7: Commit** — `feat(pagos): vacío ilustrado y «Registrar abono» en línea o en hoja`

Las pruebas de pantalla de esta tarea van en la Task 3, porque las dos cambian los mismos selectores.

---

### Task 3: La reserva sale de Datos: a Pagos y a Acciones

Decisión 2. Hallazgo 4.

**Files:**
- Modify: `src/app/(app)/eventos/[id]/event-detail-view.tsx`
- Modify: `src/app/(app)/eventos/[id]/scheduling-actions.tsx`
- Modify: `src/app/(app)/eventos/[id]/payments-tab.tsx`
- Modify: `src/app/(app)/eventos/[id]/event-actions.tsx`
- Modify: `tests/e2e/helpers.ts`
- Create: `tests/e2e/pagos-entrada.spec.ts`
- Modify: los specs que apartan o abonan desde Datos. Al planear eran: `v2-correcciones`, `v3a-pagos`, `v3b-devoluciones`, `v4a-recibos`, `v4b-documentos`, `v5-citas`, `v6a-comprobantes`, `quick-capture`, `onboarding/ca11-onboarding`. Buscar con `grep -rn "name: 'Datos'\|Apartar\|Registrar abono\|Extender apartado\|Confirmar sin anticipo\|Reprogramar\|Marcar realizado" tests/e2e`.

**Interfaces:**
- `SchedulingActions` se queda con Apartar, Confirmar sin anticipo y Extender apartado.
  - Gana `holdInEntry: boolean`. Si es verdadero, no pinta `HoldForm`: el apartado vive en el botón de la Task 2.
  - Pierde Reprogramar y Marcar realizado, y con ellos las props `venues` y `canComplete`.
  - Si no queda ninguna acción, la sección no se pinta. Ya no muestra «Sin acciones de reserva en este estado».
- `RescheduleForm` y `CompleteForm` se exportan desde `scheduling-actions.tsx`, como ya se hace con `CancelForm`.
- `EventActions` gana `venues`, `today` y `canComplete`. Pinta, en este orden:
  - Reprogramar (P/A, Apartado o Confirmado, con los salones que no son por turnos);
  - Marcar realizado, o el aviso «Podrás marcarlo como realizado…» (P/A, Confirmado);
  - luego lo de hoy: Ajustar comisión, Cambiar vendedor y Cancelar evento. Cancelar queda al final por ser destructivo.
  - Las condiciones son las mismas que hoy tiene `SchedulingActions` (`showReschedule`, `showComplete`).
- `hasEventActions` no cambia: Apartado y Confirmado ya están en `CANCELLABLE`, así que la pestaña Acciones ya aparece cuando hay que reprogramar o marcar realizado. Agregar a su prueba unitaria un caso que lo afirme (Confirmado + P/A → `true`).
- `EventDetailView` calcula `kind = paymentEntryKind(...)`.
  - Datos pinta solo `EventDataForm` o `EventDataSummary`.
  - Pagos recibe `entry` y `reservation={<SchedulingActions … holdInEntry={kind === 'hold'} />}`.
  - Acciones recibe `venues`, `today` y `canComplete`.
- `PaymentsTab` pinta `reservation` después de los abonos y antes de «Gastos del evento». Debajo del vacío, la sección va separada con `border-t`, como los gastos.
- `availability.allowed` llega hoy a `PaymentsTab`. Pasarlo también a la función como `paymentAllowed`.

Casos a cuidar:
- Un vendedor en Vencido: `kind` es `'none'`, así que la reserva sigue mostrando «Re-apartar» sin abono, como hoy.
- Salón por turnos: `kind` es `'none'` y la reserva muestra el aviso de `UNSUPPORTED_VENUE`, como hoy.
- Si un evento pasa de Cotizado a Apartado, la pestaña sigue en Pagos (`key={event.status}` ya rehace la reserva).

- [x] **Step 1: Write the failing e2e test** en `tests/e2e/pagos-entrada.spec.ts`. El proyecto corre en iPhone 13, así que el caso del teléfono es el de por defecto.

```ts
import { expect, test } from '@playwright/test'
import { createDraftAndOpen, eventStatus, openPaymentEntry } from './helpers'

test('Pagos vacío: el primer abono aparta desde la hoja', async ({ page }) => {
  await createDraftAndOpen(page /* mismos argumentos que los demás specs */)
  await page.getByRole('tab', { name: 'Pagos' }).click()
  await expect(page.getByText('Todavía no hay abonos')).toBeVisible()
  await expect(page.getByText('El primer abono aparta la fecha.')).toBeVisible()
  await openPaymentEntry(page)
  const sheet = page.getByRole('dialog', { name: 'Apartar y registrar abono' })
  await expect(sheet.getByLabel('Registrar abono ahora')).toBeChecked()
  // Llenar importe y método efectivo como en ca11, y enviar «Apartar y abonar».
  await expect(page.getByText('Fecha apartada')).toBeVisible()
  await expect(eventStatus(page)).toContainText(/Apartado|Confirmado/)
})

test('Datos ya no tiene la sección Reserva', async ({ page }) => {
  await createDraftAndOpen(page /* … */)
  await page.getByRole('tab', { name: 'Datos' }).click()
  await expect(page.getByRole('heading', { name: 'Reserva' })).toHaveCount(0)
})

test('Reprogramar está en Acciones', async ({ page }) => {
  await createDraftAndOpen(page /* … */)
  // Apartar desde Pagos, como en el primer caso.
  await page.getByRole('tab', { name: 'Acciones' }).click()
  await expect(page.getByRole('heading', { name: 'Reprogramar' })).toBeVisible()
  await page.getByRole('tab', { name: 'Pagos' }).click()
  await expect(page.getByRole('heading', { name: 'Reprogramar' })).toHaveCount(0)
})

test.describe('escritorio', () => {
  test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false })
  test('el formulario se abre en la misma pestaña, sin hoja', async ({ page }) => {
    await createDraftAndOpen(page /* … */)
    await page.getByRole('tab', { name: 'Pagos' }).click()
    await openPaymentEntry(page)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByRole('region', { name: 'Apartar y registrar abono' })).toBeVisible()
  })
})
```

Ajustar los argumentos de `createDraftAndOpen` y el llenado del importe a como ya los usan `ca11-onboarding.spec.ts` y `v3a-pagos.spec.ts`. No inventar helpers distintos.

- [x] **Step 2: Run to verify it fails** — `pnpm test:e2e tests/e2e/pagos-entrada.spec.ts`. FAIL: Datos todavía tiene Reserva y no existe `openPaymentEntry`.
- [x] **Step 3:** En `helpers.ts`, `openPaymentEntry(page)` hace clic en el botón «Registrar abono» de la pestaña Pagos (`getByRole('button', { name: 'Registrar abono', exact: true })`).
- [x] **Step 4:** Implementar los cambios de `event-detail-view.tsx`, `scheduling-actions.tsx` y `payments-tab.tsx`.
- [x] **Step 5:** Actualizar los specs de la lista.
  - `tab Datos` → `tab Pagos` cuando sigue Apartar, Confirmar sin anticipo o Extender.
  - `tab Datos` → `tab Acciones` cuando sigue Reprogramar o Marcar realizado.
  - Cada registro de abono abre primero `openPaymentEntry`. Un spec que apartaba sin abono desmarca la casilla en la hoja.
  - Las afirmaciones de negocio no se cambian.
- [x] **Step 6:** `pnpm test:e2e` completo en verde, `pnpm test`, `pnpm typecheck`, `pnpm lint`.
- [x] **Step 7: Commit** — `feat(eventos): la reserva sale de Datos, a Pagos y a Acciones`

---

### Task 4: Capacidad 100 en un salón nuevo

Decisión 6. Menor (b) de V8.

**Files:**
- Modify: `src/modules/venues/schemas.ts` — `export const NEW_VENUE_CAPACITY = 100`
- Modify: `src/app/(onboarding)/empezar/salon/page.tsx` — `capacity: venue?.capacity ?? NEW_VENUE_CAPACITY`
- Modify: `src/app/(app)/(v0)/configuracion/salones/venue-form.tsx` — el valor vacío del alta (`capacity: 0`) pasa a `NEW_VENUE_CAPACITY`
- Modify: `tests/e2e/onboarding/ca11-onboarding.spec.ts`

Editar un salón que ya existe conserva su capacidad. Solo cambia el alta.

- [x] **Step 1: Write the failing test** — en `ca11-onboarding.spec.ts`, antes de `getByLabel('Capacidad (personas)').fill('150')`:

```ts
await expect(page.getByLabel('Capacidad (personas)')).toHaveValue('100')
```

- [x] **Step 2:** Correr el spec. FAIL con `'0'`.
- [x] **Step 3:** Implementar los tres cambios.
- [x] **Step 4:** El spec pasa; `pnpm typecheck`.
- [x] **Step 5: Commit** — `feat(salones): un salón nuevo trae capacidad 100`

---

### Task 5: El error de un campo se quita al corregirlo

Decisión 7. Menor (c) de V8. Afecta a los cuatro pasos con error por campo:
- `empresa/company-step-form.tsx`
- `salon/venue-step-form.tsx`
- `politicas/policies-step-form.tsx`
- `equipo/team-step-form.tsx`

El resto de la app solo muestra el error del formulario (`FormError`), no el de un campo, y no cambia.

**Files:**
- Create: `src/app/(onboarding)/empezar/field-errors.ts`
- Create: `src/app/(onboarding)/empezar/use-field-errors.ts`
- Modify: los cuatro `*-step-form.tsx`
- Test: `tests/unit/wizard-field-errors.test.ts`

**Interfaces:**
- `visibleFieldError(error: { field?: string; message: string } | null, edited: ReadonlySet<string>, field: string): string | null`. Devuelve el mensaje solo si `error.field === field` y ese campo no está en `edited`.
- `editedKey(target: EventTarget): string | null`. Es el `data-field` del ancestro más cercano o, si no hay, el `name` del control. Así los turnos (`shifts`) cuentan como un solo campo: su `fieldset` lleva `data-field="shifts"`.
- `useFieldErrors(error)` devuelve `{ fieldError(field), onInput }`. Guarda el conjunto de campos editados junto con el `error` al que pertenecen. Si llega un `error` nuevo (otro envío), el conjunto empieza vacío.
- Cada formulario pone `onInput={onInput}` y `onChange={onInput}` en el `<form>` (los `select` y las casillas disparan `change`) y usa `fieldError` en lugar de su función local.

- [x] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest'
import { visibleFieldError } from '@/app/(onboarding)/empezar/field-errors'

const err = { field: 'name', message: 'Escribe el nombre' }

describe('visibleFieldError', () => {
  it('muestra el error del campo que falló', () => {
    expect(visibleFieldError(err, new Set(), 'name')).toBe('Escribe el nombre')
    expect(visibleFieldError(err, new Set(), 'capacity')).toBeNull()
  })
  it('lo quita en cuanto se edita ese campo', () => {
    expect(visibleFieldError(err, new Set(['name']), 'name')).toBeNull()
  })
  it('editar otro campo no lo quita', () => {
    expect(visibleFieldError(err, new Set(['capacity']), 'name')).toBe('Escribe el nombre')
  })
  it('sin error o error general: nada por campo', () => {
    expect(visibleFieldError(null, new Set(), 'name')).toBeNull()
    expect(visibleFieldError({ message: 'Falló' }, new Set(), 'name')).toBeNull()
  })
})
```

- [x] **Step 2:** FAIL, el módulo no existe.
- [x] **Step 3:** Implementar `field-errors.ts` y `use-field-errors.ts`, y conectar los cuatro formularios. El `FormError` general (sin `field`) se queda como está.
- [x] **Step 4:** Unitarias en verde. Agregar a `ca11-onboarding.spec.ts`, o a un spec nuevo del asistente que use `resetToFreshInstall`, un caso: enviar Empresa con el nombre vacío, ver el error, escribir una letra y comprobar que el error ya no está.
- [x] **Step 5:** `pnpm typecheck && pnpm lint`.
- [x] **Step 6: Commit** — `fix(asistente): el error de un campo se quita al corregirlo`

---

### Task 6: Documentar el cambio

**Files:**
- `docs/funciones/calendario-y-disponibilidad.md`: la línea «Acciones de la reserva» dice ahora pestaña **Pagos** (Apartar, Re-apartar, Extender apartado, Confirmar sin anticipo) y pestaña **Acciones** (Reprogramar, Marcar realizado, Cancelar evento).
- `docs/funciones/pagos-y-saldo.md`: el vacío, el botón y que el primer abono aparta.
- `docs/manual/administrador.md` y `docs/manual/vendedor.md`: dónde están Apartar y Extender (Pagos) y Reprogramar y Marcar realizado (Acciones). El manual del vendedor solo nombra Pagos.
- `docs/qa/permisos.md` y `docs/qa/casos/*.md`: los pasos que dicen «pestaña Datos» para una acción de reserva. Buscar con `grep -rn "Datos" docs/qa docs/manual docs/funciones`.
- `docs/funciones/configuracion.md`: el alta de salón trae capacidad 100.

- [x] **Step 1:** Editar. No copiar fórmulas del spec. Citar la regla donde ya se cite.
- [x] **Step 2:** `pnpm docs:check` OK.
- [x] **Step 3: Commit** — `docs(pagos): reserva en Pagos y capacidad inicial`

---

### Task 7: Puerta y revisión renderizada

Coordinador.

- [x] `pnpm check:versions`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm test:db`, `pnpm build`, `pnpm test:e2e` y `pnpm docs:check`. Anotar los conteos.
- [ ] Revisión renderizada (D-25, CA-25), con el navegador integrado y una base aparte, a 390×844 y a 1280×800, con Propietario y con Vendedor:
  - Revisado en esta sesión: Pagos vacío en Borrador a 390 (vacío ilustrado, «El primer abono aparta la fecha.», botón), hoja con la casilla marcada, apartar y abonar $4,500, Pagos con el abono, Datos sin Reserva, Acciones con Reprogramar y el panel en línea a 1280 sin diálogo. Pendiente: 10+ abonos, error de importe, teclado dentro de la hoja, Cancelado y Vencido, Vendedor e iPhone real.
  - Pagos vacío en Cotizado, en Apartado y en Cancelado;
  - la hoja abierta con el teclado (el último campo y el botón se ven);
  - el panel en línea en escritorio;
  - un error de importe;
  - el botón en «Registrando…»;
  - 10 o más abonos con la reserva debajo;
  - Datos sin Reserva;
  - Acciones con Reprogramar y Marcar realizado, en un evento Confirmado;
  - el asistente con el error que se quita y la capacidad 100.
- [x] Registrar el cierre en `docs/status.md` y marcar el hallazgo 4 como resuelto en `2026-10-28-qa-hallazgos-causas.md`.

## Self-review

| Pedido del usuario (2026-11-03) | Dónde |
|---|---|
| Hallazgo 9 anotado como reparado | Fuera del plan: ya está en `qa-hallazgos-causas.md` y en `status.md` |
| Reserva en Pagos; Reprogramar y Marcar realizado en Acciones | Task 3 |
| Con abonos, el formulario detrás del botón | Task 2 (decisión 10) |
| Vacío con imagen y botón en Pagos | Task 2 |
| El botón abre el formulario: en línea en escritorio, hoja en el teléfono | Tasks 2 y 3 (e2e en los dos anchos) |
| El primer abono es el apartado | Task 1 (`'hold'`) y Task 2 (casilla marcada) |
| Capacidad 100 por defecto | Task 4 |
| Error de campo viejo | Task 5 |
| Pendientes de V5 documentados | Fuera del plan: `status.md`, «Pendientes de V5» |
| Revisión en iPhone real | Fuera del plan: la hace el usuario al final |
