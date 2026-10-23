import { controlClass } from '@/components/ui/field'

type TimeDefaults = { startLocal: string | null; endLocal: string | null; endsNextDay: boolean }

/** Horario de salones TIME_RANGE (apartar, reprogramar, bloquear). Nunca se muestra en FULL_DAY. */
export function TimeRangeFields({ defaults }: { defaults?: TimeDefaults | undefined }) {
  return (
    <fieldset className="grid gap-3 border border-border p-3">
      <legend className="px-1 text-sm font-semibold">Horario</legend>
      <label className="grid gap-1.5">
        <span className="text-sm font-medium">Hora de inicio</span>
        <input
          name="startLocal"
          type="time"
          required
          defaultValue={defaults?.startLocal ?? ''}
          className={controlClass}
        />
      </label>
      <label className="grid gap-1.5">
        <span className="text-sm font-medium">Hora de fin</span>
        <input
          name="endLocal"
          type="time"
          required
          defaultValue={defaults?.endLocal ?? ''}
          className={controlClass}
        />
      </label>
      <label className="flex min-h-11 items-center gap-2">
        <input
          name="endsNextDay"
          type="checkbox"
          value="1"
          defaultChecked={defaults?.endsNextDay ?? false}
          className="size-5"
        />
        <span>Termina al día siguiente (cruza la medianoche)</span>
      </label>
    </fieldset>
  )
}
