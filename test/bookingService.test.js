import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeWorld, sofia } from './fakes/world.js';

const slot = (lab, from, to, date = '2026-12-15') => ({ labId: lab.id, startsAt: sofia(date, from).toISOString(), endsAt: sofia(date, to).toISOString() });

test('AC-5 a member who books a free slot gets one active booking', async () => {
  const w = await makeWorld();
  const booking = await w.services.bookingService.create(w.maria, { ...slot(w.big, '10:00', '12:00'), purpose: ' Lab exercise ' });
  assert.equal(booking.labName, 'Computer Lab 1');
  assert.equal(booking.purpose, 'Lab exercise');
  assert.deepEqual(w.db.bookings.map((b) => [b.userId, b.status]), [[w.maria.id, 'active']]);
});

test('AC-6 a booking that overlaps an active one is refused with the taken time, and nothing is added', async () => {
  const w = await makeWorld();
  const bookings = w.services.bookingService;
  await bookings.create(w.maria, slot(w.big, '10:00', '12:00'));
  await assert.rejects(bookings.create(w.georgi, slot(w.big, '11:00', '13:00')),
    { code: 'CONFLICT', message: 'This lab is already booked from 10:00 to 12:00.' });
  assert.equal(w.db.bookings.length, 1);
  await bookings.create(w.georgi, slot(w.big, '12:00', '13:00'));
  await bookings.create(w.georgi, slot(w.small, '10:00', '12:00'));
  assert.equal(w.db.bookings.length, 3, 'touching slots and other labs are fine');
});

test('a cancelled booking frees its slot', async () => {
  const w = await makeWorld();
  const first = await w.services.bookingService.create(w.maria, slot(w.big, '10:00', '12:00'));
  await w.services.bookingService.cancel(w.maria, first.id);
  await w.services.bookingService.create(w.georgi, slot(w.big, '10:00', '12:00'));
});

test('AC-7 a member who cancels another member\'s booking is refused, and the booking stays active', async () => {
  const w = await makeWorld();
  const booking = await w.services.bookingService.create(w.maria, slot(w.big, '10:00', '12:00'));
  await assert.rejects(w.services.bookingService.cancel(w.georgi, booking.id),
    { code: 'FORBIDDEN', message: 'You can only cancel your own bookings.' });
  assert.equal(w.db.bookings[0].status, 'active');
});

test('the owner and an admin may cancel; a second cancel and a missing booking are readable errors', async () => {
  const w = await makeWorld();
  const bookings = w.services.bookingService;
  const a = await bookings.create(w.maria, slot(w.big, '10:00', '11:00'));
  const b = await bookings.create(w.maria, slot(w.big, '11:00', '12:00'));
  assert.equal((await bookings.cancel(w.maria, a.id)).status, 'cancelled');
  assert.equal((await bookings.cancel(w.admin, String(b.id))).status, 'cancelled');
  await assert.rejects(bookings.cancel(w.maria, a.id), { code: 'CONFLICT', message: 'This booking is already cancelled.' });
  await assert.rejects(bookings.cancel(w.maria, 999), { code: 'NOT_FOUND', message: 'This booking does not exist.' });
  await assert.rejects(bookings.cancel(null, a.id), { code: 'UNAUTHENTICATED' });
});

test('AC-9 a booking that ends before it starts, or starts in the past, is refused with a sentence', async () => {
  const w = await makeWorld();
  const create = (input) => w.services.bookingService.create(w.maria, input);
  await assert.rejects(create(slot(w.big, '12:00', '10:00')), { code: 'VALIDATION', message: 'A booking must end after it starts.' });
  await assert.rejects(create(slot(w.big, '08:00', '09:00', '2026-12-14')), { message: 'A booking cannot start in the past.' });
  assert.equal(w.db.bookings.length, 0);
});

test('a booking must be a real time, inside opening hours, at most 8 hours, for a real lab', async () => {
  const w = await makeWorld();
  const create = (input) => w.services.bookingService.create(w.maria, input);
  await assert.rejects(create({ ...slot(w.big, '10:00', '11:00'), startsAt: 'soon' }), { message: 'Start must be a valid date and time.' });
  await assert.rejects(create({ ...slot(w.big, '10:00', '11:00'), endsAt: 12 }), { message: 'End must be a valid date and time.' });
  await assert.rejects(create(slot(w.big, '07:00', '09:00')), { message: 'Labs can be booked between 08:00 and 20:00.' });
  await assert.rejects(create(slot(w.big, '19:00', '20:30')), { message: 'Labs can be booked between 08:00 and 20:00.' });
  await assert.rejects(create({ labId: w.big.id, startsAt: sofia('2026-12-15', '19:00').toISOString(), endsAt: sofia('2026-12-16', '01:00').toISOString() }),
    { message: 'Labs can be booked between 08:00 and 20:00.' });
  await assert.rejects(create(slot(w.big, '08:00', '17:00')), { message: 'A booking can be at most 8 hours long.' });
  await assert.rejects(create({ ...slot(w.big, '10:00', '11:00'), labId: 999 }), { code: 'NOT_FOUND' });
  await assert.rejects(w.services.bookingService.create(null, slot(w.big, '10:00', '11:00')), { code: 'UNAUTHENTICATED' });
  await create({ ...slot(w.big, '19:00', '20:00'), startsAt: sofia('2026-12-15', '19:00') });
});

test('listMine shows only my upcoming active bookings', async () => {
  const w = await makeWorld();
  const bookings = w.services.bookingService;
  await bookings.create(w.maria, slot(w.big, '10:00', '11:00'));
  const cancelled = await bookings.create(w.maria, slot(w.big, '11:00', '12:00'));
  await bookings.cancel(w.maria, cancelled.id);
  await bookings.create(w.georgi, slot(w.big, '12:00', '13:00'));
  const mine = await bookings.listMine(w.maria);
  assert.deepEqual(mine.map((b) => [b.labName, b.status]), [['Computer Lab 1', 'active']]);
  await assert.rejects(bookings.listMine(null), { code: 'UNAUTHENTICATED' });
});

test('freeSlots lists the opening hours of a day and marks taken and past slots', async () => {
  const w = await makeWorld();
  await w.services.bookingService.create(w.georgi, slot(w.big, '10:00', '12:00', '2026-12-14'));
  const day = await w.services.bookingService.freeSlots(w.big.id, '2026-12-14');
  assert.equal(day.slots.length, 12);
  assert.equal(day.slots[0].label, '08:00–09:00');
  const free = Object.fromEntries(day.slots.map((s) => [s.label.slice(0, 5), s.free]));
  assert.deepEqual([free['08:00'], free['09:00'], free['10:00'], free['11:00'], free['12:00']], [false, true, false, false, true]);
  await assert.rejects(w.services.bookingService.freeSlots(w.big.id, '15.12.2026'), { message: 'Date must look like 2026-12-15.' });
  await assert.rejects(w.services.bookingService.freeSlots(w.big.id, '2026-02-30'), { code: 'VALIDATION' });
  await assert.rejects(w.services.bookingService.freeSlots(999, '2026-12-15'), { code: 'NOT_FOUND' });
});

test('isFree is false for a taken, past or out-of-hours window', async () => {
  const w = await makeWorld();
  const { bookingService } = w.services;
  await bookingService.create(w.maria, slot(w.big, '10:00', '12:00'));
  assert.equal(await bookingService.isFree(w.big.id, sofia('2026-12-15', '12:00'), sofia('2026-12-15', '13:00')), true);
  assert.equal(await bookingService.isFree(w.big.id, sofia('2026-12-15', '11:00'), sofia('2026-12-15', '13:00')), false);
  assert.equal(await bookingService.isFree(w.big.id, sofia('2026-12-15', '21:00'), sofia('2026-12-15', '22:00')), false);
});
