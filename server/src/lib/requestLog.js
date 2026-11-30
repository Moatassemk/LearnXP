import { config } from '../config.js';

// One line per request is enough to spot slow endpoints and error bursts without shipping a logging dependency.
export function requestLog(req, res, next) {
  if (config.isTest) return next();
  const started = process.hrtime.bigint();
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - started) / 1e6;
    const line = JSON.stringify({
      level: res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
      method: req.method,
      path: req.originalUrl.split('?')[0],
      status: res.statusCode,
      ms: Math.round(ms),
    });
    if (res.statusCode >= 500) console.error(line); else console.log(line);
  });
  next();
}
