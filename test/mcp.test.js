// The MCP server: the protocol handler, and the project tools going through the same services.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeHandler } from '../mcp-server/protocol.js';
import { allTools } from '../mcp-server/tools.js';
import { makeWorld, sofia } from './fakes/world.js';

async function server(actor = 'maria') {
  const w = await makeWorld();
  const replies = [];
  const tools = allTools(async () => ({ services: w.services, user: w[actor] }));
  const { handle } = makeHandler({ name: 'test', version: '0', tools, send: (m) => replies.push(m) });
  let id = 0;
  const call = async (name, args) => {
    await handle({ jsonrpc: '2.0', id: ++id, method: 'tools/call', params: { name, arguments: args } });
    return replies.at(-1);
  };
  return { w, handle, replies, call };
}

test('tools/list offers the Exercise 1 tools and five project tools, each with a real description', async () => {
  const { handle, replies } = await server();
  await handle({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
  const tools = replies[0].result.tools;
  assert.deepEqual(tools.map((t) => t.name), ['find_lecture', 'search_lectures', 'list_labs', 'find_free_slots', 'create_booking', 'list_my_bookings', 'cancel_booking']);
  for (const tool of tools) assert.ok(tool.description.length >= 20, tool.name);
});

test('AC-13 cancel_booking on another member\'s booking is a tool error, and the booking stays active', async () => {
  const { w, call } = await server('georgi');
  const booking = await w.services.bookingService.create(w.maria, { labId: w.big.id, startsAt: sofia('2026-12-15', '10:00'), endsAt: sofia('2026-12-15', '11:00') });
  const reply = await call('cancel_booking', { bookingId: booking.id });
  assert.deepEqual(reply.result, { content: [{ type: 'text', text: 'You can only cancel your own bookings.' }], isError: true });
  assert.equal(w.db.bookings[0].status, 'active');
});

test('the project tools book, list and cancel as the token\'s member', async () => {
  const { w, call } = await server();
  const labs = JSON.parse((await call('list_labs', { equipment: ['MATLAB'] })).result.content[0].text);
  assert.deepEqual(labs.map((l) => l.name), ['Computer Lab 1']);
  const slots = JSON.parse((await call('find_free_slots', { labId: w.big.id, date: '2026-12-15' })).result.content[0].text);
  assert.equal(slots.slots[0].time, '08:00–09:00');
  const created = await call('create_booking', { labId: w.big.id, startsAt: '2026-12-15T10:00:00+02:00', endsAt: '2026-12-15T11:00:00+02:00' });
  const booking = JSON.parse(created.result.content[0].text);
  assert.equal(booking.userId, w.maria.id);
  const mine = JSON.parse((await call('list_my_bookings', {})).result.content[0].text);
  assert.equal(mine.length, 1);
  assert.equal((await call('cancel_booking', { bookingId: booking.id })).result.content[0].text, `Booking ${booking.id} is cancelled.`);
});

test('a refused booking over MCP carries the same sentence as over HTTP', async () => {
  const { w, call } = await server();
  const reply = await call('create_booking', { labId: w.big.id, startsAt: '2026-12-15T12:00:00+02:00', endsAt: '2026-12-15T10:00:00+02:00' });
  assert.equal(reply.result.isError, true);
  assert.equal(reply.result.content[0].text, 'A booking must end after it starts.');
});

test('the Exercise 1 tools read lectures.json', async () => {
  const { call } = await server();
  assert.match((await call('find_lecture', { number: 2 })).result.content[0].text, /^Lecture 2: /);
  assert.equal((await call('find_lecture', { number: 99 })).result.isError, true);
  assert.match((await call('search_lectures', { word: 'mcp' })).result.content[0].text, /Lecture 2/);
  assert.equal((await call('search_lectures', { word: 'zzzz' })).result.content[0].text, 'No lecture mentions "zzzz".');
  assert.equal((await call('search_lectures', { word: 'x' })).result.isError, true);
});

test('the protocol answers initialize, ping, notifications, unknown tools and unknown methods correctly', async () => {
  const { handle, replies } = await server();
  await handle({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } });
  assert.equal(replies[0].result.protocolVersion, '2025-06-18');
  assert.ok(replies[0].result.capabilities.tools);
  await handle({ jsonrpc: '2.0', id: 2, method: 'initialize' });
  assert.equal(replies[1].result.protocolVersion, '2025-11-25');
  await handle({ jsonrpc: '2.0', method: 'notifications/initialized' });
  assert.equal(replies.length, 2, 'a notification gets no reply');
  await handle({ jsonrpc: '2.0', id: 3, method: 'ping' });
  assert.deepEqual(replies[2].result, {});
  await handle({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'nope' } });
  assert.equal(replies[3].error.code, -32602);
  await handle({ jsonrpc: '2.0', id: 5, method: 'nonsense' });
  assert.equal(replies[4].error.code, -32601);
});
