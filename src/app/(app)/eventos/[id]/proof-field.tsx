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
