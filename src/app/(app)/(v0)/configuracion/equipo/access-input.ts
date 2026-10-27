import { ValidationError } from '@/lib/errors'

export function accessFromForm(fd: FormData): {
  userId: string
  role: 'OWNER' | 'ADMIN' | 'SELLER'
  venueIds: string[]
} {
  const role = String(fd.get('role') ?? '')
  if (role !== 'OWNER' && role !== 'ADMIN' && role !== 'SELLER') {
    throw new ValidationError('El rol no es válido.', 'role')
  }
  return {
    userId: String(fd.get('userId') ?? ''),
    role,
    venueIds: role === 'OWNER' ? [] : fd.getAll('venueId').map(String).filter(Boolean),
  }
}
