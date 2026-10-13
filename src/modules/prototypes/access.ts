export function showVenueSelect(venueCount: number): boolean {
  return venueCount > 1
}

export function prototypesAllowed(mode: 'production' | 'rehearsal' | 'dev'): boolean {
  return mode === 'dev' || mode === 'rehearsal'
}
