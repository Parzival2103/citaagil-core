'use client'

import type { ChangeEvent, ComponentProps } from 'react'
import { cn } from 'cn'
import { controlClass } from '@/components/ui/field'
import { sanitizeMoneyInput } from '@/lib/money-input'

type MoneyFieldProps = Omit<ComponentProps<'input'>, 'type' | 'inputMode' | 'value'> & {
  /** Texto del importe cuando el campo es controlado. */
  value?: string
  /** Recibe el texto ya limpio (sin letras ni tercer decimal). */
  onValueChange?: (value: string) => void
  /** Conserva un signo menos inicial (ajustes en contra). */
  allowNegative?: boolean
}

/**
 * Campo de importe: el teclado decimal solo sugiere, así que `onChange` escribe el texto limpio
 * (`sanitizeMoneyInput`). Sirve sin `value` (formularios con FormData: `name` + `defaultValue`) y
 * controlado (`value` + `onValueChange`). El servidor sigue validando con `parseMoney`.
 */
export function MoneyField({
  className,
  onChange,
  onValueChange,
  allowNegative,
  autoComplete = 'off',
  ...props
}: MoneyFieldProps) {
  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const raw = input.value
    const clean = sanitizeMoneyInput(raw, { allowNegative })
    if (clean !== raw) {
      // Se corrige en el DOM para que el texto inválido nunca se vea y el cursor no salte al final.
      const caret = input.selectionStart ?? raw.length
      const nextCaret = Math.min(
        sanitizeMoneyInput(raw.slice(0, caret), { allowNegative }).length,
        clean.length,
      )
      input.value = clean
      input.setSelectionRange(nextCaret, nextCaret)
    }
    onValueChange?.(clean)
    onChange?.(event)
  }

  return (
    <input
      {...props}
      type="text"
      inputMode="decimal"
      autoComplete={autoComplete}
      onChange={handleChange}
      className={cn(controlClass, className)}
    />
  )
}
