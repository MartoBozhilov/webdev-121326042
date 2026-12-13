// Google sign-in (OpenID Connect, authorization-code flow) with plain fetch.
// Kept out of src/routes/ on purpose: the route only redirects and calls this.
const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';

export function googleConfigured(config) {
  return Boolean(config.googleClientId && config.googleClientSecret);
}

export function buildAuthUrl({ clientId, redirectUri, state }) {
  const params = new URLSearchParams({
    client_id: clientId, redirect_uri: redirectUri, response_type: 'code',
    scope: 'openid email profile', state, prompt: 'select_account',
  });
  return `${AUTH_URL}?${params}`;
}

/** The ID token's claims. It came straight from Google's token endpoint over TLS,
 *  so (as Google's OpenID guide allows) its signature is not re-checked here. */
export function decodeIdToken(idToken) {
  const payload = idToken.split('.')[1];
  return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
}

export async function exchangeCode({ code, clientId, clientSecret, redirectUri, fetchImpl = fetch }) {
  const response = await fetchImpl(TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, grant_type: 'authorization_code' }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`Google token exchange failed with ${response.status}`);
  const { id_token: idToken } = await response.json();
  const claims = decodeIdToken(idToken);
  if (claims.aud !== clientId) throw new Error('The Google ID token was issued for another client');
  return { sub: claims.sub, email: claims.email, emailVerified: claims.email_verified === true, name: claims.name };
}
