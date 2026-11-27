import { assertConfig, config } from './config.js';
import { connectDatabase, disconnectDatabase } from './db.js';
import { createApp } from './app.js';

assertConfig();

const host = process.env.HOST || '127.0.0.1';

try {
  await connectDatabase(config.mongoUri);
  console.log(`[learnxp] MongoDB connected (${config.mongoUri.replace(/\/\/[^@]*@/, '//***@')})`);
} catch (error) {
  console.error('[learnxp] Could not reach MongoDB. Is it running? Configure MONGO_URI in server/.env');
  console.error(`[learnxp] ${error.message}`);
  process.exit(1);
}

const server = createApp().listen(config.port, host, () => {
  console.log(`[learnxp] API listening on http://${host}:${config.port}`);
});

const shutdown = async (signal) => {
  console.log(`[learnxp] ${signal} received, shutting down…`);
  server.close(async () => {
    await disconnectDatabase();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 8000).unref();
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
