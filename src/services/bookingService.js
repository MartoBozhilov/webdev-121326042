// Booking rules: no overlaps, no past bookings, opening hours, and you cancel only what is yours.
import { conflict, forbidden, notFound, unauthenticated, validation } from '../errors.js';
import { clock as wallClock, isIsoDate, localParts, zonedInstant } from '../lib/time.js';
import { id as checkId, text } from '../lib/validate.js';

const HOUR = 3600 * 1000;

function parseInstant(value, label) {
  const instant = typeof value === 'string' || value instanceof Date ? new Date(value) : new Date(NaN);
  if (Number.isNaN(instant.getTime())) throw validation(`${label} must be a valid date and time.`);
  return instant;
}

export function makeBookingService({ bookingsRepo, labsRepo, now, timeZone, openHour, closeHour }) {
  const hours = `${String(openHour).padStart(2, '0')}:00 and ${String(closeHour).padStart(2, '0')}:00`;

  async function requireLab(labId) {
    const lab = await labsRepo.findById(checkId(labId, 'Lab id'));
    if (!lab) throw notFound('This lab does not exist.');
    return lab;
  }

  function checkWindow(startsAt, endsAt) {
    if (endsAt <= startsAt) throw validation('A booking must end after it starts.');
    if (startsAt < now()) throw validation('A booking cannot start in the past.');
    if (endsAt - startsAt > 8 * HOUR) throw validation('A booking can be at most 8 hours long.');
    const start = localParts(startsAt, timeZone);
    const end = localParts(endsAt, timeZone);
    const endMinutes = end.date === start.date ? end.hour * 60 + end.minute : 24 * 60;
    if (start.hour < openHour || endMinutes > closeHour * 60) {
      throw validation(`Labs can be booked between ${hours}.`);
    }
  }

  const service = {
    async create(actor, input) {
      if (!actor) throw unauthenticated();
      const lab = await requireLab(input.labId);
      const startsAt = parseInstant(input.startsAt, 'Start');
      const endsAt = parseInstant(input.endsAt, 'End');
      checkWindow(startsAt, endsAt);
      const purpose = text(input.purpose, 'Purpose', { max: 200, optional: true });
      const [clash] = await bookingsRepo.overlapping(lab.id, startsAt, endsAt);
      if (clash) {
        throw conflict(`This lab is already booked from ${wallClock(clash.startsAt, timeZone)} to ${wallClock(clash.endsAt, timeZone)}.`);
      }
      const booking = await bookingsRepo.create({ labId: lab.id, userId: actor.id, startsAt, endsAt, purpose });
      return { ...booking, labName: lab.name };
    },

    async listMine(actor) {
      if (!actor) throw unauthenticated();
      return bookingsRepo.listByUser(actor.id, now());
    },

    async cancel(actor, bookingId) {
      if (!actor) throw unauthenticated();
      const booking = await bookingsRepo.findById(checkId(bookingId, 'Booking id'));
      if (!booking) throw notFound('This booking does not exist.');
      if (booking.userId !== actor.id && actor.role !== 'admin') throw forbidden('You can only cancel your own bookings.');
      if (booking.status === 'cancelled') throw conflict('This booking is already cancelled.');
      return bookingsRepo.setStatus(booking.id, 'cancelled');
    },

    /** One-hour slots of one lab on one local date, each marked free or taken. */
    async freeSlots(labId, date) {
      if (!isIsoDate(date)) throw validation('Date must look like 2026-12-15.');
      const lab = await requireLab(labId);
      const dayStart = zonedInstant(date, openHour, 0, timeZone);
      const dayEnd = zonedInstant(date, closeHour, 0, timeZone);
      const taken = await bookingsRepo.overlapping(lab.id, dayStart, dayEnd);
      const slots = [];
      for (let hour = openHour; hour < closeHour; hour += 1) {
        const startsAt = zonedInstant(date, hour, 0, timeZone);
        const endsAt = new Date(startsAt.getTime() + HOUR);
        const clash = taken.some((b) => b.startsAt < endsAt && b.endsAt > startsAt);
        slots.push({
          startsAt, endsAt,
          label: `${wallClock(startsAt, timeZone)}–${wallClock(endsAt, timeZone)}`,
          free: !clash && startsAt >= now(),
        });
      }
      return { lab: { id: lab.id, name: lab.name }, date, slots };
    },

    /** True when the whole window is bookable: valid, in the future, in opening hours, not taken. */
    async isFree(labId, startsAt, endsAt) {
      try {
        checkWindow(startsAt, endsAt);
      } catch {
        return false;
      }
      const clashes = await bookingsRepo.overlapping(labId, startsAt, endsAt);
      return clashes.length === 0;
    },
  };
  return service;
}
