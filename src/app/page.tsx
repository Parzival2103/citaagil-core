import type { Metadata } from 'next'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { cache } from 'react'
import { srcsetFoto } from '@/components/landing/foto'
import { LandingPage } from '@/components/landing/landing-page'
import { env } from '@/lib/config'
import { logoDataUrl } from '@/modules/appearance/logo-src'
import { landingQueries } from '@/modules/landing/queries'
import { hostDe, leerVitrina, vitrinaActiva, type VitrinaLista } from '@/modules/landing/vitrina'

type PedidoVitrina = { host: string; lista: VitrinaLista | null }
import { settingsQueries } from '@/modules/settings/queries'

const SESSION_COOKIES = ['better-auth.session_token', '__Secure-better-auth.session_token']

/** Una lectura por petición, compartida entre los metadatos y la página. */
const publicada = cache(() => landingQueries.getPublished())

/** En el contenedor de muestras, la página sale de la carpeta del host, no de la base. */
const vitrinaDeEsta = cache(async (): Promise<PedidoVitrina | null> => {
  if (!vitrinaActiva()) return null
  const h = await headers()
  const host = hostDe(h.get('x-forwarded-host') ?? h.get('host'))
  if (!host) return { host: '', lista: null }
  return { host, lista: await leerVitrina(env.FILES_DIR, host) }
})

export async function generateMetadata(): Promise<Metadata> {
  await connection()
  if (vitrinaActiva()) {
    const v = await vitrinaDeEsta()
    const pub = v?.lista?.pub
    if (!v?.host || !pub) return { title: { absolute: 'Página de muestra' } }
    const og = srcsetFoto(pub.content.carrusel[0]!)
    const description = pub.content.descripcion ?? pub.content.subtitulo ?? undefined
    return {
      metadataBase: new URL(`https://${v.host}`),
      title: { absolute: `${pub.company.name} · ${pub.content.titulo}` },
      description,
      alternates: { canonical: '/' },
      openGraph: {
        type: 'website',
        locale: 'es_MX',
        title: pub.company.name,
        description,
        images: [
          {
            url: og.src,
            width: og.width,
            height: og.height,
            alt: pub.content.carrusel[0]!.alt,
          },
        ],
      },
    }
  }
  const pub = await publicada()
  if (!pub) return {}
  const og = srcsetFoto(pub.content.carrusel[0]!)
  const description = pub.content.descripcion ?? pub.content.subtitulo ?? undefined
  return {
    metadataBase: new URL(env.APP_URL),
    title: { absolute: `${pub.company.name} · ${pub.content.titulo}` },
    description,
    alternates: { canonical: '/' },
    openGraph: {
      type: 'website',
      locale: 'es_MX',
      title: pub.company.name,
      description,
      images: [
        { url: og.src, width: og.width, height: og.height, alt: pub.content.carrusel[0]!.alt },
      ],
    },
  }
}

/**
 * D-31: con página publicada, `/` la muestra sin sesión; sin ella, `redirect('/inicio')` como antes
 * (el proxy lleva a `/login`). Con Cache Components la respuesta ya empezó a transmitirse cuando
 * corre el `redirect`: llega como 200 con `NEXT_REDIRECT` en la carga RSC y la hace el navegador
 * (igual que `/calendario` sin sesión), no como un 307 con `Location`.
 */
function muestraVacia() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-3 px-6">
      <h1 className="text-2xl font-semibold">Esta página de muestra no está publicada</h1>
      <p className="text-muted-foreground">Este subdominio todavía no tiene contenido.</p>
    </main>
  )
}

export default async function Index() {
  await connection()
  if (vitrinaActiva()) {
    const v = await vitrinaDeEsta()
    if (!v?.host || !v.lista) return muestraVacia()
    return (
      <LandingPage
        pub={v.lista.pub}
        conSesion={false}
        mostrarAcceso={false}
        logoSrc={null}
        timeZone={v.lista.zona}
        siteUrl={`https://${v.host}/`}
        cotizacion={v.lista.pub.content.cotizacion}
      />
    )
  }
  const pub = await publicada()
  if (!pub) redirect('/inicio')
  const [jar, company, logoSrc] = await Promise.all([
    cookies(),
    // Ya la lee el layout raíz (misma `cache` por petición): solo se usa la zona para «hoy».
    settingsQueries.getCompany(),
    logoDataUrl(pub.company.logoPath),
  ])
  // Con vitrina en el contenido, el cotizador sale del JSON y no del catálogo.
  const cotizacion = pub.content.vitrina
    ? pub.content.cotizacion
    : await landingQueries.getPublicCatalog()
  const conSesion = SESSION_COOKIES.some((n) => jar.has(n))
  return (
    <LandingPage
      pub={pub}
      conSesion={conSesion}
      logoSrc={logoSrc}
      timeZone={company.timeZone}
      siteUrl={new URL('/', env.APP_URL).toString()}
      cotizacion={cotizacion}
    />
  )
}
