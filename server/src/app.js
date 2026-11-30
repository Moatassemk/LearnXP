import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import mongoose from 'mongoose';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { config, limits } from './config.js';
import authRoutes from './routes/auth.js';
import courseRoutes from './routes/courses.js';
import meRoutes from './routes/me.js';
import leaderboardRoutes from './routes/leaderboard.js';
import reviewRoutes from './routes/reviews.js';
import qaRoutes from './routes/qa.js';
import insightRoutes from './routes/insights.js';
import certificateRoutes from './routes/certificates.js';
import cohortRoutes from './routes/cohorts.js';
import enrollmentRoutes from './routes/enrollments.js';
import notificationRoutes from './routes/notifications.js';
import questionBankRoutes from './routes/questionBanks.js';
import communityRoutes from './routes/community.js';
import reportRoutes from './routes/reports.js';
import chatRoutes from './routes/chat.js';
import adminRoutes from './routes/admin.js';
import aiRoutes from './routes/ai.js';
import billingRoutes, { billingWebhook } from './routes/billing.js';
import { originGuard } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './lib/errors.js';
import { requestLog } from './lib/requestLog.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false, crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({
    origin: (origin, callback) => callback(null, !origin || config.clientOrigins.includes(origin)),
    credentials: true,
  }));
  // Stripe signs the raw request body, so this route must be mounted before the JSON parser.
  app.post('/api/billing/webhook', express.raw({ type: 'application/json' }), billingWebhook);
  app.use(express.json({ limit: limits.bodyLimit }));
  app.use(cookieParser());
  app.use(requestLog);
  app.use(originGuard);

  const health = () => ({
    ok: true,
    service: 'learnxp-api',
    time: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    integrations: {
      email: Boolean(process.env.RESEND_API_KEY),
      ai: Boolean(config.ai.apiKey),
      billing: Boolean(config.billing.stripeKey && config.billing.priceId && config.billing.webhookSecret),
      realtimeChat: 'single-instance',
    },
  });
  app.get('/api/health', (_req, res) => res.json(health()));
  app.get('/api/health/ready', (_req, res) => {
    const body = health();
    if (body.database !== 'connected') return res.status(503).json({ ...body, ok: false });
    res.json(body);
  });
  app.use('/api/auth', authRoutes);
  app.use('/api', courseRoutes);
  app.use('/api/me', meRoutes);
  app.use('/api', leaderboardRoutes);
  app.use('/api', reviewRoutes);
  app.use('/api', qaRoutes);
  app.use('/api/me', insightRoutes);
  app.use('/api', certificateRoutes);
  app.use('/api', cohortRoutes);
  app.use('/api', enrollmentRoutes);
  app.use('/api', notificationRoutes);
  app.use('/api', questionBankRoutes);
  app.use('/api', communityRoutes);
  app.use('/api', reportRoutes);
  app.use('/api', chatRoutes);
  app.use('/api', adminRoutes);
  app.use('/api', aiRoutes);
  app.use('/api', billingRoutes);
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
