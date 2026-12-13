# Readiness

What is ready for real users, how each claim was checked, and what is still missing, ranked by risk.
Checked on 2026-12-12 against a local PostgreSQL 16 and the production build of the front end.

## Live URL
Not deployed yet. The plan: a Render web service built from the `Dockerfile`, with a Neon PostgreSQL database.
- How to verify once it is up: `node checks/ex4.mjs https://<app>.onrender.com`. It must show `GET /health` returning 200 and the page titled "Labs · Lab Booking" (or "Sign in · Lab Booking").
- Then put the URL in `course.json` as `liveUrl`, with no trailing slash.
- The free plan sleeps when idle, so open the site a few minutes before a demo.

## Environment variables
| Variable | Secret | What it is | Where it is set |
| --- | --- | --- | --- |
| `DATABASE_URL` | yes | Postgres connection string (Neon, `?sslmode=require`) | Render dashboard |
| `SESSION_SECRET` | yes | Signs the session cookie; a long random string | Render dashboard |
| `PUBLIC_BASE_URL` | no | `https://<app>.onrender.com`; builds the Google redirect URI | Render dashboard |
| `NODE_ENV` | no | `production` turns on secure cookies | Render dashboard |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | secret: yes | The Google OAuth client | Render dashboard, Codespaces secrets |
| `GEMINI_API_KEY` | yes | The model key from AI Studio; optional, the app falls back without it | Render dashboard, Codespaces secrets |
| `MODEL_NAME`, `MODEL_TIMEOUT_MS` | no | Model id (default `gemini-2.5-flash-lite`), timeout in ms (default 8000) | Render dashboard |
| `APP_TIMEZONE`, `OPEN_HOUR`, `CLOSE_HOUR` | no | Europe/Sofia, 8, 20 | defaults |
| `MCP_TOKEN` | yes | A member's session id, for the MCP server only | Codespaces secrets, never Render |
| `SEED_PASSWORD`, `TEST_DATABASE_URL` | yes | Local demo password, throwaway test database | local `.env` only |

How I checked: every `process.env` read is in `src/config.js`, `src/data/db.js`, `scripts/seed.js`, `test/db.integration.test.js` or `mcp-server/server.js`, and each one is listed in `.env.example`; `node checks/ex2.mjs` reports "no secret is committed".

## What happens when things fail
- The model provider is down, slow or rate-limited: the 8 s timeout ends the call and the member gets a rule-based suggestion with a sentence saying why. How I checked: `test/assistantService.test.js` (AC-11) and `test/geminiClient.test.js` (a hanging fake fetch is aborted); in the browser with the request blocked (screenshot `docs/screenshots/assistant-failed.png`).
- No model key: the same fallback, with "The AI assistant is not set up here". How I checked: local run with no `GEMINI_API_KEY` (`docs/screenshots/assistant-fallback.png`).
- The database is down: API calls answer 500 with "Something went wrong on our side. Please try again in a minute." and the screen shows it with a Try again button. How I checked: `test/api.test.js` "unexpected failures get readable answers"; the error state screenshot `docs/screenshots/labs-error.png`.
- Two people book the same slot at the same moment: the second gets 409. The exclusion constraint guarantees it even if both pass the service check. How I checked: `test/db.integration.test.js` against Postgres.
- Google is not configured or fails: the sign-in page explains it and password sign-in still works. How I checked: `test/api.test.js` "Google sign-in refuses a wrong state, a failed exchange…".

## The four states of one screen (Labs)
| State | What the user sees | Evidence |
| --- | --- | --- |
| Loading | A spinner and "Loading labs…", announced to screen readers (`role="status"`) | `docs/screenshots/labs-loading.png` |
| Empty | "No lab matches these filters. Try fewer seats or another piece of equipment." | `docs/screenshots/labs-empty.png` |
| Error | The server's sentence in a red box, with Try again | `docs/screenshots/labs-error.png` |
| Success | The lab cards; after booking, a green "Booked … See my bookings" | `docs/screenshots/labs-1280.png`, `docs/screenshots/assistant-booked.png` |

## The request waterfall (Labs screen, first load)
1. `GET /` → `index.html` (0.5 kB)
2. `GET /assets/index-*.js` (245 kB, 76 kB gzipped) and `GET /assets/index-*.css` (7 kB), in parallel
3. `GET /api/auth/me` (who is signed in, and whether Google is on)
4. `GET /api/labs/equipment` and `GET /api/labs?` in parallel

There are three round trips before the list shows. The first visit after the free host has slept adds the cold start, which is why the start-up message says it may take a few seconds. How I checked: the sizes come from `vite build` output, and the order from reading `App.jsx` and `Labs.jsx`. This has not yet been measured on the deployed site (see gaps).

## Security basics
- Passwords: bcrypt, cost 12; never logged, never returned. How I checked: AC-1 test asserts the stored value is a hash.
- Sessions: server-side in Postgres. The cookie `sid` is httpOnly, sameSite=lax, and secure when `NODE_ENV=production`. The session id is regenerated at sign-in, and logout destroys the session.
- Authorization: in the services, not the routes (AC-7, AC-8, AC-13). The MCP server refuses admin tokens.
- Google sign-in: `state` checked against the session; the ID token's `aud` must be our client id; linking only on a verified e-mail (AC-3, AC-4).
- SQL: parameterised queries only (`$1`…), all in `src/data/`.
- Input: every service validates its input and answers with a sentence. The JSON body is limited to 50 kB.
- Secrets: none in the repository (`checks/ex2.mjs`); `.env` is git-ignored.
- Headers: `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`, no `X-Powered-By`.

## Known gaps, ranked by risk
1. **Not deployed yet.** There is no live URL, so nothing here has been checked on Render or Neon. Highest risk, because the defence needs it working on the day.
2. **No rate limiting on sign-in and the assistant.** Someone could try many passwords, or use up the model quota. The fix would be a small per-IP limiter in `src/app.js`.
3. **No CSRF token.** The cookie is sameSite=lax and the API only accepts JSON, which blocks the usual cross-site form post, but there is no explicit token.
4. **The ID token's signature is not checked.** It comes straight from Google's token endpoint over TLS, which Google's OpenID guide allows, but a JWKS check would be stricter.
5. **Coverage does not count files no test imports.** The SQL repositories count only when `TEST_DATABASE_URL` is set, and CI has no database, so the 80% in CI says nothing about `src/data/`.
6. **The front end has no automated tests.** It was checked with a Playwright and axe-core script and by hand, not in CI.
7. **Dark mode is not supported** (a decision; see `docs/UI.md`).

## The model feature in production
- What data leaves the app: the member's request text and the lab catalogue (ids, names, seats, equipment names), today's date and the opening hours go to Google's Gemini API. Their name, e-mail, user id and bookings are not sent. On the free tier Google may use the data to improve its products, so the input box tells people not to type personal data.
- Price of one call: about 600 input tokens and 60 output tokens. At the list price of `gemini-2.5-flash-lite` ($0.10 per 1M input, $0.40 per 1M output, Google's pricing page checked on 2026-12-12), that is about $0.00008 per suggestion, or 8 cents per 1,000. The free tier costs nothing.
- When the provider is down, slow (over 8 s) or answers 429: the rule-based fallback answers instead, and the member is told why. Every model answer is checked against real labs and free slots before it is shown.

## The MCP server in production
- Who may call it: whoever holds the `MCP_TOKEN`. That is one member's ordinary session, made on the Profile page and valid for 90 days. It grants exactly what that member may do in the web app: list labs, see slots, book, and see and cancel their own bookings.
- What it may not do: change labs, or touch other members' bookings. Admin tokens are refused at start-up of the first call.
- How I checked: `test/mcp.test.js` (AC-13); `node mcp-server/check.mjs -- npm run --silent mcp` passes 12/12.
- It runs where the agent runs (in the codespace, over stdio), not on Render. It needs `DATABASE_URL` pointing at the same database.
