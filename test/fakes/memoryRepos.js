// In-memory versions of the repositories, with the same functions as src/data/*.
// Service and API tests use these, so they need no database and run in CI as they are.
import { conflict } from '../../src/errors.js';

export function memoryRepos() {
  const db = { users: [], oauth: [], labs: [], bookings: [], sessions: new Map(), ids: { user: 0, lab: 0, booking: 0 } };
  const usersRepo = {
    async findById(id) { return db.users.find((u) => u.id === id) ?? null; },
    async findByEmail(email) { return db.users.find((u) => u.email.toLowerCase() === email.toLowerCase()) ?? null; },
    async create({ email, passwordHash, displayName, role = 'member' }) {
      const user = { id: ++db.ids.user, email, passwordHash, displayName, role };
      db.users.push(user);
      return user;
    },
  };
  const oauthRepo = {
    async find(provider, providerUserId) {
      const row = db.oauth.find((o) => o.provider === provider && o.providerUserId === providerUserId);
      return row ? { userId: row.userId } : null;
    },
    async create(row) { db.oauth.push(row); },
  };
  const sessionsRepo = {
    async findUserId(sid) { return db.sessions.get(sid) ?? null; },
    async create(sid, userId) { db.sessions.set(sid, userId); },
  };
  const labsRepo = {
    async list({ equipment = [], minCapacity = 0 } = {}) {
      return db.labs.filter((lab) => lab.capacity >= minCapacity
        && equipment.every((name) => lab.equipment.some((e) => e.name.toLowerCase() === name.toLowerCase())));
    },
    async findById(id) { return db.labs.find((l) => l.id === id) ?? null; },
    async findByName(name) {
      const lab = db.labs.find((l) => l.name.toLowerCase() === name.toLowerCase());
      return lab ? { id: lab.id } : null;
    },
    async listEquipmentNames() { return [...new Set(db.labs.flatMap((l) => l.equipment.map((e) => e.name)))].sort(); },
    async create(lab) {
      const row = { ...lab, id: ++db.ids.lab };
      db.labs.push(row);
      return row;
    },
    async update(id, fields) {
      const lab = db.labs.find((l) => l.id === id);
      Object.assign(lab, fields);
      return lab;
    },
    async remove(id) { db.labs = db.labs.filter((l) => l.id !== id); },
  };
  const bookingsRepo = {
    async create({ labId, userId, startsAt, endsAt, purpose }) {
      if (db.bookings.some((b) => b.labId === labId && b.status === 'active' && b.startsAt < endsAt && b.endsAt > startsAt)) {
        throw conflict('This lab was just booked for an overlapping time. Pick another slot.');
      }
      const booking = { id: ++db.ids.booking, labId, userId, startsAt, endsAt, purpose, status: 'active' };
      db.bookings.push(booking);
      return booking;
    },
    async findById(id) { return db.bookings.find((b) => b.id === id) ?? null; },
    async overlapping(labId, startsAt, endsAt) {
      return db.bookings.filter((b) => b.labId === labId && b.status === 'active' && b.startsAt < endsAt && b.endsAt > startsAt)
        .sort((a, b) => a.startsAt - b.startsAt);
    },
    async listByUser(userId, after) {
      return db.bookings.filter((b) => b.userId === userId && b.status === 'active' && b.endsAt > after)
        .map((b) => ({ ...b, labName: db.labs.find((l) => l.id === b.labId)?.name }));
    },
    async setStatus(id, status) {
      const booking = db.bookings.find((b) => b.id === id);
      booking.status = status;
      return booking;
    },
  };
  return { db, usersRepo, oauthRepo, sessionsRepo, labsRepo, bookingsRepo };
}
