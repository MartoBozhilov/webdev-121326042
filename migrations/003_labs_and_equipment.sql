-- 003: labs, equipment, and the many-to-many link between them.
CREATE TABLE labs (
  id          SERIAL PRIMARY KEY,
  name        TEXT NOT NULL UNIQUE,
  building    TEXT NOT NULL,
  room        TEXT NOT NULL,
  capacity    INTEGER NOT NULL CHECK (capacity > 0),
  description TEXT NOT NULL DEFAULT '',
  created_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE equipment (
  id   SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE lab_equipment (
  lab_id       INTEGER NOT NULL REFERENCES labs(id) ON DELETE CASCADE,
  equipment_id INTEGER NOT NULL REFERENCES equipment(id) ON DELETE CASCADE,
  quantity     INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  PRIMARY KEY (lab_id, equipment_id)
);
