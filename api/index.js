// Vercel entry point: the whole Express API runs as one serverless function.
import { createApp } from '../server/src/app.js';
import { connectDatabase } from '../server/src/db.js';
import { assertConfig, config } from '../server/src/config.js';

assertConfig();

// One connection per warm instance: Mongoose keeps it open between requests.
let app = null;
let databaseError = null;
const boot = (async () => {
  try {
    await connectDatabase(config.mongoUri);
  } catch (error) {
    databaseError = error;
    console.error('[learnxp] MongoDB connection failed:', error.message);
  }
  app = createApp();
})();

export default async function handler(req, res) {
  // vercel.json rewrites /api/<rest> to /api/index?route=<rest>.
  // Express needs the real path back, so restore it before handing the request over.
  const [path, search] = String(req.url || '/').split('?');
  if (path === '/api/index') {
    const params = new URLSearchParams(search || '');
    const rest = params.get('route') || '';
    params.delete('route');
    const tail = params.toString();
    req.url = `/api${rest ? `/${rest}` : ''}${tail ? `?${tail}` : ''}`;
  }

  await boot;
  if (databaseError && !req.url.startsWith('/api/health')) {
    res.statusCode = 503;
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({
      error: { code: 'DB_UNAVAILABLE', message: 'The database is not reachable from this deployment.' },
    }));
    return;
  }
  app(req, res);
}
