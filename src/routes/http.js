// Shared HTTP glue: who is calling, and turning AppError into a status and a sentence.
import { AppError, STATUS } from '../errors.js';

export function loadActor(authService) {
  return async (req, res, next) => {
    req.actor = req.session?.userId ? await authService.getUser(req.session.userId) : null;
    next();
  };
}

export function requireActor(req, res, next) {
  if (!req.actor) return res.status(401).json({ error: 'Please sign in first.' });
  return next();
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(error, req, res, next) {
  if (error instanceof AppError) return res.status(STATUS[error.code] ?? 400).json({ error: error.message });
  if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'The request body is not valid JSON.' });
  console.error(error);
  return res.status(500).json({ error: 'Something went wrong on our side. Please try again in a minute.' });
}
