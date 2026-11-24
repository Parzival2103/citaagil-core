import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import { cache } from 'react'
import { srcsetFoto } from '@/components/landing/foto'
import { LandingPage } from '@/components/landing/landing-page'
import { env } from '@/lib/config'
import { logoDataUrl } from '@/modules/appearance/logo-src'
import { landingQueries } from '@/modules/landing/queries'
import { settingsQueries } from '@/modules/settings/queries'

const SESSION_COOKIES = ['better-auth.session_token', '__Secure-better-auth.session_token']

/** Una lectura por petición, compartida entre los metadatos y la página. */
const publicada = cache(() => landingQueries.getPublished())

export async function generateMetadata(): Promise<Metadata> {
  await connection()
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
export default async function Index() {
  await connection()
  const pub = await publicada()
  if (!pub) redirect('/inicio')
  const [jar, company, logoSrc, cotizacion] = await Promise.all([
    cookies(),
    // Ya la lee el layout raíz (misma `cache` por petición): solo se usa la zona para «hoy».
    settingsQueries.getCompany(),
    logoDataUrl(pub.company.logoPath),
    // PUB-RN-16: solo lo que el Propietario marcó como público (o null).
    landingQueries.getPublicCatalog(),
  ])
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
