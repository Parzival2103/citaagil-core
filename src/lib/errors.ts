export class AppError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number = 400,
    public readonly field?: string,
  ) {
    super(message)
    this.name = new.target.name
  }
}
export class ValidationError extends AppError {
  constructor(message: string, field?: string) {
    super('VALIDATION', message, 422, field)
  }
}
/** Digest que llega al cliente aunque producción oculte `error.message`. */
export const FORBIDDEN_DIGEST = 'FORBIDDEN'

export class ForbiddenError extends AppError {
  readonly digest = FORBIDDEN_DIGEST
  constructor(message = 'No tienes permiso para esta acción') {
    super('FORBIDDEN', message, 403)
  }
}
export class NotFoundError extends AppError {
  constructor(entity: string) {
    super('NOT_FOUND', `${entity} no encontrado`, 404)
  }
}
export class ConflictError extends AppError {
  constructor(code: string, message: string) {
    super(code, message, 409)
  }
}
export class IdempotencyMismatchError extends ConflictError {
  constructor() {
    super('IDEMPOTENCY_MISMATCH', 'La misma clave ya se usó con datos distintos')
  }
}
export class ContrastError extends AppError {
  constructor(message = 'Ese color no se puede leer sobre el fondo') {
    super('CONTRAST_UNSAFE', message, 422, 'primaryColor')
  }
}
export function isAppError(e: unknown): e is AppError {
  return e instanceof AppError
}
