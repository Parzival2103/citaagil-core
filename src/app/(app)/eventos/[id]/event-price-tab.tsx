'use client'

import { useRef, useState } from 'react'
import { cn } from 'cn'
import { Amount } from '@/components/ui/amount'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { FormError } from '@/components/ui/form-alert'
import { listStackClass, raisedStackClass } from '@/components/ui/surface'
import { formatMoney } from '@/lib/money'
import { addLineAction, removeLineAction } from './actions'
import type { CatalogOption, EventDetail } from './event-types'

export function EventPriceTab({
  event,
  packages,
  services,
  canFreePrice,
  editable,
  canRemove,
  catalogOnly,
  reasonRequired,
  lockedMessage,
  singlePrice = false,
}: {
  event: EventDetail
  packages: CatalogOption[]
  services: CatalogOption[]
  canFreePrice: boolean
  editable: boolean
  canRemove: boolean
  catalogOnly: boolean
  reasonRequired: boolean
  lockedMessage: string | null
  /** Starter: un solo importe, sin paquete, servicio ni descuento. */
  singlePrice?: boolean
}) {
  const [kind, setKind] = useState<'PACKAGE' | 'SERVICE' | 'BASE' | 'DISCOUNT'>('PACKAGE')
  const [pending, setPending] = useState(false)
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [addError, setAddError] = useState<string | null>(null)
  const [removeError, setRemoveError] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const addKeyRef = useRef<string | null>(null)
  /** Una clave por línea a quitar; se conserva si falla y se borra al tener éxito (Task 7). */
  const removeKeys = useRef(new Map<string, string>())
  const contracted = event.lines.reduce((sum, l) => sum + BigInt(l.amount), 0n)
  const noCatalogAtAll = packages.length === 0 && services.length === 0
  const noOptionsForKind =
    (kind === 'PACKAGE' && packages.length === 0) || (kind === 'SERVICE' && services.length === 0)

  async function handleRemove(lineId: string) {
    setRemoveError(null)
    setRemovingId(lineId)
    const key = removeKeys.current.get(lineId) ?? crypto.randomUUID()
    removeKeys.current.set(lineId, key)
    try {
      const result = await removeLineAction(
        event.id,
        lineId,
        key,
        reasonRequired ? reason : undefined,
      )
      if (result.ok) {
        removeKeys.current.delete(lineId)
        setReason('')
        setConfirmId(null)
      } else {
        setRemoveError(result.error.message)
      }
    } catch {
      setRemoveError('No se pudo completar. Revisa tu conexión e inténtalo de nuevo.')
    } finally {
      setRemovingId(null)
    }
  }

  return (
    <div className="grid gap-4">
      {lockedMessage ? <p className="text-muted-foreground">{lockedMessage}</p> : null}
      {editable && reasonRequired ? (
        <div className="max-w-md">
          <Field
            label="Motivo del cambio"
            htmlFor="precio-motivo"
            hint="El evento ya tiene abonos o está confirmado: todo cambio de precio queda auditado con su motivo."
          >
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={500}
              className={controlClass}
            />
          </Field>
        </div>
      ) : null}
      <div>
        <ul className={listStackClass}>
          {event.lines.map((line) => (
            <li key={line.id} className={raisedStackClass}>
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  {line.description} {line.quantity > 1 ? `× ${line.quantity}` : ''}
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <Amount value={line.amount} className="whitespace-nowrap" />
                  {canRemove && confirmId !== line.id ? (
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={() => {
                        setRemoveError(null)
                        setConfirmId(line.id)
                      }}
                      disabled={removingId !== null}
                    >
                      Quitar
                    </Button>
                  ) : null}
                </span>
              </div>
              {canRemove && confirmId === line.id ? (
                <div
                  role="alertdialog"
                  aria-label="Confirmar quitar línea"
                  className="mt-2 grid gap-2 rounded-md border border-destructive p-3"
                >
                  <p className="font-semibold">¿Quitar esta línea?</p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="destructive"
                      loading={removingId === line.id}
                      onClick={() => handleRemove(line.id)}
                    >
                      {removingId === line.id ? 'Quitando…' : 'Sí, quitar'}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={removingId !== null}
                      onClick={() => setConfirmId(null)}
                    >
                      No, conservar
                    </Button>
                  </div>
                </div>
              ) : null}
            </li>
          ))}
          {event.lines.length === 0 ? (
            <li className={cn(raisedStackClass, 'text-muted-foreground')}>Sin líneas todavía</li>
          ) : null}
        </ul>
        <FormError message={removeError} />
        <p className="mt-2 text-lg font-semibold tabular-nums">
          Contratado: {formatMoney(contracted)}
        </p>
      </div>

      {editable && !singlePrice && noCatalogAtAll ? (
        <p className="text-muted-foreground">El catálogo aún no tiene precios.</p>
      ) : null}

      {editable && !singlePrice && !canRemove ? (
        <p className="text-sm text-muted-foreground">
          Puedes agregar paquetes y servicios del catálogo. Quitar una línea la hace un
          administrador, con motivo.
        </p>
      ) : null}

      {editable && singlePrice && catalogOnly ? (
        <p className="text-sm text-muted-foreground">
          Con abonos, el precio lo cambia un administrador, con motivo.
        </p>
      ) : null}

      {editable && !(singlePrice && catalogOnly) ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const form = e.currentTarget
            const fd = new FormData(form)
            if (singlePrice) {
              fd.set('kind', 'BASE')
              fd.set('quantity', '1')
              fd.set('description', 'Precio del evento')
            } else {
              fd.set('kind', kind)
            }
            if (reasonRequired) fd.set('reason', reason)
            // §5.5 (Task 7): la clave se crea en el primer envío y se conserva ante error o fallo de
            // red; solo un éxito la renueva.
            addKeyRef.current ??= crypto.randomUUID()
            fd.set('idempotencyKey', addKeyRef.current)
            setPending(true)
            setAddError(null)
            void addLineAction(event.id, fd)
              .then((result) => {
                if (result.ok) {
                  addKeyRef.current = null
                  form.reset()
                  setReason('')
                } else {
                  setAddError(result.error.message)
                }
              })
              .catch(() =>
                setAddError('No se pudo completar. Revisa tu conexión e inténtalo de nuevo.'),
              )
              .finally(() => setPending(false))
          }}
          className="grid gap-3 border-t border-border pt-4 sm:grid-cols-2"
        >
          {singlePrice ? (
            <Field label="Importe" htmlFor="precio-unitario">
              <input name="unitAmount" required inputMode="decimal" className={controlClass} />
            </Field>
          ) : null}
          {singlePrice ? null : (
            <Field label="Tipo de línea" htmlFor="precio-tipo">
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as typeof kind)}
                className={controlClass}
              >
                <option value="PACKAGE">Paquete del catálogo</option>
                <option value="SERVICE">Servicio del catálogo</option>
                {canFreePrice && !catalogOnly ? <option value="BASE">Importe libre</option> : null}
                {catalogOnly ? null : <option value="DISCOUNT">Descuento</option>}
              </select>
            </Field>
          )}
          {!singlePrice && kind === 'PACKAGE' && packages.length > 0 ? (
            <Field label="Paquete" htmlFor="precio-paquete">
              <select name="sourceId" className={controlClass}>
                {packages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {formatMoney(BigInt(p.price))}
                  </option>
                ))}
              </select>
            </Field>
          ) : null}
          {!singlePrice && kind === 'SERVICE' && services.length > 0 ? (
            <Field label="Servicio" htmlFor="precio-servicio">
              <select name="sourceId" className={controlClass}>
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} · {formatMoney(BigInt(s.price))}
                  </option>
                ))}
              </select>
            </Field>
          ) : null}
          {!singlePrice && noOptionsForKind ? (
            <p className="text-muted-foreground sm:col-span-2">El catálogo aún no tiene precios.</p>
          ) : null}
          {!singlePrice &&
          (kind === 'PACKAGE' || kind === 'SERVICE' || kind === 'BASE') &&
          !noOptionsForKind ? (
            <Field label="Cantidad" htmlFor="precio-cantidad">
              <input
                name="quantity"
                type="number"
                min={1}
                defaultValue={1}
                className={controlClass}
              />
            </Field>
          ) : null}
          {!singlePrice && (kind === 'BASE' || kind === 'DISCOUNT') ? (
            <Field label="Descripción" htmlFor="precio-descripcion">
              <input name="description" required className={controlClass} />
            </Field>
          ) : null}
          {!singlePrice && kind === 'BASE' ? (
            <Field label="Importe unitario" htmlFor="precio-unitario">
              <input name="unitAmount" required inputMode="decimal" className={controlClass} />
            </Field>
          ) : null}
          {!singlePrice && kind === 'DISCOUNT' ? (
            <Field label="Importe (negativo)" htmlFor="precio-importe">
              <input
                name="amount"
                required
                inputMode="decimal"
                placeholder="-500.00"
                className={controlClass}
              />
            </Field>
          ) : null}
          <div className="grid gap-3 sm:col-span-2">
            <FormError message={addError} />
            <Button
              type="submit"
              loading={pending}
              disabled={!singlePrice && noOptionsForKind}
              className="w-fit"
            >
              {pending
                ? singlePrice
                  ? 'Guardando…'
                  : 'Agregando…'
                : singlePrice
                  ? 'Guardar precio'
                  : 'Agregar línea'}
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  )
}
