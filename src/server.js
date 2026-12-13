// Starts the real server: Postgres pool, session store, Google config, services, app.
import connectPg from 'connect-pg-simple';
import session from 'express-session';
import { buildAuthUrl, exchangeCode, googleConfigured } from './auth/googleOAuth.js';
import { readConfig } from './config.js';
import { buildServices } from './container.js';
import { getPool } from './data/db.js';
import { makeApp } from './app.js';

const config = readConfig();
const pool = getPool();
const PgStore = connectPg(session);
const redirectUri = `${config.publicBaseUrl}/api/auth/google/callback`;

const google = {
  enabled: googleConfigured(config),
  authUrl: (state) => buildAuthUrl({ clientId: config.googleClientId, redirectUri, state }),
  exchange: (code) => exchangeCode({ code, clientId: config.googleClientId, clientSecret: config.googleClientSecret, redirectUri }),
};

const app = makeApp({
  services: buildServices({ pool, config }),
  sessionStore: new PgStore({ pool, tableName: 'session' }),
  google,
  sessionSecret: config.sessionSecret,
  secureCookies: config.production,
});

app.listen(config.port, () => {
  console.log(`Lab booking listening on ${config.port} (Google sign-in ${google.enabled ? 'on' : 'off'}, assistant model ${config.modelApiKey ? 'on' : 'off: rule-based fallback only'})`);
});
