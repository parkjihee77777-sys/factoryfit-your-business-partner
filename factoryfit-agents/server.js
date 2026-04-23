import express from 'express';
import { config } from './src/config/index.js';
import { initFirebase } from './src/config/firebase.js';
import { errorHandler } from './src/middleware/errorHandler.js';
import { logger } from './src/utils/logger.js';
import agentsRouter from './src/routes/agents.js';
import webhooksRouter from './src/routes/webhooks.js';
import oauthRouter from './src/routes/oauth.js';

initFirebase();

const app = express();

// ---- CORS ----
const DEFAULT_ALLOWED_ORIGINS = [
  'http://localhost:3000',
  'http://localhost:5173',
  'https://www.factoryfit.co.kr',
  'https://factoryfit.co.kr'
];
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);
const allowedOrigins = ALLOWED_ORIGINS.length > 0 ? ALLOWED_ORIGINS : DEFAULT_ALLOWED_ORIGINS;

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader(
      'Access-Control-Allow-Methods',
      'GET,HEAD,POST,PUT,PATCH,DELETE,OPTIONS'
    );
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, X-Internal-Key, x-internal-key'
    );
    res.setHeader('Access-Control-Max-Age', '86400');
  }
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});

app.use(express.json({ limit: '1mb' }));

app.get('/', (_req, res) => res.json({ ok: true, service: 'factoryfit-agents' }));
app.get('/healthz', (_req, res) => res.json({ ok: true }));

app.use('/agent', agentsRouter);
app.use('/webhooks', webhooksRouter);
app.use('/oauth', oauthRouter);

app.use(errorHandler);

app.listen(config.port, () => {
  logger.info(`factoryfit-agents listening on :${config.port} (${config.env})`);
  logger.info(`CORS allowed origins: ${allowedOrigins.join(', ')}`);
});
