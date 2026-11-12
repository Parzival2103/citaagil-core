import { Mail, MapPin, Phone } from 'lucide-react'
import { formatMxPhone, tryNormalizeMxPhone } from '@/lib/phone-mx'
import type { LandingPublica } from '@/modules/landing/queries'
import { cn } from 'cn'
import { contenedor, externo } from './estilo'

const enlace =
  'inline-flex min-h-11 items-center gap-2 rounded-control hover:text-foreground hover:underline'

/** Diseño §2.1 (11): datos de la empresa y «Hecho con Cita Ágil». */
export function Pie({ company }: { company: LandingPublica['company'] }) {
  // `Company.phone` es texto libre: solo se muestra (y se enlaza) si es un teléfono de México.
  const tel = company.phone ? tryNormalizeMxPhone(company.phone) : null
  return (
    <footer id="pie" className="border-t border-border bg-background">
      {/* En el teléfono, espacio bajo el pie para el botón flotante de WhatsApp. */}
      <div
        className={cn(
          contenedor,
          'grid gap-6 pt-10 pb-28 md:grid-cols-[1fr_auto] md:items-end md:pb-10',
        )}
      >
        <div className="grid gap-1 text-sm text-muted-foreground">
          <p className="text-base font-semibold text-foreground [overflow-wrap:anywhere]">
            {company.name}
          </p>
          {tel ? (
            <a href={`tel:+52${tel}`} className={enlace}>
              <Phone aria-hidden className="size-4 shrink-0" />
              {formatMxPhone(tel)}
            </a>
          ) : null}
          {company.email ? (
            <a href={`mailto:${company.email}`} className={cn(enlace, '[overflow-wrap:anywhere]')}>
              <Mail aria-hidden className="size-4 shrink-0" />
              {company.email}
            </a>
          ) : null}
          {company.address ? (
            <p className="flex min-h-11 items-center gap-2">
              <MapPin aria-hidden className="size-4 shrink-0" />
              <span className="[overflow-wrap:anywhere]">{company.address}</span>
            </p>
          ) : null}
        </div>
        <a
          href="https://citaagil.com"
          {...externo}
          className={cn(enlace, 'text-sm text-muted-foreground underline underline-offset-4')}
        >
          Hecho con Cita Ágil
        </a>
      </div>
    </footer>
  )
}
