export class StudyCatchError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'StudyCatchError';
    this.code = code;
    this.details = details;
  }
}

export function toErrorRecord(error) {
  return {
    code: error?.code ?? 'UNEXPECTED_ERROR',
    message: error?.message ?? 'Unexpected error.',
    details: error?.details ?? {}
  };
}
