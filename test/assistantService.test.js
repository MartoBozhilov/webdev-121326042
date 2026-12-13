import assert from 'node:assert/strict';
import { test } from 'node:test';
import { noKey, rateLimited, timedOut } from './fakes/fakeModelClient.js';
import { makeWorld, sofia } from './fakes/world.js';

const REQUEST = { text: 'Room for 20 students with MATLAB on Tuesday afternoon for 2 hours' };
const good = (w, extra = {}) => ({ labId: w.big.id, date: '2026-12-15', startTime: '14:00', durationMinutes: 120, reason: ' Big enough and has MATLAB. ', ...extra });

test('AC-10 a valid model suggestion is returned as an AI suggestion with its lab and slot', async () => {
  let w;
  w = await makeWorld({ model: () => good(w) });
  const s = await w.services.assistantService.suggest(w.maria, REQUEST);
  assert.equal(s.source, 'model');
  assert.deepEqual(s.lab, { id: w.big.id, name: 'Computer Lab 1', capacity: 30 });
  assert.deepEqual([s.startsAt, s.endsAt], [sofia('2026-12-15', '14:00'), sofia('2026-12-15', '16:00')]);
  assert.equal(s.reason, 'Big enough and has MATLAB.');
});

test('the model receives the request and the lab catalogue, and nothing about who is asking', async () => {
  let w;
  w = await makeWorld({ model: () => good(w) });
  await w.services.assistantService.suggest(w.maria, REQUEST);
  const sent = JSON.stringify(w.modelClient.calls[0]);
  assert.ok(sent.includes('MATLAB') && sent.includes('Computer Lab 1'));
  assert.ok(!sent.includes('maria') && !sent.includes(String(w.maria.email)), 'no e-mail or name leaves the app');
  assert.equal(w.modelClient.calls[0].today, '2026-12-14');
});

test('AC-11 with no key, a timeout or a 429 the member still gets a rule-based suggestion', async () => {
  for (const [failure, notice] of [[noKey(), /not set up/], [timedOut(), /did not answer/], [rateLimited(), /did not answer/]]) {
    const w = await makeWorld({ model: failure });
    const s = await w.services.assistantService.suggest(w.maria, REQUEST);
    assert.equal(s.source, 'rules');
    assert.match(s.notice, notice);
    assert.equal(s.lab.name, 'Computer Lab 1');
    assert.deepEqual([s.startsAt, s.endsAt], [sofia('2026-12-15', '13:00'), sofia('2026-12-15', '15:00')]);
    assert.equal(s.reason, 'Computer Lab 1 seats 30 and has MATLAB.');
  }
});

test('AC-12 a suggestion of a lab that does not exist, or of a taken slot, is thrown away for the fallback', async () => {
  let w;
  w = await makeWorld({ model: () => good(w, { labId: 999 }) });
  let s = await w.services.assistantService.suggest(w.maria, REQUEST);
  assert.equal(s.source, 'rules');
  assert.match(s.notice, /did not match a real free slot/);

  w = await makeWorld({ model: () => good(w) });
  await w.services.bookingService.create(w.georgi, { labId: w.big.id, startsAt: sofia('2026-12-15', '13:00'), endsAt: sofia('2026-12-15', '17:00') });
  s = await w.services.assistantService.suggest(w.maria, REQUEST);
  assert.equal(s.source, 'rules');
  assert.deepEqual(s.startsAt, sofia('2026-12-15', '17:00'), 'the fallback skips the taken hours');
});

test('every malformed field of a model answer sends the member to the fallback', async () => {
  const bad = [
    null, 'a string',
    { date: 'tomorrow' }, { startTime: '2pm' }, { durationMinutes: 15 }, { durationMinutes: 600 }, { durationMinutes: '60' },
    { labId: 'small' }, { startTime: '07:00' },
  ];
  for (const change of bad) {
    let w;
    w = await makeWorld({ model: () => (change && typeof change === 'object' ? good(w, change) : change) });
    const s = await w.services.assistantService.suggest(w.maria, REQUEST);
    assert.equal(s.source, 'rules', JSON.stringify(change));
  }
});

test('a model suggestion that ignores the seats or the equipment asked for is refused', async () => {
  let w;
  w = await makeWorld({ model: () => good(w, { labId: w.small.id }) });
  assert.equal((await w.services.assistantService.suggest(w.maria, REQUEST)).source, 'rules');
  w = await makeWorld({ model: () => good(w, { labId: w.small.id }) });
  assert.equal((await w.services.assistantService.suggest(w.maria, { text: 'any room with MATLAB tomorrow' })).source, 'rules');
});

test('a model answer without a reason gets a plain one', async () => {
  let w;
  w = await makeWorld({ model: () => good(w, { reason: undefined }) });
  assert.equal((await w.services.assistantService.suggest(w.maria, REQUEST)).reason, 'Matches your request.');
});

test('the fallback looks ahead up to a week and says so when nothing fits', async () => {
  const w = await makeWorld();
  const s = await w.services.assistantService.suggest(w.maria, { text: 'a room for 25 people today at 19 for 3 hours' });
  assert.equal(s.source, 'rules');
  assert.deepEqual(s.startsAt, sofia('2026-12-15', '08:00'), 'too late today, so the first hour tomorrow');
  const none = await w.services.assistantService.suggest(w.maria, { text: 'room for 200 students tomorrow' });
  assert.deepEqual(none, { source: 'none', notice: 'The AI assistant is not set up here, so this suggestion comes from simple rules.',
    message: 'No lab matches all of that in the next 7 days. Try fewer requirements.' });
});

test('the fallback starts no earlier than opening time', async () => {
  const w = await makeWorld();
  const s = await w.services.assistantService.suggest(w.maria, { text: 'room tomorrow at 6' });
  assert.deepEqual(s.startsAt, sofia('2026-12-15', '08:00'));
});

test('the assistant needs a signed-in member, a real request and at least one lab', async () => {
  const w = await makeWorld();
  const assistant = w.services.assistantService;
  await assert.rejects(assistant.suggest(null, REQUEST), { code: 'UNAUTHENTICATED' });
  await assert.rejects(assistant.suggest(w.maria, { text: 'hi' }), { message: 'Your request must be at least 3 characters long.' });
  await assert.rejects(assistant.suggest(w.maria, undefined), { message: 'Your request is required.' });
  w.db.labs.length = 0;
  assert.deepEqual(await assistant.suggest(w.maria, REQUEST), { source: 'none', message: 'There are no labs to suggest yet.' });
});
