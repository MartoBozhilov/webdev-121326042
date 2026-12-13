// The Express app: middleware, the REST API under /api, and the built front end.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import session from 'express-session';
import { assistantRoutes } from './routes/assistant.js';
import { authRoutes } from './routes/auth.js';
import { bookingRoutes } from './routes/bookings.js';
import { errorHandler, loadActor } from './routes/http.js';
import { labRoutes } from './routes/labs.js';

const WEB_DIST = fileURLToPath(new URL('../web/dist/', import.meta.url));

export function makeApp({ services, sessionStore, google, sessionSecret = 'dev-only-secret', secureCookies = false, staticDir = WEB_DIST }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '50kb' }));
  app.use(session({
    name: 'sid', store: sessionStore, secret: sessionSecret, resave: false, saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'lax', secure: secureCookies, maxAge: 7 * 24 * 3600 * 1000 },
  }));
  app.use((req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Referrer-Policy', 'same-origin');
    next();
  });

  app.get('/health', (req, res) => res.json({ ok: true }));
  app.use('/api', loadActor(services.authService));
  app.use('/api/auth', authRoutes({ authService: services.authService, google }));
  app.use('/api/labs', labRoutes(services));
  app.use('/api/bookings', bookingRoutes(services));
  app.use('/api/assistant', assistantRoutes(services));
  app.use('/api', (req, res) => res.status(404).json({ error: 'There is no such API endpoint.' }));

  if (existsSync(staticDir)) {
    app.use(express.static(staticDir, { index: false, maxAge: '1h' }));
    app.get('/{*path}', (req, res) => res.sendFile('index.html', { root: staticDir }));
  }
  app.use(errorHandler);
  return app;
}
