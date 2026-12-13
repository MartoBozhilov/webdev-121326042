-- 005: server-side sessions, in the shape connect-pg-simple expects.
-- Browser sessions and MCP tokens are both rows here.
CREATE TABLE session (
  sid    VARCHAR NOT NULL PRIMARY KEY,
  sess   JSON NOT NULL,
  expire TIMESTAMP(6) NOT NULL
);
CREATE INDEX session_expire_idx ON session (expire);
