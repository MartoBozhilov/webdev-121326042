// The tools this MCP server offers. The two Exercise 1 tools read lectures.json.
// The project tools call the same service functions as the HTTP routes, acting as the
// member whose session token is in MCP_TOKEN, so they obey exactly the same rules.
// No tool here talks to the data layer or the database directly.
import { readFileSync } from 'node:fs';

const lectures = JSON.parse(readFileSync(new URL('./lectures.json', import.meta.url), 'utf8'));
const json = (value) => JSON.stringify(value, null, 2);

const lectureTools = [
  {
    name: 'find_lecture',
    description: 'Returns the title and topics of one course lecture, by its number from 1 to 10.',
    inputSchema: { type: 'object', properties: { number: { type: 'integer', minimum: 1, maximum: 10, description: 'Lecture number, 1 to 10' } }, required: ['number'] },
    async run({ number }) {
      const lecture = lectures.find((l) => l.number === number);
      if (!lecture) throw new Error(`There is no lecture ${number}. Lectures are numbered 1 to ${lectures.length}.`);
      return `Lecture ${lecture.number}: ${lecture.title}\nTopics: ${lecture.topics}`;
    },
  },
  {
    name: 'search_lectures',
    description: 'Finds the course lectures whose title or topics mention a word, for example "MCP" or "testing".',
    inputSchema: { type: 'object', properties: { word: { type: 'string', minLength: 2, description: 'The word to look for' } }, required: ['word'] },
    async run({ word }) {
      if (typeof word !== 'string' || word.trim().length < 2) throw new Error('Give a word of at least 2 characters.');
      const needle = word.trim().toLowerCase();
      const found = lectures.filter((l) => `${l.title} ${l.topics}`.toLowerCase().includes(needle));
      if (found.length === 0) return `No lecture mentions "${word}".`;
      return found.map((l) => `Lecture ${l.number}: ${l.title}`).join('\n');
    },
  },
];

/**
 * @param {() => Promise<{ services: object, user: object }>} session resolves the services and the
 *        token's user on first use, so initialize and tools/list work without a database.
 */
export function projectTools(session) {
  return [
    {
      name: 'list_labs',
      description: 'Lists the university labs with their capacity and equipment, optionally only those with some equipment or enough seats.',
      inputSchema: { type: 'object', properties: {
        equipment: { type: 'array', items: { type: 'string' }, description: 'Equipment every lab must have, e.g. ["MATLAB"]' },
        minCapacity: { type: 'integer', minimum: 1, description: 'Minimum number of seats' },
      } },
      async run({ equipment, minCapacity }) {
        const { services } = await session();
        return json(await services.labService.list({ equipment, minCapacity }));
      },
    },
    {
      name: 'find_free_slots',
      description: 'Shows the one-hour slots of one lab on one date (YYYY-MM-DD) and whether each slot is still free.',
      inputSchema: { type: 'object', properties: {
        labId: { type: 'integer', description: 'The lab id from list_labs' },
        date: { type: 'string', description: 'The date, YYYY-MM-DD' },
      }, required: ['labId', 'date'] },
      async run({ labId, date }) {
        const { services } = await session();
        const result = await services.bookingService.freeSlots(labId, date);
        return json({ lab: result.lab, date: result.date, slots: result.slots.map((s) => ({ time: s.label, free: s.free, startsAt: s.startsAt })) });
      },
    },
    {
      name: 'create_booking',
      description: 'Books a lab for the calling user from startsAt to endsAt (ISO 8601 times). Refuses overlaps, past times and closed hours.',
      inputSchema: { type: 'object', properties: {
        labId: { type: 'integer' },
        startsAt: { type: 'string', description: 'ISO 8601 start, e.g. 2026-12-15T10:00:00+02:00' },
        endsAt: { type: 'string', description: 'ISO 8601 end' },
        purpose: { type: 'string', description: 'Optional, what the booking is for' },
      }, required: ['labId', 'startsAt', 'endsAt'] },
      async run(args) {
        const { services, user } = await session();
        return json(await services.bookingService.create(user, args));
      },
    },
    {
      name: 'list_my_bookings',
      description: 'Lists the upcoming active bookings of the calling user, soonest first.',
      inputSchema: { type: 'object', properties: {} },
      async run() {
        const { services, user } = await session();
        return json(await services.bookingService.listMine(user));
      },
    },
    {
      name: 'cancel_booking',
      description: 'Cancels one booking by id. Only works on a booking that belongs to the calling user.',
      inputSchema: { type: 'object', properties: { bookingId: { type: 'integer' } }, required: ['bookingId'] },
      async run({ bookingId }) {
        const { services, user } = await session();
        const booking = await services.bookingService.cancel(user, bookingId);
        return `Booking ${booking.id} is cancelled.`;
      },
    },
  ];
}

export function allTools(session) {
  return [...lectureTools, ...projectTools(session)];
}
