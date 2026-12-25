export type AppErrorCode =
  | 'INVALID_REQUEST'
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'RELATION_CONFLICT'
  | 'DATA_CORRUPT'
  | 'STORAGE_ERROR'
  | 'FORBIDDEN'
  | 'INTERNAL_ERROR'

export class AppError extends Error {
  readonly code: AppErrorCode

  constructor(code: AppErrorCode, message: string) {
    super(message)
    this.name = 'AppError'
    this.code = code
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError
}
