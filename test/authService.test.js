import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeWorld } from './fakes/world.js';

test('AC-1 a visitor who registers gets an account whose password is stored only as a hash', async () => {
  const w = await makeWorld();
  const user = await w.services.authService.register({ email: 'New@Example.com', password: 'long enough', displayName: 'Nina' });
  assert.deepEqual(user, { id: user.id, email: 'new@example.com', displayName: 'Nina', role: 'member' });
  const row = w.db.users.find((u) => u.id === user.id);
  assert.equal(row.passwordHash, 'hashed:long enough');
  assert.ok(!Object.values(row).includes('long enough'), 'the plain password is never stored');
});

test('register uses the part of the e-mail before @ when no name is given', async () => {
  const w = await makeWorld();
  const user = await w.services.authService.register({ email: 'ivan@example.com', password: '12345678' });
  assert.equal(user.displayName, 'ivan');
});

test('register refuses a taken e-mail, a bad e-mail and a short password', async () => {
  const { services } = await makeWorld();
  await assert.rejects(services.authService.register({ email: 'maria@example.com', password: '12345678' }),
    { code: 'CONFLICT', message: 'An account with this e-mail already exists. Sign in instead.' });
  await assert.rejects(services.authService.register({ email: 'not-an-email', password: '12345678' }), { code: 'VALIDATION' });
  await assert.rejects(services.authService.register({ email: 'a@b.cd', password: 'short' }),
    { message: 'Password must be at least 8 characters long.' });
});

test('AC-2 a sign-in with a wrong password is refused with one readable sentence', async () => {
  const { services } = await makeWorld();
  const wrong = { code: 'UNAUTHENTICATED', message: 'E-mail or password is incorrect.' };
  await assert.rejects(services.authService.login({ email: 'maria@example.com', password: 'nope' }), wrong);
  await assert.rejects(services.authService.login({ email: 'nobody@example.com', password: 'nope' }), wrong);
  await assert.rejects(services.authService.login({}), wrong);
  const user = await services.authService.login({ email: ' maria@example.com ', password: 'maria-pass' });
  assert.equal(user.email, 'maria@example.com');
});

test('a Google-only account cannot sign in with a password', async () => {
  const w = await makeWorld();
  await w.services.authService.signInWithGoogle({ sub: 'g-9', email: 'only@example.com', emailVerified: true, name: 'Only' });
  await assert.rejects(w.services.authService.login({ email: 'only@example.com', password: 'anything' }), { code: 'UNAUTHENTICATED' });
});

test('AC-3 Google sign-in with a verified e-mail of a local account links to that same user', async () => {
  const w = await makeWorld();
  const before = w.db.users.length;
  const user = await w.services.authService.signInWithGoogle({ sub: 'g-1', email: 'maria@example.com', emailVerified: true, name: 'M' });
  assert.equal(user.id, w.maria.id);
  assert.equal(w.db.users.length, before, 'no new users row');
  assert.deepEqual(w.db.oauth, [{ userId: w.maria.id, provider: 'google', providerUserId: 'g-1', email: 'maria@example.com' }]);
  const again = await w.services.authService.signInWithGoogle({ sub: 'g-1', email: 'changed@example.com', emailVerified: true });
  assert.equal(again.id, w.maria.id, 'the linked identity wins, even if the e-mail changed');
});

test('AC-4 Google sign-in with an unverified e-mail of an existing account is refused and not linked', async () => {
  const w = await makeWorld();
  await assert.rejects(
    w.services.authService.signInWithGoogle({ sub: 'g-2', email: 'maria@example.com', emailVerified: false }),
    { code: 'FORBIDDEN', message: 'Google has not verified this e-mail address. Sign in with your password first.' });
  assert.equal(w.db.oauth.length, 0);
});

test('Google sign-in with a new e-mail creates one account with no password', async () => {
  const w = await makeWorld();
  const user = await w.services.authService.signInWithGoogle({ sub: 'g-3', email: 'new@example.com', emailVerified: true });
  assert.equal(user.displayName, 'new');
  assert.equal(w.db.users.find((u) => u.id === user.id).passwordHash, null);
  assert.equal(w.db.oauth[0].userId, user.id);
  const named = await w.services.authService.signInWithGoogle({ sub: 'g-4', email: 'x@example.com', emailVerified: true, name: 'Xena' });
  assert.equal(named.displayName, 'Xena');
});

test('getUser returns the public fields only, or null', async () => {
  const w = await makeWorld();
  assert.deepEqual(await w.services.authService.getUser(w.maria.id), w.maria);
  assert.equal(await w.services.authService.getUser(999), null);
});

test('an MCP token is an ordinary session for a member, and never for an admin', async () => {
  const w = await makeWorld();
  const auth = w.services.authService;
  await assert.rejects(auth.createMcpToken(null), { code: 'UNAUTHENTICATED' });
  await assert.rejects(auth.createMcpToken(w.admin), { code: 'FORBIDDEN' });
  const { token, expiresAt } = await auth.createMcpToken(w.maria);
  assert.equal(token, 'token-1');
  assert.ok(expiresAt > new Date('2027-03-01'));
  assert.deepEqual(await auth.userFromSessionToken(token), w.maria);
});

test('userFromSessionToken refuses a missing, unknown or admin token', async () => {
  const w = await makeWorld();
  const auth = w.services.authService;
  await assert.rejects(auth.userFromSessionToken(''), { code: 'UNAUTHENTICATED', message: /MCP_TOKEN is not set/ });
  await assert.rejects(auth.userFromSessionToken('nope'), { code: 'UNAUTHENTICATED', message: /unknown or has expired/ });
  w.db.sessions.set('admin-session', w.admin.id);
  await assert.rejects(auth.userFromSessionToken('admin-session'), { code: 'FORBIDDEN' });
  w.db.sessions.set('ghost', 999);
  await assert.rejects(auth.userFromSessionToken('ghost'), { code: 'UNAUTHENTICATED' });
});
