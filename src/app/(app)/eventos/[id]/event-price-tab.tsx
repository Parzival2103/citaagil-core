'use client'

import { useRef, useState } from 'react'
import { BadgePercent, Plus, ReceiptText, Tag, Trash2, Wallet } from 'lucide-react'
import { submitFailureMessage } from '@/app/(app)/submit-failure'
import { MoneyField } from '@/components/money-field'
import { cn } from 'cn'
import { Amount } from '@/components/ui/amount'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { ConfirmDialog } from '@/components/ui/floating-dialog'
import { FormError } from '@/components/ui/form-alert'
import { Callout } from '@/components/ui/callout'
import { IllustratedEmpty } from '@/components/ui/illustrated-empty'
import { listStackClass } from '@/components/ui/surface'
import { formatMoney } from '@/lib/money'
import { addLineAction, removeLineAction } from './actions'
import { IconTile, TabSection, detailCardClass } from './detail-section'
import type { CatalogOption, EventDetail } from './event-types'

export function EventPriceTab({
  event,
  packages,
  services,
  canFreePrice,
  editable,
  canRemove,
  catalogOnly,
  reasonToRemove,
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
  /** Con abonos o confirmado, quitar una línea pide «Motivo del cambio» (EVT-RN-13). */
  reasonToRemove: boolean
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
  /** Starter: bajar el precio con abonos pide motivo; se pregunta en la ventana flotante. */
  const [priceReasonOpen, setPriceReasonOpen] = useState(false)
  const [priceError, setPriceError] = useState<string | null>(null)
  const pendingAdd = useRef<{ fd: FormData; form: HTMLFormElement } | null>(null)
  const addKeyRef = useRef<string | null>(null)
  /** Una clave por línea a quitar; se conserva si falla y se borra al tener éxito (Task 7). */
  const removeKeys = useRef(new Map<string, string>())
  // Se conserva la última línea mientras el diálogo se cierra, para que el título no parpadee.
  const confirmLine = event.lines.find((l) => l.id === confirmId) ?? null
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
        reasonToRemove ? reason : undefined,
      )
      if (result.ok) {
        removeKeys.current.delete(lineId)
        setReason('')
        setConfirmId(null)
      } else {
        setRemoveError(result.error.message)
      }
    } catch {
      void submitFailureMessage().then(setRemoveError)
    } finally {
      setRemovingId(null)
    }
  }

  /** Envía la línea; `viaDialog` = reintento con el motivo pedido en la ventana flotante. */
  function sendAdd(fd: FormData, form: HTMLFormElement, viaDialog: boolean) {
    // §5.5 (Task 7): la clave se crea en el primer envío y se conserva ante error o fallo de
    // red; solo un éxito la renueva.
    addKeyRef.current ??= crypto.randomUUID()
    fd.set('idempotencyKey', addKeyRef.current)
    if (viaDialog) fd.set('reason', reason)
    else fd.delete('reason')
    const showError = viaDialog ? setPriceError : setAddError
    setPending(true)
    setAddError(null)
    setPriceError(null)
    void addLineAction(event.id, fd)
      .then((result) => {
        if (result.ok) {
          addKeyRef.current = null
          pendingAdd.current = null
          form.reset()
          setReason('')
          setPriceReasonOpen(false)
        } else if (!viaDialog && result.error.code === 'LINE_CHANGE_REASON_REQUIRED') {
          // Starter: el nuevo precio es menor que el vigente; el motivo se pide aparte.
          pendingAdd.current = { fd, form }
          setReason('')
          setPriceReasonOpen(true)
        } else {
          showError(result.error.message)
        }
      })
      .catch(() => void submitFailureMessage().then(showError))
      .finally(() => setPending(false))
  }

  return (
    <div className="grid gap-6">
      {lockedMessage ? <Callout tone="info">{lockedMessage}</Callout> : null}
      <TabSection id="precio-lineas" icon={ReceiptText} title="Líneas del evento">
        {event.lines.length > 0 ? (
          <ul className={listStackClass}>
            {event.lines.map((line) => (
              <li key={line.id} className={cn(detailCardClass, 'grid gap-3 p-inset')}>
                <div className="flex items-center gap-3">
                  <IconTile icon={BigInt(line.amount) < 0n ? BadgePercent : Tag} />
                  <div className="grid min-w-0 flex-1 gap-0.5">
                    <p className="font-semibold [overflow-wrap:anywhere]">{line.description}</p>
                    {line.quantity > 1 ? (
                      <p className="text-sm text-muted-foreground">Cantidad: {line.quantity}</p>
                    ) : null}
                  </div>
                  <Amount value={line.amount} className="text-lg font-semibold whitespace-nowrap" />
                </div>
                {canRemove ? (
                  <div className="flex border-t border-border pt-3">
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={() => {
                        setRemoveError(null)
                        setReason('')
                        setConfirmId(line.id)
                      }}
                      disabled={removingId !== null}
                    >
                      <Trash2 aria-hidden />
                      Quitar
                    </Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <IllustratedEmpty
            compact
            icon={<ReceiptText className="relative size-7" />}
            title="Sin líneas todavía"
            {...(editable
              ? {
                  description: singlePrice
                    ? 'Guarda el precio del evento en el formulario de abajo.'
                    : 'Agrega un paquete o un servicio en el formulario de abajo.',
                }
              : {})}
          />
        )}
        {confirmLine ? null : <FormError message={removeError} />}
        {reasonToRemove ? (
          <ConfirmDialog
            open={confirmLine !== null}
            onOpenChange={(open) => {
              if (!open) setConfirmId(null)
            }}
            title={`Quitar ${confirmLine?.description ?? 'línea'}`}
            description="El evento tiene abonos o está confirmado: el motivo queda en el historial."
            confirmLabel="Quitar línea"
            pendingLabel="Quitando…"
            cancelLabel="No quitar"
            destructive
            pending={removingId !== null}
            error={removeError}
            onSubmit={(e) => {
              e.preventDefault()
              if (confirmLine) void handleRemove(confirmLine.id)
            }}
          >
            <Field label="Motivo del cambio" htmlFor="precio-motivo">
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
                minLength={3}
                maxLength={500}
                className={controlClass}
              />
            </Field>
          </ConfirmDialog>
        ) : (
          <ConfirmDialog
            open={confirmLine !== null}
            onOpenChange={(open) => {
              if (!open) setConfirmId(null)
            }}
            title="¿Quitar esta línea?"
            description={confirmLine?.description}
            confirmLabel="Sí, quitar"
            pendingLabel="Quitando…"
            cancelLabel="No, conservar"
            destructive
            pending={removingId !== null}
            error={removeError}
            onConfirm={() => {
              if (confirmLine) void handleRemove(confirmLine.id)
            }}
          />
        )}
        <div
          role="group"
          aria-label="Total contratado"
          className={cn(detailCardClass, 'flex items-center gap-3 p-inset sm:p-card')}
        >
          <IconTile icon={Wallet} />
          <p className="min-w-0 flex-1 font-semibold">Total contratado</p>
          <Amount value={contracted} className="text-xl font-semibold whitespace-nowrap" />
        </div>
      </TabSection>

      {editable && !singlePrice && noCatalogAtAll ? (
        <Callout tone="info">El catálogo aún no tiene precios.</Callout>
      ) : null}

      {editable && !singlePrice && !canRemove ? (
        <Callout tone="info">
          Puedes agregar paquetes y servicios del catálogo. Quitar una línea la hace un
          administrador, con motivo.
        </Callout>
      ) : null}

      {editable && singlePrice && catalogOnly ? (
        <Callout tone="info">Con abonos, el precio lo cambia un administrador, con motivo.</Callout>
      ) : null}

      {editable && !(singlePrice && catalogOnly) ? (
        <TabSection
          id="precio-agregar"
          icon={Plus}
          title={singlePrice ? 'Precio del evento' : 'Agregar línea'}
        >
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
              sendAdd(fd, form, false)
            }}
            className={cn(detailCardClass, 'grid gap-3 p-inset sm:grid-cols-2 sm:p-card')}
          >
            {singlePrice ? (
              <Field label="Importe" htmlFor="precio-unitario">
                <MoneyField name="unitAmount" required />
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
                  {canFreePrice && !catalogOnly ? (
                    <option value="BASE">Importe libre</option>
                  ) : null}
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
              <p className="text-muted-foreground sm:col-span-2">
                El catálogo aún no tiene precios.
              </p>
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
                <MoneyField name="unitAmount" required />
              </Field>
            ) : null}
            {!singlePrice && kind === 'DISCOUNT' ? (
              <Field label="Importe" htmlFor="precio-importe">
                <MoneyField name="amount" required placeholder="500.00" />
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
                {pending ? null : <Plus aria-hidden />}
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
        </TabSection>
      ) : null}

      <ConfirmDialog
        open={priceReasonOpen}
        onOpenChange={(open) => {
          if (!open) {
            setPriceReasonOpen(false)
            setPriceError(null)
          }
        }}
        title="Bajar el precio"
        description="El evento tiene abonos o está confirmado: bajar el precio quita el importe vigente y el motivo queda en el historial."
        confirmLabel="Guardar precio"
        pendingLabel="Guardando…"
        cancelLabel="Cancelar"
        destructive
        pending={pending}
        error={priceError}
        onSubmit={(e) => {
          e.preventDefault()
          const saved = pendingAdd.current
          if (saved) sendAdd(saved.fd, saved.form, true)
        }}
      >
        <Field label="Motivo del cambio" htmlFor="precio-motivo-importe">
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
            minLength={3}
            maxLength={500}
            className={controlClass}
          />
        </Field>
      </ConfirmDialog>
    </div>
  )
}
