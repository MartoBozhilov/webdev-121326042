import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildAuthUrl, decodeIdToken, exchangeCode, googleConfigured } from '../src/auth/googleOAuth.js';
import { readConfig } from '../src/config.js';
import { parseRequest } from '../src/lib/requestParser.js';
import { addDays, clock, isIsoDate, localParts, zonedInstant } from '../src/lib/time.js';

const TZ = 'Europe/Sofia';

test('time helpers convert between Sofia wall-clock time and instants, across summer time', () => {
  assert.equal(zonedInstant('2026-12-15', 10, 0, TZ).toISOString(), '2026-12-15T08:00:00.000Z');
  assert.equal(zonedInstant('2026-07-15', 10, 30, TZ).toISOString(), '2026-07-15T07:30:00.000Z');
  assert.equal(clock(new Date('2026-12-15T08:05:00Z'), TZ), '10:05');
  assert.deepEqual(localParts(new Date('2026-12-14T23:30:00Z'), TZ).date, '2026-12-15');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(isIsoDate('2026-02-28'), true);
  assert.equal(isIsoDate('2026-02-30'), false);
  assert.equal(isIsoDate(20261215), false);
});

const context = { equipmentNames: ['MATLAB', 'PC', '3D printer'], today: '2026-12-14', todayWeekday: 'Mon' };

test('the request parser reads seats, equipment, day, hour and length in English', () => {
  assert.deepEqual(parseRequest('Room for 25 students with MATLAB on Thursday afternoon for 2 hours', context),
    { seats: 25, equipment: ['MATLAB'], date: '2026-12-17', hour: 13, durationHours: 2 });
  assert.deepEqual(parseRequest('a 3d printer today at 15', context),
    { seats: null, equipment: ['3D printer'], date: '2026-12-14', hour: 15, durationHours: 1 });
  assert.equal(parseRequest('something in the morning', context).hour, 9);
  assert.equal(parseRequest('something in the evening', context).hour, 17);
  assert.equal(parseRequest('something', context).date, '2026-12-15', 'no day given means tomorrow');
  assert.equal(parseRequest('on monday', context).date, '2026-12-14');
  assert.equal(parseRequest('for 12 hours', context).durationHours, 1, 'over 8 hours is ignored');
});

test('the request parser reads Bulgarian too', () => {
  assert.deepEqual(parseRequest('Зала за 20 студенти с PC утре от 10 за 3 часа', context),
    { seats: 20, equipment: ['PC'], date: '2026-12-15', hour: 10, durationHours: 3 });
  assert.equal(parseRequest('в петък следобед', context).date, '2026-12-18');
  assert.equal(parseRequest('днес вечер', context).date, '2026-12-14');
});

test('config reads the environment with safe defaults', () => {
  const config = readConfig({});
  assert.equal(config.port, 3000);
  assert.equal(config.timeZone, 'Europe/Sofia');
  assert.equal(config.modelName, 'gemini-2.5-flash-lite');
  assert.equal(readConfig({ PUBLIC_BASE_URL: 'https://x.onrender.com/', NODE_ENV: 'production' }).publicBaseUrl, 'https://x.onrender.com');
});

const idToken = (claims) => `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.s`;

test('Google OAuth builds the consent URL and reads the verified e-mail from the ID token', async () => {
  assert.equal(googleConfigured({ googleClientId: 'a', googleClientSecret: '' }), false);
  const url = new URL(buildAuthUrl({ clientId: 'cid', redirectUri: 'https://app/cb', state: 's1' }));
  assert.equal(url.searchParams.get('state'), 's1');
  assert.equal(url.searchParams.get('scope'), 'openid email profile');
  assert.deepEqual(decodeIdToken(idToken({ sub: '1' })), { sub: '1' });

  const ok = async () => new Response(JSON.stringify({ id_token: idToken({ aud: 'cid', sub: '42', email: 'a@b.cd', email_verified: true, name: 'A' }) }));
  assert.deepEqual(await exchangeCode({ code: 'c', clientId: 'cid', clientSecret: 's', redirectUri: 'r', fetchImpl: ok }),
    { sub: '42', email: 'a@b.cd', emailVerified: true, name: 'A' });
  const otherClient = async () => new Response(JSON.stringify({ id_token: idToken({ aud: 'other' }) }));
  await assert.rejects(exchangeCode({ code: 'c', clientId: 'cid', clientSecret: 's', redirectUri: 'r', fetchImpl: otherClient }), /another client/);
  const refused = async () => new Response('{}', { status: 400 });
  await assert.rejects(exchangeCode({ code: 'c', clientId: 'cid', clientSecret: 's', redirectUri: 'r', fetchImpl: refused }), /failed with 400/);
});
