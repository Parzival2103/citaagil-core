const MX_ZONES: { value: string; label: string }[] = [
  { value: 'America/Tijuana', label: 'Tijuana (Baja California)' },
  { value: 'America/Hermosillo', label: 'Hermosillo (Sonora)' },
  { value: 'America/Mazatlan', label: 'Mazatlán (Pacífico)' },
  { value: 'America/Chihuahua', label: 'Chihuahua' },
  { value: 'America/Mexico_City', label: 'Ciudad de México (Centro)' },
  { value: 'America/Monterrey', label: 'Monterrey' },
  { value: 'America/Merida', label: 'Mérida' },
  { value: 'America/Cancun', label: 'Cancún (Sureste)' },
]

export function zoneOptions(current: string): { value: string; label: string }[] {
  return MX_ZONES.some((z) => z.value === current)
    ? MX_ZONES
    : [{ value: current, label: current }, ...MX_ZONES]
}
