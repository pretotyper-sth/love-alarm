import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import { verifySession } from './session.js';

export function trafficIdentity(req) {
  const userId = verifySession(req.headers.authorization?.replace(/^Bearer /, ''));
  return userId ? `account:${userId}` : `ip:${ipKeyGenerator(req.ip)}`;
}

export function createTrafficProtection() {
  const limiter = (limit, keyGenerator = trafficIdentity) => rateLimit({
    windowMs: 60_000,
    limit,
    keyGenerator,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: '요청이 많아요. 잠시 후 다시 시도해 주세요.', code: 'RATE_LIMITED' },
  });
  const ipKey = req => ipKeyGenerator(req.ip);
  // shortcut: counters are per process; use a shared store when scaling to multiple instances.
  const events = limiter(120, ipKey);
  const login = limiter(120, ipKey);
  const count = limiter(300, ipKey);
  const reads = limiter(req => trafficIdentity(req).startsWith('account:') ? 240 : 600);
  const writes = limiter(req => trafficIdentity(req).startsWith('account:') ? 120 : 300);
  return (req, res, next) => {
    const path = req.path.toLowerCase().replace(/\/+$/, '');
    if (req.method === 'OPTIONS' || !path.startsWith('/api/')) return next();
    // Provider callbacks and admin telemetry are not user actions.
    if (path === '/api/auth/disconnect' || ((path === '/api/events' || path.startsWith('/api/events/')) && req.method !== 'POST')) return next();
    if (path === '/api/events') return events(req, res, next);
    if (['/api/auth/login', '/api/auth/toss-login'].includes(path)) return login(req, res, next);
    if (req.method === 'GET' && path === '/api/alarms/count') return count(req, res, next);
    return (req.method === 'GET' ? reads : writes)(req, res, next);
  };
}
