# Instructions for the agent

Read this file at the start of every session. Keep it short and correct; update it when the project changes.

## Project
Lab booking for a university: members (students, teachers) find a lab and book a free slot; lab managers (admins) keep the labs current; an assistant suggests a lab from a sentence.
See `SPEC.md` for goals, non-goals and acceptance criteria.

## Commands
<!-- How to install, run, test. Keep these exact and working. -->
- Install: `npm install && npm --prefix web install`
- Run: `npm run migrate && npm run seed && npm run dev` (API on :3000) and `npm --prefix web run dev` (UI on :5173); or `npm run build && npm start` for one server
- Test: `npm test` (add `TEST_DATABASE_URL=<throwaway db>` to run the database tests too)
- Coverage: `npm run coverage` (services 100% lines, functions and branches; `src` 80% lines)
- MCP server: `npm run mcp` (needs `DATABASE_URL` and `MCP_TOKEN` for the project tools)
- Self-checks: `node mcp-server/check.mjs -- npm run --silent mcp`, `node checks/ex2.mjs` … `node checks/project.mjs`

## Conventions
- ES modules everywhere (`"type": "module"`), Node 22, no TypeScript.
- Business rules (ownership, admin-only, overlaps, opening hours, model validation) live only in `src/services/`.
- A service is a factory, `makeXService({ repos…, now })`, so tests pass in-memory repositories from `test/fakes/`.
- Services throw `AppError` (`src/errors.js`) with a code: VALIDATION 400, UNAUTHENTICATED 401, FORBIDDEN 403, NOT_FOUND 404, CONFLICT 409. The message is a sentence a person can read; the client shows it as it is, as `{ "error": "…" }`.
- Every schema change is a new file `migrations/NNN_name.sql`; a migration that has run is never edited.
- Times are stored as UTC `timestamptz`; opening hours and displayed times are in `APP_TIMEZONE` (Europe/Sofia), via `src/lib/time.js`.
- Front end in `web/`: colours, spacing, type and radius only through the variables in `web/src/tokens.css`; every screen shows loading, empty, error and success states.

## Layers
- HTTP route handlers: `src/routes/` (glue in `src/routes/http.js`), wired in `src/app.js`
- MCP tools: `mcp-server/tools.js` (protocol loop in `mcp-server/protocol.js`, start in `mcp-server/server.js`)
- Services: `src/services/` (built once in `src/container.js` for both the app and the MCP server)
- Data access: `src/data/` (the only SQL)
- Database: PostgreSQL, schema in `migrations/`

Requests arrive two ways and both end in the same place:

- HTTP route handler → service → data access → database
- MCP tool → **the same service** → data access → database

A route handler reads the request and turns a result into a status code. A service holds the
rules and knows nothing about HTTP or about MCP. Only the data layer writes SQL. An MCP tool
that talks to the database directly is a second, unguarded way into your data: never add one.

## The model feature
- Provider: Google Gemini, `GEMINI_API_KEY`, model `MODEL_NAME` (default `gemini-2.5-flash-lite`), timeout `MODEL_TIMEOUT_MS`.
- The provider is named in exactly one file: `src/model/geminiClient.js`; it is called only from `src/services/assistantService.js`.
- The key comes from an environment variable and is never committed or logged.
- Every call has a timeout and a deterministic fallback, so the app still works when the provider is down or rate-limited.
- The model's output is re-checked against real data before anything is saved or shown.
- Tests never call the provider: they pass in a fake client.

## The MCP server
- Authenticates with `MCP_TOKEN`, an ordinary session id made on the Profile page; `authService.userFromSessionToken` refuses unknown, expired and admin tokens.
- Lives in `mcp-server/`, grew out of Exercise 1.
- Every tool calls a service function; none touches the data layer or the database directly.
- It carries a user, and enforces exactly the same authorization rules as the HTTP API.
- Adding a tool means adding a row to the table in `SPEC.md` too.

## Tests and coverage
- Every acceptance criterion in `SPEC.md` has an id like `AC-3`, and a test whose title contains that id.
- The coverage gate runs in CI: 100% of the service layer, 80% overall.
- A test is evidence. Changing a test so the code passes destroys the evidence.

## Always ask before
- deleting files or folders
- editing a migration that has already run
- installing or removing dependencies
- pushing, tagging or changing CI
- anything that touches secrets or `.env`
- changing an authentication or authorization rule
- adding, renaming or removing an MCP tool
- changing a coverage threshold
- sending user data to a third-party model

## Never
- commit secrets, passwords, API keys or an OAuth client secret
- weaken or delete a test to make it pass
- lower a coverage threshold or switch off a CI job to make the build green
- add an MCP tool that reaches past the service layer
- log a prompt that contains somebody's personal data
