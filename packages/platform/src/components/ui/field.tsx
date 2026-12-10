import { cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { cn } from 'cn'

/**
 * Campo de captura, opción A «contorno suave»: esquinas redondas, borde de 1.5 px, anillo de foco
 * con el primario legible (`--primary-on-page`, ≥ 3:1) y borde de peligro con anillo en error.
 * Los `<select>` reciben su chevron en `globals.css`.
 */
export const controlClass =
  'min-h-11 w-full rounded-control border-[1.5px] border-border-control bg-card px-3 text-base text-foreground outline-none transition-[border-color,box-shadow] placeholder:text-muted-foreground focus-visible:border-primary-on-page focus-visible:ring-[3px] focus-visible:ring-primary-on-page/40 aria-invalid:border-destructive aria-invalid:ring-[3px] aria-invalid:ring-destructive/25 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground'

export function Field({
  label,
  htmlFor,
  hint,
  error,
  required,
  children,
}: {
  label: string
  htmlFor: string
  hint?: string
  error?: string | null
  required?: boolean
  children: ReactNode
}) {
  const errorId = `${htmlFor}-error`
  const hintId = `${htmlFor}-hint`
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ')
  const control = isValidElement(children)
    ? cloneElement(children as ReactElement<Record<string, unknown>>, {
        id: htmlFor,
        ...(describedBy ? { 'aria-describedby': describedBy } : {}),
        ...(error ? { 'aria-invalid': true } : {}),
        ...(required ? { required: true } : {}),
      })
    : children

  return (
    <div className="grid gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-medium">
        {label}
        {required ? <span className="text-destructive"> *</span> : null}
      </label>
      {control}
      {hint ? (
        <p id={hintId} className="text-[0.8125rem] text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}

export function fieldControlClass(className?: string) {
  return cn(controlClass, className)
}
