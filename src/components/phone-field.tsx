'use client'

import type { ChangeEvent, ComponentProps, FocusEvent } from 'react'
import { cn } from 'cn'
import { controlClass } from '@/components/ui/field'
import { formatMxPhone, tryNormalizeMxPhone } from '@/lib/phone-mx'

type PhoneFieldProps = Omit<ComponentProps<'input'>, 'type' | 'value'> & {
  /** Texto del teléfono cuando el campo es controlado. */
  value?: string
  /** Recibe el texto al escribir y, al salir del campo, el texto con máscara. */
  onValueChange?: (value: string) => void
  /** Sin la clase de campo estándar (solo el prototipo, que trae la suya). */
  unstyled?: boolean
}

/**
 * Campo de teléfono de México. Mientras se escribe no toca el texto (así no se pierde el `+`). Al
 * salir del campo, si ya es un teléfono válido (`52`, `+52`, `01`, `521` o con máscara) lo deja como
 * `(664) 123-4567`. Sirve sin `value` (FormData: `name` + `defaultValue`) y controlado (`value` +
 * `onValueChange`). El servidor sigue siendo la autoridad y guarda 10 dígitos.
 */
export function PhoneField({
  className,
  onChange,
  onBlur,
  onValueChange,
  unstyled,
  inputMode = 'tel',
  autoComplete = 'tel',
  ...props
}: PhoneFieldProps) {
  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    onValueChange?.(event.currentTarget.value)
    onChange?.(event)
  }

  function handleBlur(event: FocusEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const digits = tryNormalizeMxPhone(input.value)
    if (digits !== null) {
      const masked = formatMxPhone(digits)
      if (masked !== input.value) {
        // Se escribe en el DOM para el caso sin `value`; el controlado se entera por `onValueChange`.
        input.value = masked
        onValueChange?.(masked)
      }
    }
    onBlur?.(event)
  }

  return (
    <input
      {...props}
      type="tel"
      inputMode={inputMode}
      autoComplete={autoComplete}
      onChange={handleChange}
      onBlur={handleBlur}
      className={unstyled ? className : cn(controlClass, className)}
    />
  )
}
