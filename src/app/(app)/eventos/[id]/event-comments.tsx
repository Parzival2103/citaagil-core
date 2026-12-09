'use client'

import { MessageSquareText, Plus } from 'lucide-react'
import { cn } from 'cn'
import { useSubmit } from '@/app/(app)/use-submit'
import { useToast } from '@/components/toast'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { FormError } from '@/components/ui/form-alert'
import { IllustratedEmpty } from '@/components/ui/illustrated-empty'
import { listStackClass } from '@/components/ui/surface'
import { COMMENT_MAX_LENGTH } from '@/modules/events/domain/comments'
import { addCommentAction } from './actions'
import { TabSection, detailCardClass } from './detail-section'
import type { CommentRow } from './event-types'

/** D-37: cómo salió el evento. Solo se agrega; una corrección es otro comentario. */
export function EventComments({
  eventId,
  canWrite,
  rows,
}: {
  eventId: string
  canWrite: boolean
  rows: CommentRow[]
}) {
  const toast = useToast()
  const { onSubmit, pending, error } = useSubmit((fd) => addCommentAction(eventId, fd), {
    onSuccess: () => toast('Comentario guardado'),
  })
  return (
    <TabSection id="comentarios-evento" icon={MessageSquareText} title="Comentarios posteriores">
      {canWrite ? (
        <form onSubmit={onSubmit} className={cn(detailCardClass, 'grid gap-3 p-inset sm:p-card')}>
          <Field
            label="¿Cómo salió el evento?"
            htmlFor="evento-comentario"
            hint="No se puede editar ni borrar. Lo ve también el vendedor del evento."
            required
          >
            <textarea
              name="body"
              maxLength={COMMENT_MAX_LENGTH}
              className={`${controlClass} min-h-24`}
            />
          </Field>
          <FormError message={error} />
          <Button type="submit" loading={pending} className="w-fit">
            {pending ? null : <Plus aria-hidden />}
            {pending ? 'Guardando…' : 'Agregar comentario'}
          </Button>
        </form>
      ) : null}
      {rows.length === 0 ? (
        <IllustratedEmpty
          compact
          icon={<MessageSquareText className="relative size-7" />}
          title="Sin comentarios"
          description="Aquí queda cómo salió el evento, con quién lo escribió y cuándo."
        />
      ) : (
        <ul className={listStackClass}>
          {rows.map((row) => (
            <li key={row.id} className={cn(detailCardClass, 'grid gap-1.5 p-inset')}>
              <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
                <span className="font-semibold text-foreground">{row.authorName}</span> ·{' '}
                {row.atLabel}
              </p>
              <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{row.body}</p>
            </li>
          ))}
        </ul>
      )}
    </TabSection>
  )
}
