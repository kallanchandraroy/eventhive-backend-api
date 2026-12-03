import type { ErrorRequestHandler, RequestHandler } from 'express';
import { AppError } from '../utils/AppError';

export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.method} ${req.originalUrl} not found`,
  });
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      message: err.message,
      ...(err.errors ? { errors: err.errors } : {}),
    });
    return;
  }

  if (err?.type === 'entity.parse.failed') {
    res.status(400).json({ success: false, message: 'Request body contains invalid JSON' });
    return;
  }

  if (typeof err?.status === 'number' && err.status >= 400 && err.status < 500) {
    res.status(err.status).json({ success: false, message: 'Invalid request' });
    return;
  }

  if (err?.code === '23505') {
    res.status(409).json({ success: false, message: 'Resource already exists' });
    return;
  }
  if (err?.code === '23514' || err?.code === '22003' || err?.code === '22P02') {
    res.status(400).json({ success: false, message: 'Invalid input' });
    return;
  }

  console.error('Unhandled error:', err);
  res.status(500).json({ success: false, message: 'Internal server error' });
};
