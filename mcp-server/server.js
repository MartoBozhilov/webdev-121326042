// The project's MCP server: the Exercise 1 protocol loop, serving the project's tools.
// It signs in as one ordinary member with the session token in MCP_TOKEN (never as an
// admin) and reaches the data only through the same services the HTTP API uses.
import { readConfig } from '../src/config.js';
import { buildServices } from '../src/container.js';
import { getPool } from '../src/data/db.js';
import { startServer } from './protocol.js';
import { allTools } from './tools.js';

let current;
function session() {
  current ??= (async () => {
    const services = buildServices({ pool: getPool(), config: readConfig() });
    const user = await services.authService.userFromSessionToken(process.env.MCP_TOKEN);
    return { services, user };
  })().catch((error) => {
    current = undefined; // try again on the next call, e.g. after the token is fixed
    throw error;
  });
  return current;
}

startServer({ name: 'lab-booking', version: '1.0.0', tools: allTools(session) });
