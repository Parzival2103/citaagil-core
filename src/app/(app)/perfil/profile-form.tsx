'use client'

import { useRouter } from 'next/navigation'
import { useActionState, useEffect } from 'react'
import { submitWithoutReset } from '@/app/(app)/submit-without-reset'
import { Button } from '@/components/ui/button'
import { Field, controlClass } from '@/components/ui/field'
import { FormError } from '@/components/ui/form-alert'
import { useToast, withToast } from '@/components/toast'
import { Section } from '@/components/ui/section'
import { Surface } from '@/components/ui/surface'
import { resetOwnPasswordAction, updateProfileAction } from './actions'

type Profile = {
  name: string
  email: string
  phone: string | null
}

export function ProfileForm({ profile }: { profile: Profile }) {
  return (
    <div className="grid gap-section">
      <Section id="datos-perfil" title="Datos">
        <Surface>
          <DataForm profile={profile} />
        </Surface>
      </Section>
      <Section id="contrasena" title="Contraseña">
        <Surface>
          <PasswordForm />
        </Surface>
      </Section>
    </div>
  )
}

function DataForm({ profile }: { profile: Profile }) {
  const toast = useToast()
  const [state, action, pending] = useActionState(
    withToast(updateProfileAction, toast, 'Perfil guardado'),
    null,
  )
  return (
    <form onSubmit={submitWithoutReset(action)} className="grid gap-4">
      <Field label="Nombre" htmlFor="name">
        <input
          id="name"
          name="name"
          type="text"
          autoComplete="name"
          required
          defaultValue={profile.name}
          className={controlClass}
        />
      </Field>
      <Field label="Correo" htmlFor="email">
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          defaultValue={profile.email}
          className={controlClass}
        />
      </Field>
      <Field label="Teléfono" htmlFor="phone" hint="10 dígitos. Vacío para quitarlo.">
        <input
          id="phone"
          name="phone"
          type="tel"
          inputMode="numeric"
          autoComplete="tel"
          defaultValue={profile.phone ?? ''}
          className={controlClass}
        />
      </Field>
      <div className="grid gap-3 md:flex md:items-center md:justify-end">
        <FormError message={state && !state.ok ? state.error.message : null} />
        <Button type="submit" loading={pending} className="w-full md:w-fit">
          {pending ? 'Guardando…' : 'Guardar'}
        </Button>
      </div>
    </form>
  )
}

function PasswordForm() {
  const router = useRouter()
  const toast = useToast()
  const [state, action, pending] = useActionState(
    withToast(resetOwnPasswordAction, toast, 'Contraseña restablecida'),
    null,
  )

  useEffect(() => {
    if (!state?.ok) return
    router.replace('/login')
    router.refresh()
  }, [state, router])

  return (
    <form onSubmit={submitWithoutReset(action)} className="grid gap-4">
      <p className="text-sm text-muted-foreground">
        Elige una contraseña nueva. Al guardarla se cierran tus sesiones y vuelves a entrar, igual
        que con el enlace de recuperación.
      </p>
      <Field label="Nueva contraseña (mínimo 10)" htmlFor="password">
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={10}
          className={controlClass}
        />
      </Field>
      <Field label="Confirmar contraseña" htmlFor="confirm">
        <input
          id="confirm"
          name="confirm"
          type="password"
          autoComplete="new-password"
          required
          minLength={10}
          className={controlClass}
        />
      </Field>
      <div className="grid gap-3 md:flex md:items-center md:justify-end">
        <FormError message={state && !state.ok ? state.error.message : null} />
        <Button type="submit" loading={pending} className="w-full md:w-fit">
          {pending ? 'Guardando…' : 'Restablecer contraseña'}
        </Button>
      </div>
    </form>
  )
}
