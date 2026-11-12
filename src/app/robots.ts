import type { MetadataRoute } from 'next'

/** Diseño §4: se indexa la página pública; la API y la app quedan fuera. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: ['/', '/api/publico/fotos/'],
      disallow: [
        '/api/',
        '/inicio',
        '/calendario',
        '/citas',
        '/clientes',
        '/cobros',
        '/comisiones',
        '/eventos',
        '/mensajes',
        '/perfil',
        '/reportes',
        '/configuracion',
        '/empezar',
        '/login',
        '/restablecer',
        '/cambiar-contrasena',
        '/prototipo',
      ],
    },
  }
}
