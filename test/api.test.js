// The HTTP layer: status codes, readable errors, sessions. Same services, in-memory repositories.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import request from 'supertest';
import { makeApp } from '../src/app.js';
import { makeWorld, sofia } from './fakes/world.js';

const google = {
  enabled: true,
  authUrl: (state) => `https://accounts.example/auth?state=${state}`,
  exchange: async (code) => {
    if (code === 'boom') throw new Error('token exchange failed');
    return { sub: `g-${code}`, email: code === 'unverified' ? 'maria@example.com' : `${code}@example.com`, emailVerified: code !== 'unverified' };
  },
};

async function setup({ googleConfig = google } = {}) {
  const w = await makeWorld();
  const app = makeApp({ services: w.services, google: googleConfig, staticDir: '/nonexistent' });
  return { w, app };
}

async function signedIn(app, email = 'maria@example.com', password = 'maria-pass') {
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email, password }).expect(200);
  return agent;
}

const slot = (lab, from, to) => ({ labId: lab.id, startsAt: sofia('2026-12-15', from).toISOString(), endsAt: sofia('2026-12-15', to).toISOString() });

test('health answers 200 without a session', async () => {
  const { app } = await setup();
  await request(app).get('/health').expect(200, { ok: true });
});

test('AC-1 registering over HTTP starts a session for the new member', async () => {
  const { app, w } = await setup();
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({ email: 'nina@example.com', password: 'long enough' }).expect(201);
  assert.equal(res.body.user.role, 'member');
  const me = await agent.get('/api/auth/me').expect(200);
  assert.equal(me.body.user.email, 'nina@example.com');
  assert.equal(w.db.users.at(-1).passwordHash, 'hashed:long enough');
});

test('AC-2 a wrong password is 401 with a sentence, and no session starts', async () => {
  const { app } = await setup();
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({ email: 'maria@example.com', password: 'wrong' }).expect(401);
  assert.deepEqual(res.body, { error: 'E-mail or password is incorrect.' });
  assert.equal((await agent.get('/api/auth/me')).body.user, null);
});

test('the API refuses callers who are not signed in, and logout ends the session', async () => {
  const { app } = await setup();
  const res = await request(app).get('/api/labs').expect(401);
  assert.deepEqual(res.body, { error: 'Please sign in first.' });
  const agent = await signedIn(app);
  await agent.get('/api/labs').expect(200);
  await agent.post('/api/auth/logout').expect(204);
  await agent.get('/api/labs').expect(401);
});

test('AC-3 Google sign-in with a verified e-mail ends in the same session as the local account', async () => {
  const { app, w } = await setup();
  const agent = request.agent(app);
  const start = await agent.get('/api/auth/google').expect(302);
  const state = new URL(start.headers.location).searchParams.get('state');
  google.exchange = async () => ({ sub: 'g-maria', email: 'maria@example.com', emailVerified: true });
  await agent.get(`/api/auth/google/callback?state=${state}&code=x`).expect(302).expect('location', '/');
  assert.equal((await agent.get('/api/auth/me')).body.user.id, w.maria.id);
  assert.equal(w.db.users.length, 3);
});

test('AC-4 Google sign-in with an unverified e-mail of an existing account is refused over HTTP', async () => {
  const { app, w } = await setup();
  const agent = request.agent(app);
  const start = await agent.get('/api/auth/google');
  const state = new URL(start.headers.location).searchParams.get('state');
  google.exchange = async () => ({ sub: 'g-x', email: 'maria@example.com', emailVerified: false });
  await agent.get(`/api/auth/google/callback?state=${state}&code=x`).expect(302).expect('location', '/signin?error=google_unverified');
  assert.equal(w.db.oauth.length, 0);
});

test('Google sign-in refuses a wrong state, a failed exchange, and a server without Google set up', async () => {
  const { app } = await setup();
  const agent = request.agent(app);
  await agent.get('/api/auth/google/callback?state=forged&code=x').expect(302).expect('location', '/signin?error=google_failed');
  const start = await agent.get('/api/auth/google');
  const state = new URL(start.headers.location).searchParams.get('state');
  google.exchange = async () => { throw new Error('network'); };
  await agent.get(`/api/auth/google/callback?state=${state}&code=x`).expect(302).expect('location', '/signin?error=google_failed');

  const off = await setup({ googleConfig: { enabled: false } });
  await request(off.app).get('/api/auth/google').expect(302).expect('location', '/signin?error=google_unavailable');
  assert.equal((await request(off.app).get('/api/auth/me')).body.googleEnabled, false);
});

test('AC-5 and AC-6 booking over HTTP: 201 for a free slot, 409 with the taken time for an overlap', async () => {
  const { app, w } = await setup();
  const maria = await signedIn(app);
  const created = await maria.post('/api/bookings').send(slot(w.big, '10:00', '12:00')).expect(201);
  assert.equal(created.body.booking.status, 'active');
  const georgi = await signedIn(app, 'georgi@example.com', 'georgi-pass');
  const clash = await georgi.post('/api/bookings').send(slot(w.big, '11:00', '12:00')).expect(409);
  assert.deepEqual(clash.body, { error: 'This lab is already booked from 10:00 to 12:00.' });
  assert.equal(w.db.bookings.length, 1);
  const mine = await maria.get('/api/bookings/mine').expect(200);
  assert.equal(mine.body.bookings.length, 1);
});

test('AC-7 cancelling someone else\'s booking over HTTP is 403 and changes nothing', async () => {
  const { app, w } = await setup();
  const maria = await signedIn(app);
  const { body } = await maria.post('/api/bookings').send(slot(w.big, '10:00', '12:00'));
  const georgi = await signedIn(app, 'georgi@example.com', 'georgi-pass');
  const res = await georgi.delete(`/api/bookings/${body.booking.id}`).expect(403);
  assert.deepEqual(res.body, { error: 'You can only cancel your own bookings.' });
  assert.equal(w.db.bookings[0].status, 'active');
  await maria.delete(`/api/bookings/${body.booking.id}`).expect(200);
});

test('AC-8 a member creating a lab over HTTP gets 403; an admin manages labs', async () => {
  const { app, w } = await setup();
  const maria = await signedIn(app);
  const lab = { name: 'Physics Lab', building: 'B3', room: '301', capacity: 20 };
  await maria.post('/api/labs').send(lab).expect(403);
  assert.equal(w.db.labs.length, 2);
  const admin = await signedIn(app, 'admin@example.com', 'admin-pass');
  const created = await admin.post('/api/labs').send(lab).expect(201);
  await admin.put(`/api/labs/${created.body.lab.id}`).send({ ...lab, capacity: 22 }).expect(200);
  await admin.delete(`/api/labs/${created.body.lab.id}`).expect(204);
});

test('AC-9 a backwards booking over HTTP is 400 with a sentence', async () => {
  const { app, w } = await setup();
  const maria = await signedIn(app);
  const res = await maria.post('/api/bookings').send(slot(w.big, '12:00', '10:00')).expect(400);
  assert.deepEqual(res.body, { error: 'A booking must end after it starts.' });
});

test('labs, equipment, one lab and its slots are readable by a member', async () => {
  const { app, w } = await setup();
  const maria = await signedIn(app);
  assert.equal((await maria.get('/api/labs?equipment=MATLAB&minCapacity=10').expect(200)).body.labs.length, 1);
  assert.deepEqual((await maria.get('/api/labs/equipment').expect(200)).body.equipment, ['3D printer', 'MATLAB', 'PC']);
  assert.equal((await maria.get(`/api/labs/${w.small.id}`).expect(200)).body.lab.name, 'Maker Space');
  await maria.get('/api/labs/999').expect(404, { error: 'This lab does not exist.' });
  assert.equal((await maria.get(`/api/labs/${w.big.id}/slots?date=2026-12-15`).expect(200)).body.slots.length, 12);
});

test('AC-11 the assistant route answers 200 with a fallback when the model is not set up', async () => {
  const { app } = await setup();
  const maria = await signedIn(app);
  const res = await maria.post('/api/assistant/suggest').send({ text: 'room for 10 people tomorrow' }).expect(200);
  assert.equal(res.body.suggestion.source, 'rules');
});

test('a member creates an MCP token; an admin cannot', async () => {
  const { app } = await setup();
  const maria = await signedIn(app);
  assert.equal((await maria.post('/api/auth/mcp-token').expect(201)).body.token, 'token-1');
  const admin = await signedIn(app, 'admin@example.com', 'admin-pass');
  await admin.post('/api/auth/mcp-token').expect(403);
});

test('bad JSON, unknown endpoints and unexpected failures get readable answers', async () => {
  const { app, w } = await setup();
  await request(app).post('/api/auth/login').set('content-type', 'application/json').send('{oops').expect(400, { error: 'The request body is not valid JSON.' });
  await request(app).get('/api/nothing-here').expect(404, { error: 'There is no such API endpoint.' });
  const maria = await signedIn(app);
  w.labsRepo.list = async () => { throw new Error('database is down'); };
  const original = console.error;
  console.error = () => {};
  try {
    const res = await maria.get('/api/labs').expect(500);
    assert.deepEqual(res.body, { error: 'Something went wrong on our side. Please try again in a minute.' });
  } finally {
    console.error = original;
  }
});
