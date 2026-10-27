export type ConfigItem = { href: string; label: string; hint: string }

export const CONFIG_ITEMS: ConfigItem[] = [
  { href: '/configuracion/empresa', label: 'Empresa', hint: 'Datos del negocio y documentos' },
  {
    href: '/configuracion/apariencia',
    label: 'Apariencia',
    hint: 'Color, logo, esquema y módulos',
  },
  {
    href: '/configuracion/politicas',
    label: 'Políticas',
    hint: 'Horas de apartado, anticipo, liquidación y descuento',
  },
  {
    href: '/configuracion/salones',
    label: 'Salones',
    hint: 'Salones, capacidad y cómo se rentan',
  },
  {
    href: '/configuracion/catalogo',
    label: 'Catálogo',
    hint: 'Paquetes y servicios',
  },
  {
    href: '/configuracion/equipo',
    label: 'Equipo',
    hint: 'Usuarios, roles y teléfonos de aviso',
  },
  {
    href: '/configuracion/plantillas-whatsapp',
    label: 'Plantillas de WhatsApp',
    hint: 'Texto y destinatarios de cada aviso',
  },
]
