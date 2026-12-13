// The model client is tested with a fake fetch: no test ever calls the real provider.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildPrompt, makeGeminiClient } from '../src/model/geminiClient.js';

const INPUT = { text: 'room for 20', labs: [{ id: 1, name: 'Lab', capacity: 30, equipment: ['PC'] }], today: '2026-12-14', timeZone: 'Europe/Sofia', openHour: 8, closeHour: 20 };
const answer = (body, status = 200) => async () => new Response(JSON.stringify(body), { status });
const modelSays = (value) => answer({ candidates: [{ content: { parts: [{ text: JSON.stringify(value) }] } }] });

test('without a key the client fails fast with NO_KEY and calls nothing', async () => {
  let called = false;
  const client = makeGeminiClient({ apiKey: '', fetchImpl: async () => { called = true; } });
  assert.equal(client.available, false);
  await assert.rejects(client.suggestBooking(INPUT), { code: 'NO_KEY' });
  assert.equal(called, false);
});

test('a good answer is parsed from the JSON the model returns, with the key in a header and a timeout', async () => {
  let request;
  const client = makeGeminiClient({ apiKey: 'test-key', model: 'gemini-test', fetchImpl: async (url, init) => { request = { url, init }; return modelSays({ labId: 1 })(); } });
  assert.deepEqual(await client.suggestBooking(INPUT), { labId: 1 });
  assert.match(request.url, /models\/gemini-test:generateContent$/);
  assert.equal(request.init.headers['x-goog-api-key'], 'test-key');
  assert.ok(request.init.signal instanceof AbortSignal);
  assert.ok(!request.url.includes('test-key'), 'the key is never in the URL');
});

test('a timeout, a network failure, a 429 and garbage each become a ModelError', async () => {
  const timeout = makeGeminiClient({ apiKey: 'k', fetchImpl: async () => { throw new DOMException('slow', 'TimeoutError'); } });
  await assert.rejects(timeout.suggestBooking(INPUT), { code: 'TIMEOUT' });
  const offline = makeGeminiClient({ apiKey: 'k', fetchImpl: async () => { throw new TypeError('fetch failed'); } });
  await assert.rejects(offline.suggestBooking(INPUT), { code: 'NETWORK' });
  const limited = makeGeminiClient({ apiKey: 'k', fetchImpl: answer({ error: 'quota' }, 429) });
  await assert.rejects(limited.suggestBooking(INPUT), { code: 'HTTP_429' });
  const garbage = makeGeminiClient({ apiKey: 'k', fetchImpl: answer({ candidates: [] }) });
  await assert.rejects(garbage.suggestBooking(INPUT), { code: 'BAD_OUTPUT' });
});

test('a real timeout aborts a provider that never answers', async () => {
  const hanging = (url, init) => new Promise((resolve, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason)));
  const client = makeGeminiClient({ apiKey: 'k', timeoutMs: 20, fetchImpl: hanging });
  const keepAlive = setTimeout(() => {}, 1000); // AbortSignal.timeout does not hold the process open by itself
  await assert.rejects(client.suggestBooking(INPUT), { code: 'TIMEOUT' });
  clearTimeout(keepAlive);
});

test('the prompt holds the request, the catalogue and the opening hours', () => {
  const prompt = buildPrompt(INPUT);
  assert.match(prompt, /room for 20/);
  assert.match(prompt, /"name":"Lab"/);
  assert.match(prompt, /open 8:00 and close 20:00/);
});
