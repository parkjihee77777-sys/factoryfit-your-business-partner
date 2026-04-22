import { logger } from '../utils/logger.js';
import { config } from '../config/index.js';

export function requireInternalKey(req, res, next) {
  if (!config.internalApiKey) return next();
  const key = req.header('x-internal-key') || req.query.key;
  if (key !== config.internalApiKey) {
    return res.status(401).json({ ok: false, error: 'unauthorized' });
  }
  next();
}

export function errorHandler(err, req, res, _next) {
  logger.error(`[${req.method} ${req.path}]`, err);
  const status = err.status || 500;
  res.status(status).json({
    ok: false,
    error: err.message || 'internal_error',
    ...(config.env !== 'production' ? { stack: err.stack } : {})
  });
}
