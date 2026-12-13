// bookings. The exclusion constraint in 004_bookings.sql is the last line of defence
// against two overlapping bookings; its error (23P01) becomes the same readable conflict.
import { conflict } from '../errors.js';

const toBooking = (row) => row && ({
  id: row.id, labId: row.lab_id, userId: row.user_id, startsAt: row.starts_at, endsAt: row.ends_at,
  purpose: row.purpose, status: row.status, labName: row.lab_name, createdAt: row.created_at,
});

export function makeBookingsRepo(pool) {
  return {
    async create({ labId, userId, startsAt, endsAt, purpose }) {
      try {
        const { rows } = await pool.query(
          'INSERT INTO bookings (lab_id, user_id, starts_at, ends_at, purpose) VALUES ($1, $2, $3, $4, $5) RETURNING *',
          [labId, userId, startsAt, endsAt, purpose]);
        return toBooking(rows[0]);
      } catch (error) {
        if (error.code === '23P01') throw conflict('This lab was just booked for an overlapping time. Pick another slot.');
        throw error;
      }
    },
    async findById(id) {
      const { rows } = await pool.query(
        'SELECT b.*, l.name AS lab_name FROM bookings b JOIN labs l ON l.id = b.lab_id WHERE b.id = $1', [id]);
      return toBooking(rows[0]) ?? null;
    },
    async overlapping(labId, startsAt, endsAt) {
      const { rows } = await pool.query(
        `SELECT * FROM bookings WHERE lab_id = $1 AND status = 'active'
           AND starts_at < $3 AND ends_at > $2 ORDER BY starts_at`,
        [labId, startsAt, endsAt]);
      return rows.map(toBooking);
    },
    async listByUser(userId, after) {
      const { rows } = await pool.query(
        `SELECT b.*, l.name AS lab_name FROM bookings b JOIN labs l ON l.id = b.lab_id
          WHERE b.user_id = $1 AND b.status = 'active' AND b.ends_at > $2 ORDER BY b.starts_at`,
        [userId, after]);
      return rows.map(toBooking);
    },
    async setStatus(id, status) {
      const { rows } = await pool.query('UPDATE bookings SET status = $2 WHERE id = $1 RETURNING *', [id, status]);
      return toBooking(rows[0]);
    },
  };
}
