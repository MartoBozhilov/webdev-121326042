# Agent log

One entry per agent session, newest at the bottom. Be honest: what went wrong is the useful part.

<!-- Copy this block for each session:

## YYYY-MM-DD · <short title>
- Goal:
- Delegated:
- Checkpoints:
- Went wrong:
- Changed by hand:

-->

## 2026-12-12 · Plan, then the whole project in one session (Claude, claude.ai)
- Goal: build the lab booking project end to end (Exercises 2–4) with six days left before the last defence date.
- Delegated: everything in this repository except `DEFENSE.md`, `REVIEW.md` and the deployment accounts. Claude read the course requirements, `checks/*.mjs`, `AGENTS.md` and the template, wrote the plan below, then the code, tests and documents.
- The reviewed plan:
  1. Stack: Node 22 + Express, PostgreSQL with plain SQL and numbered migrations, React + Vite in `web/`, `node:test`, Gemini over REST, Render + Neon.
  2. Data: users, oauth_accounts, labs, equipment, lab_equipment (many-to-many), bookings (users ↔ labs), session; an exclusion constraint against overlaps.
  3. Layers: routes → services → data; the MCP tools call the same services; services built with injected repositories so tests need no database.
  4. Auth: bcrypt passwords; Google with a `state` check; link on e-mail only when Google says it is verified; MCP token = an ordinary member session, never an admin.
  5. Model: suggest one lab + slot as JSON; 8 s timeout; validate against real labs and free slots; rule-based fallback; only the request text and the lab catalogue leave the app.
  6. Tests: 13 acceptance criteria, each named in test titles; services at 100% branches.
- Checkpoints: after the back end (curl against a real Postgres: login, overlap 409, assistant fallback), after the MCP server (`check.mjs` 12/12), after the UI build, after the tests and coverage gate, after a Playwright + axe-core pass at 380/768/1280 px.
- Went wrong: `router.js` held JSX and the Vite build failed until it was renamed `.jsx`. The coverage gate failed at 93.88% functions because default `now = () => new Date()` parameters were never called in tests; the clock is now always passed in from `src/container.js`. A timeout test ended early because `AbortSignal.timeout` does not keep Node's event loop alive. `gemini-2.5-flash` is no longer on Google's pricing page, so the default model became `gemini-2.5-flash-lite`.
- Changed by hand: (fill in what you change after reading the code)
