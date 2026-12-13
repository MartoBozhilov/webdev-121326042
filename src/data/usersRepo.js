// users and oauth_accounts. Only the data layer writes SQL.
const toUser = (row) => row && ({
  id: row.id, email: row.email, passwordHash: row.password_hash,
  displayName: row.display_name, role: row.role, createdAt: row.created_at,
});

export function makeUsersRepo(pool) {
  return {
    async findById(id) {
      const { rows } = await pool.query('SELECT * FROM users WHERE id = $1', [id]);
      return toUser(rows[0]) ?? null;
    },
    async findByEmail(email) {
      const { rows } = await pool.query('SELECT * FROM users WHERE lower(email) = lower($1)', [email]);
      return toUser(rows[0]) ?? null;
    },
    async create({ email, passwordHash, displayName, role = 'member' }) {
      const { rows } = await pool.query(
        'INSERT INTO users (email, password_hash, display_name, role) VALUES ($1, $2, $3, $4) RETURNING *',
        [email, passwordHash, displayName, role],
      );
      return toUser(rows[0]);
    },
  };
}

export function makeOauthRepo(pool) {
  return {
    async find(provider, providerUserId) {
      const { rows } = await pool.query(
        'SELECT user_id FROM oauth_accounts WHERE provider = $1 AND provider_user_id = $2', [provider, providerUserId]);
      return rows[0] ? { userId: rows[0].user_id } : null;
    },
    async create({ userId, provider, providerUserId, email }) {
      await pool.query(
        'INSERT INTO oauth_accounts (user_id, provider, provider_user_id, email) VALUES ($1, $2, $3, $4)',
        [userId, provider, providerUserId, email]);
    },
  };
}

// Sessions live in the table connect-pg-simple manages. An MCP token is one more row there:
// an ordinary session that carries a userId, so it grants exactly what that user may do.
export function makeSessionsRepo(pool) {
  return {
    async findUserId(sid) {
      const { rows } = await pool.query(
        "SELECT sess->>'userId' AS user_id FROM session WHERE sid = $1 AND expire > now()", [sid]);
      return rows[0]?.user_id ? Number(rows[0].user_id) : null;
    },
    async create(sid, userId, expiresAt) {
      const sess = { cookie: { expires: expiresAt.toISOString(), httpOnly: true, path: '/' }, userId, mcp: true };
      await pool.query('INSERT INTO session (sid, sess, expire) VALUES ($1, $2, $3)', [sid, JSON.stringify(sess), expiresAt]);
    },
  };
}
