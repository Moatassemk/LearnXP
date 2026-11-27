import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { config, limits } from './config.js';
import authRoutes from './routes/auth.js';
import courseRoutes from './routes/courses.js';
import meRoutes from './routes/me.js';
import leaderboardRoutes from './routes/leaderboard.js';
import reviewRoutes from './routes/reviews.js';
import { originGuard } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './lib/errors.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false, crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({
    origin: (origin, callback) => callback(null, !origin || config.clientOrigins.includes(origin)),
    credentials: true,
  }));
  app.use(express.json({ limit: limits.bodyLimit }));
  app.use(cookieParser());
  app.use(originGuard);

  app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'learnxp-api', time: new Date().toISOString() }));
  app.use('/api/auth', authRoutes);
  app.use('/api', courseRoutes);
  app.use('/api/me', meRoutes);
  app.use('/api', leaderboardRoutes);
  app.use('/api', reviewRoutes);
  app.use('/api', notFoundHandler);

  // In production the built React app is served from the same origin, which keeps the session cookie first-party.
  const dist = config.staticDir ? path.resolve(config.staticDir) : path.resolve(process.cwd(), 'dist');
  const indexFile = path.join(dist, 'index.html');
  if (fs.existsSync(indexFile)) {
    app.use(express.static(dist, { index: false, maxAge: '1h', setHeaders: (res, file) => {
      if (file.endsWith('index.html')) res.setHeader('Cache-Control', 'no-store');
    } }));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
      res.sendFile(indexFile);
    });
  }

  app.use(errorHandler);
  return app;
}
