import { healthResponseSchema, type HealthResponse } from '@clivora/shared';
import cors from 'cors';
import express, { type ErrorRequestHandler, type Express } from 'express';
import helmet from 'helmet';
import type { Config } from './config';
import { createAuthRouter } from './routes/auth.routes';

export function createApp(config: Config): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || origin === config.webOrigin) {
          callback(null, true);
          return;
        }

        callback(null, false);
      },
    }),
  );
  app.use(express.json({ limit: '100kb' }));

  app.use('/auth/login', (req, res, next) => {
    console.info('[proxy-diagnostic]', {
      ip: req.ip,
      remoteAddress: req.socket.remoteAddress,
      xForwardedFor: req.get('x-forwarded-for'),
      cfRay: req.get('cf-ray'),
      cfConnectingIp: req.get('cf-connecting-ip'),
    });

    next();
  });
  app.use('/auth', createAuthRouter(config));
  app.get('/health', (_req, res) => {
    const body: HealthResponse = healthResponseSchema.parse({
      status: 'ok',
      service: 'clivora-api',
      version: config.version,
      time: new Date().toISOString(),
    });
    res.json(body);
  });

  app.use((_req, res) => {
    res.status(404).json({ error: 'not_found' });
  });

  const onError: ErrorRequestHandler = (err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: 'internal_error' });
  };
  app.use(onError);

  return app;
}
