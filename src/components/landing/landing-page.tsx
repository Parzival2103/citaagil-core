import { MapPin } from 'lucide-react'
import { tryNormalizeMxPhone } from '@/lib/phone-mx'
import { addLocalDays, instantToLocal } from '@/lib/time'
import type { CatalogoPublico } from '@/modules/landing/domain/cotizacion'
import { enlaceWhatsapp, mensajeWhatsapp } from '@/modules/landing/domain/whatsapp'
import type { LandingPublica } from '@/modules/landing/queries'
import { cn } from 'cn'
import { Amenidades } from './amenidades'
import { Cabecera } from './cabecera'
import { Cierre } from './cierre'
import { Consulta } from './consulta'
import { FechaCotizacionProvider, SalonConsultaProvider } from './cotizacion-fecha'
import { Cotizador } from './cotizador'
import { Espacios } from './espacios'
import { botonPrimario, botonSobreFoto, contenedor, externo, WhatsAppIcono } from './estilo'
import { srcsetFoto } from './foto'
import { Galeria } from './galeria'
import { HeroCarrusel } from './hero-carrusel'
import { Paquetes } from './paquetes'
import { Pie } from './pie'
import { Reservas } from './reservas'
import { Ubicacion } from './ubicacion'
import { WhatsappFlotante } from './whatsapp-flotante'

/** Igual que la API (diseño §3.3): de hoy a hoy + 18 meses. */
const DIAS_MAX = 548

/** `<script>` de JSON-LD: `<` escapado para que ningún texto cierre la etiqueta. */
function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c')
}

/**
 * Diseño §2.1: las secciones en orden; una sin contenido no se pinta (salvo cabecera, hero,
 * consulta y pie). Recibe todo ya leído; aquí solo se arman fechas, enlaces y datos estructurados.
 */
export function LandingPage({
  pub,
  conSesion,
  logoSrc,
  timeZone,
  siteUrl,
  cotizacion,
  mostrarAcceso = true,
}: {
  pub: LandingPublica
  conSesion: boolean
  logoSrc: string | null
  timeZone: string
  siteUrl: string
  /** Catálogo marcado como público (PUB-RN-16); `null` o sin paquetes, el bloque no se pinta. */
  cotizacion?: CatalogoPublico | null
  /** `false` en una vitrina: no hay acceso del equipo. */
  mostrarAcceso?: boolean
}) {
  const { content: c, company, salones } = pub
  const hoy = instantToLocal(new Date(), timeZone).date
  const tope = addLocalDays(hoy, DIAS_MAX)
  const general = enlaceWhatsapp(c.whatsapp, mensajeWhatsapp(c.mensajeWhatsapp, {}))
  // «Cotizar este paquete» lleva el salón solo si hay uno (diseño §3.5).
  const salonUnico = salones.length === 1 ? { salon: salones[0]!.name } : {}
  const paquetes = c.paquetes.items.map((p) => ({
    ...p,
    enlace: enlaceWhatsapp(
      c.whatsapp,
      mensajeWhatsapp(c.mensajeWhatsapp, { paquete: p.titulo, ...salonUnico }),
    ),
  }))

  const hayPaquetes = paquetes.length > 0 || !!c.paquetes.nota || !!c.paquetes.extras
  const hayAmenidades = c.amenidades.items.length > 0 || !!c.amenidades.nota
  const catalogo = cotizacion && cotizacion.paquetes.length > 0 ? cotizacion : null
  // Las bandas alternan fondo entre las secciones que sí se pintan.
  const secciones = [
    'espacios',
    hayPaquetes && 'paquetes',
    catalogo && 'cotizacion',
    hayAmenidades && 'amenidades',
    c.reservas.length > 0 && 'reservas',
    c.galeria.length > 0 && 'galeria',
    c.ubicacion && 'ubicacion',
  ].filter((s): s is string => !!s)
  const alterna = (s: string) => secciones.indexOf(s) % 2 === 1

  const anclas = [
    { href: '#espacios', etiqueta: 'Espacios' },
    ...(hayPaquetes ? [{ href: '#paquetes', etiqueta: 'Paquetes' }] : []),
    ...(catalogo ? [{ href: '#cotizacion', etiqueta: 'Cotizar' }] : []),
    ...(c.ubicacion ? [{ href: '#ubicacion', etiqueta: 'Ubicación' }] : []),
  ]

  // `Company.phone` es texto libre: si no es un teléfono de México válido, se usa el WhatsApp del contenido.
  const telefono = company.phone ? tryNormalizeMxPhone(company.phone) : null
  const datos = {
    '@context': 'https://schema.org',
    '@type': 'EventVenue',
    name: company.name,
    description: c.descripcion ?? c.subtitulo ?? undefined,
    url: siteUrl,
    image: new URL(srcsetFoto(c.carrusel[0]!).src, siteUrl).toString(),
    telephone: `+52${telefono ?? c.whatsapp}`,
    address: company.address ?? undefined,
    email: company.email ?? undefined,
  }

  // El salón de «Ver disponibilidad» se comparte siempre en memoria entre los espacios y la consulta;
  // la fecha de «Cotizar evento aquí», entre la consulta y la cotización, solo con catálogo público
  // (sin proveedor no hay botón). El resto sigue siendo de servidor.
  const consultaYCotizacion = (
    <>
      <Consulta
        salones={salones.map(({ id, name }) => ({ id, name }))}
        hoy={hoy}
        tope={tope}
        whatsapp={c.whatsapp}
        plantilla={c.mensajeWhatsapp}
      />
      <Espacios salones={salones} alterna={alterna('espacios')} />
      {hayPaquetes ? (
        <Paquetes
          items={paquetes}
          nota={c.paquetes.nota}
          extras={c.paquetes.extras}
          alterna={alterna('paquetes')}
        />
      ) : null}
      {catalogo ? (
        <Cotizador
          catalogo={catalogo}
          empresa={company.name}
          whatsapp={c.whatsapp}
          alterna={alterna('cotizacion')}
        />
      ) : null}
    </>
  )

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(datos) }} />
      <Cabecera
        nombre={company.name}
        logoSrc={logoSrc}
        anclas={anclas}
        conSesion={conSesion}
        mostrarAcceso={mostrarAcceso}
      />
      <main>
        <HeroCarrusel fotos={c.carrusel}>
          <div className={cn(contenedor, 'pt-24 pb-36 md:pt-32 md:pb-44')}>
            {c.etiqueta ? (
              <p className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-sm font-semibold text-primary-foreground ring-1 ring-white/50">
                <MapPin aria-hidden className="size-4 shrink-0" />
                <span className="[overflow-wrap:anywhere]">{c.etiqueta}</span>
              </p>
            ) : null}
            <h1
              id="hero-titulo"
              className="mt-4 max-w-3xl text-4xl leading-[1.08] font-semibold tracking-tight text-balance text-white [overflow-wrap:anywhere] [text-shadow:0_1px_3px_rgb(0_0_0/0.5)] md:text-6xl"
            >
              {c.titulo}
            </h1>
            <span
              aria-hidden
              className="mt-5 block h-1.5 w-16 rounded-full bg-primary ring-1 ring-white/30 max-sm:hidden"
            />
            {c.subtitulo ? (
              <p className="mt-5 max-w-2xl text-lg text-pretty text-white [text-shadow:0_1px_3px_rgb(0_0_0/0.5)] max-sm:hidden md:text-xl">
                {c.subtitulo}
              </p>
            ) : null}
            {/* En móvil (< sm) la portada queda en etiqueta, título y «Cotizar por WhatsApp»: la línea, el
                subtítulo y «Consultar fecha» se ocultan con CSS y siguen en el HTML (PUB-RN-02). */}
            <div className="pointer-events-auto mt-8 flex flex-col gap-3 sm:flex-row">
              <a
                href={general}
                {...externo}
                className={cn(botonPrimario, 'ring-1 ring-white/50 focus-visible:outline-white')}
              >
                <WhatsAppIcono />
                Cotizar por WhatsApp
              </a>
              <a href="#consulta" className={cn(botonSobreFoto, 'max-sm:hidden')}>
                Consultar fecha
              </a>
            </div>
          </div>
        </HeroCarrusel>

        <SalonConsultaProvider>
          {catalogo ? (
            <FechaCotizacionProvider>{consultaYCotizacion}</FechaCotizacionProvider>
          ) : (
            consultaYCotizacion
          )}
        </SalonConsultaProvider>
        {hayAmenidades ? (
          <Amenidades
            items={c.amenidades.items}
            nota={c.amenidades.nota}
            alterna={alterna('amenidades')}
          />
        ) : null}
        {c.reservas.length > 0 ? (
          <Reservas items={c.reservas} alterna={alterna('reservas')} />
        ) : null}
        {c.galeria.length > 0 ? <Galeria fotos={c.galeria} alterna={alterna('galeria')} /> : null}
        {c.ubicacion ? (
          <Ubicacion
            texto={c.ubicacion.texto}
            consulta={c.ubicacion.consulta}
            direccion={company.address}
            alterna={alterna('ubicacion')}
          />
        ) : null}
        {c.cierre ? (
          <Cierre titulo={c.cierre.titulo} texto={c.cierre.texto} whatsapp={general} />
        ) : null}
      </main>
      <Pie company={company} />
      <WhatsappFlotante href={general} />
    </>
  )
}
