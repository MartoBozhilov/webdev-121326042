// Runs the real migrations and repositories against Postgres. Skipped unless TEST_DATABASE_URL
// points at a database that may be wiped (CI has none, so CI skips it; run it in your codespace).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import pg from 'pg';
import { migrate } from '../scripts/migrate.js';
import { makeBookingsRepo } from '../src/data/bookingsRepo.js';
import { makeLabsRepo } from '../src/data/labsRepo.js';
import { makeOauthRepo, makeSessionsRepo, makeUsersRepo } from '../src/data/usersRepo.js';

const url = process.env.TEST_DATABASE_URL;
const skip = url ? false : 'set TEST_DATABASE_URL to run the database tests';
let pool;

before(async () => {
  if (!url) return;
  pool = new pg.Pool({ connectionString: url });
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(pool, () => {});
});
after(async () => pool?.end());

test('migrations run once each, in number order', { skip }, async () => {
  const { rows } = await pool.query('SELECT name FROM schema_migrations ORDER BY name');
  assert.deepEqual(rows.map((r) => r.name), ['001_users.sql', '002_oauth_accounts.sql', '003_labs_and_equipment.sql', '004_bookings.sql', '005_sessions.sql']);
  await migrate(pool, () => assert.fail('nothing should run twice'));
});

test('AC-6 the database itself refuses an overlapping active booking', { skip }, async () => {
  const users = makeUsersRepo(pool);
  const labs = makeLabsRepo(pool);
  const bookings = makeBookingsRepo(pool);
  const user = await users.create({ email: 'db@example.com', passwordHash: 'h', displayName: 'Db' });
  const lab = await labs.create({ name: 'DB Lab', building: 'B', room: '1', capacity: 10, description: '', equipment: [{ name: 'PC', quantity: 10 }], createdBy: user.id });
  const at = (h) => new Date(`2026-12-15T${h}:00:00Z`);
  const first = await bookings.create({ labId: lab.id, userId: user.id, startsAt: at('08'), endsAt: at('10'), purpose: '' });
  await assert.rejects(bookings.create({ labId: lab.id, userId: user.id, startsAt: at('09'), endsAt: at('11'), purpose: '' }), { code: 'CONFLICT' });
  await bookings.setStatus(first.id, 'cancelled');
  await bookings.create({ labId: lab.id, userId: user.id, startsAt: at('09'), endsAt: at('11'), purpose: '' });
  assert.equal((await bookings.overlapping(lab.id, at('08'), at('12'))).length, 1);
  assert.equal((await bookings.listByUser(user.id, at('00')))[0].labName, 'DB Lab');
  assert.equal((await bookings.findById(first.id)).status, 'cancelled');
});

test('labs repository filters by equipment (many-to-many) and seats, and rewrites equipment on change', { skip }, async () => {
  const labs = makeLabsRepo(pool);
  const lab = await labs.create({ name: 'Filter Lab', building: 'B', room: '2', capacity: 25, description: '', equipment: [{ name: 'MATLAB', quantity: 25 }, { name: 'PC', quantity: 25 }], createdBy: null });
  assert.deepEqual((await labs.list({ equipment: ['matlab', 'PC'], minCapacity: 20 })).map((l) => l.name), ['Filter Lab']);
  assert.deepEqual(await labs.list({ equipment: ['Laser'] }), []);
  const changed = await labs.update(lab.id, { name: 'Filter Lab', building: 'B', room: '2', capacity: 25, description: 'x', equipment: [{ name: 'Laser', quantity: 1 }] });
  assert.deepEqual(changed.equipment, [{ name: 'Laser', quantity: 1 }]);
  assert.ok((await labs.listEquipmentNames()).includes('Laser'));
  assert.deepEqual(await labs.findByName('filter lab'), { id: lab.id });
  await labs.remove(lab.id);
  assert.equal(await labs.findById(lab.id), null);
});

test('users, Google identities and MCP session tokens round-trip', { skip }, async () => {
  const users = makeUsersRepo(pool);
  const user = await users.create({ email: 'Token@Example.com', passwordHash: null, displayName: 'T' });
  assert.equal((await users.findByEmail('token@example.com')).id, user.id);
  await makeOauthRepo(pool).create({ userId: user.id, provider: 'google', providerUserId: 's-1', email: 'token@example.com' });
  assert.deepEqual(await makeOauthRepo(pool).find('google', 's-1'), { userId: user.id });
  const sessions = makeSessionsRepo(pool);
  await sessions.create('sid-1', user.id, new Date(Date.now() + 60000));
  assert.equal(await sessions.findUserId('sid-1'), user.id);
  await sessions.create('sid-old', user.id, new Date(Date.now() - 60000));
  assert.equal(await sessions.findUserId('sid-old'), null);
});
