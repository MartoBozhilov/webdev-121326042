// Every setting the app reads from the environment, in one place. See .env.example.
export function readConfig(env = process.env) {
  return {
    port: Number(env.PORT ?? 3000),
    production: env.NODE_ENV === 'production',
    sessionSecret: env.SESSION_SECRET ?? 'dev-only-secret',
    publicBaseUrl: (env.PUBLIC_BASE_URL ?? 'http://localhost:3000').replace(/\/$/, ''),
    googleClientId: env.GOOGLE_CLIENT_ID ?? '',
    googleClientSecret: env.GOOGLE_CLIENT_SECRET ?? '',
    modelApiKey: env.GEMINI_API_KEY ?? '',
    modelName: env.MODEL_NAME || 'gemini-2.5-flash-lite',
    modelTimeoutMs: Number(env.MODEL_TIMEOUT_MS ?? 8000),
    timeZone: env.APP_TIMEZONE || 'Europe/Sofia',
    openHour: Number(env.OPEN_HOUR ?? 8),
    closeHour: Number(env.CLOSE_HOUR ?? 20),
  };
}
