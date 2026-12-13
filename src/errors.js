// Services throw AppError with a code; the HTTP layer maps the code to a status,
// and the MCP server turns it into an isError result. The message is always a sentence
// a person can read, because it is shown to them as it is.
export class AppError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'AppError';
    this.code = code;
  }
}

export const STATUS = {
  VALIDATION: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
};

export const validation = (message) => new AppError('VALIDATION', message);
export const unauthenticated = (message = 'Please sign in first.') => new AppError('UNAUTHENTICATED', message);
export const forbidden = (message) => new AppError('FORBIDDEN', message);
export const notFound = (message) => new AppError('NOT_FOUND', message);
export const conflict = (message) => new AppError('CONFLICT', message);
