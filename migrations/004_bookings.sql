-- 004: bookings link users and labs (the second many-to-many relation).
-- The exclusion constraint is a second guard behind the service rule: two active bookings
-- of the same lab can never overlap, even if two requests race each other.
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE bookings (
  id         SERIAL PRIMARY KEY,
  lab_id     INTEGER NOT NULL REFERENCES labs(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  starts_at  TIMESTAMPTZ NOT NULL,
  ends_at    TIMESTAMPTZ NOT NULL,
  purpose    TEXT NOT NULL DEFAULT '',
  status     TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at),
  CONSTRAINT bookings_no_overlap EXCLUDE USING gist (
    lab_id WITH =,
    tstzrange(starts_at, ends_at) WITH &&
  ) WHERE (status = 'active')
);

CREATE INDEX bookings_user_idx ON bookings (user_id, starts_at);
