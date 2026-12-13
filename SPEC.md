# Система за резервация на университетски лаборатории (Lab Booking)

## Project option
Lab booking: one of the three course topics.

## Goals
- A student or teacher can find a lab that fits a class (seats, equipment) and book a free time slot in under a minute.
- Two active bookings of the same lab can never overlap, whichever way the booking arrives (web app, API or MCP).
- A member can see and cancel their own upcoming bookings, and nobody else's.
- A lab manager (admin) keeps the list of labs and their equipment current.
- A member can describe what they need in plain words (English or Bulgarian) and get one checked suggestion.

## Non-goals
- Recurring bookings (every Tuesday for a semester).
- An approval workflow: a free slot is booked at once, nobody approves it.
- E-mail or push notifications and reminders.
- Calendar sync (Google Calendar, Outlook, iCal).
- Payments, fees or quotas per person.
- More than one university, or faculties with separate admins.
- A native mobile app: the web app works on a phone instead.

## Constraints
- Node 22, Express, PostgreSQL, React built with Vite; one repository, one Docker image.
- Free tiers only: Render for the app, Neon for Postgres, a free Gemini key from AI Studio.
- Opening hours 08:00–20:00, one-hour slots in the UI, times shown in Europe/Sofia.
- No secret in the repository: every key and password comes from the environment.
- The app must work with no model key at all (the assistant falls back to rules).

## The model feature
The booking assistant: a member types what they need, and the app suggests one lab and one time.
- Model: Google Gemini, `gemini-2.5-flash-lite` (text in, JSON out), over the REST API; the model name is the `MODEL_NAME` variable. Chosen because it has a free tier, supports a JSON response schema, answers in about a second, and costs about $0.10 per 1M input tokens and $0.40 per 1M output tokens on the paid tier (Google's pricing page, checked 2026-12-12). `gemini-2.5-flash` is no longer listed there, so the cheaper listed 2.5 model is the default.
- Input: the member's request text (for example "room for 25 students with MATLAB on Thursday afternoon for 2 hours"), the lab catalogue (lab ids, names, seats, equipment names), today's date, the time zone and the opening hours.
- Output: JSON `{ labId, date, startTime, durationMinutes, reason }`, shown as "AI suggestion: check before booking" with a Book button. The model never books anything.
- When it fails: the call has an 8-second timeout. A missing key, a timeout, a network error, a 429, a 5xx, output that is not the JSON asked for, a lab that does not exist, a lab that is too small or lacks the equipment asked for, or a slot that is taken, in the past or outside opening hours all lead to the same fallback: a rule-based matcher that reads seats, equipment, day, hour and length from the text and returns the first lab and free slot that fit, labelled "Rule-based suggestion" with a sentence saying why the AI was not used. If nothing fits in the next 7 days, it says so.
- What user data leaves the app: only the text the member typed and the lab catalogue. No name, e-mail, user id or booking history is sent. The input says not to type personal data, and the prompt is never logged.

## Auth
- Local: e-mail and password; the password is stored only as a bcrypt hash (cost 12). A wrong password and an unknown e-mail get the same answer. The session id is regenerated at sign-in, and the cookie is httpOnly, sameSite=lax and secure in production.
- Provider: Google (OpenID Connect, authorization-code flow with a `state` check), in `src/auth/googleOAuth.js`.
- Linking: one person, one account. A Google identity (provider + `sub`) that is already linked signs in as its user. Otherwise, if Google says the e-mail is verified and a user has that e-mail, the identity is linked to that user. If the e-mail exists but is not verified, sign-in is refused ("Sign in with your password first"). Otherwise a new account without a password is created. Both ways end with the same `req.session.userId`.

## MCP tools
| Tool | What it does | Who may call it |
| --- | --- | --- |
| list_labs | Lists labs with capacity and equipment, optionally filtered by equipment and minimum seats (`labService.list`, as `GET /api/labs`) | The member whose session token is `MCP_TOKEN` |
| find_free_slots | Shows a lab's one-hour slots on a date and whether each is free (`bookingService.freeSlots`, as `GET /api/labs/:id/slots`) | The member whose session token is `MCP_TOKEN` |
| create_booking | Books a lab for the calling member; refuses overlaps, past times and closed hours (`bookingService.create`, as `POST /api/bookings`) | The member whose session token is `MCP_TOKEN` |
| list_my_bookings | Lists the calling member's upcoming active bookings (`bookingService.listMine`, as `GET /api/bookings/mine`) | The member whose session token is `MCP_TOKEN` |
| cancel_booking | Cancels one booking that belongs to the calling member (`bookingService.cancel`, as `DELETE /api/bookings/:id`) | The member whose session token is `MCP_TOKEN` |

The Exercise 1 tools `find_lecture` and `search_lectures` stay in the server and read `mcp-server/lectures.json`. Nothing that changes labs is exposed, and a token that belongs to an admin is refused.

## UI
React 19 + Vite, plain CSS with design tokens in `web/src/tokens.css`, served by the same Express app. Screens:
1. Sign in / create account (password, and "Continue with Google").
2. Labs: the booking assistant, filters (seats, equipment), and the list of labs.
3. Lab detail: equipment, a date picker, the day's one-hour slots, length, purpose, Book.
4. My bookings: upcoming bookings with Cancel.
5. Manage labs (admins only): add, edit, delete labs and their equipment.
6. Profile: who you are, and Create MCP token.

The graded checklist is in `docs/UI.md`.

## Architecture
One request traced through every layer: a member cancels a booking.
1. `web/src/screens/MyBookings.jsx` calls `api('DELETE', '/bookings/7')` from `web/src/api.js`.
2. `src/app.js` runs the session middleware, then `loadActor` in `src/routes/http.js` turns `req.session.userId` into `req.actor`.
3. `src/routes/bookings.js` (`router.delete('/:id')`) checks that someone is signed in and calls `bookingService.cancel(req.actor, req.params.id)`.
4. `src/services/bookingService.js` (`cancel`) loads the booking, throws `FORBIDDEN` if it is someone else's and the actor is not an admin, throws `CONFLICT` if it is already cancelled, and asks the repository to change the status.
5. `src/data/bookingsRepo.js` (`findById`, `setStatus`) is the only place with SQL; it uses the pool from `src/data/db.js`.
6. PostgreSQL; the `bookings` table comes from `migrations/004_bookings.sql`.
7. On the way back, an `AppError` becomes a status and `{ "error": "<sentence>" }` in `errorHandler` (`src/routes/http.js`), and the screen shows the sentence.

The MCP path is the same from step 4 on: `mcp-server/tools.js` (`cancel_booking`) calls `bookingService.cancel(user, bookingId)` with the user from `MCP_TOKEN`, and `mcp-server/protocol.js` turns an `AppError` into an `isError` result.

Where the code does not match this layering: the overlap rule lives in two places. `bookingService.create` checks for an overlap first so it can name the taken time, but the exclusion constraint in `004_bookings.sql` is what makes it true when two requests race, and `bookingsRepo.create` turns that database error into a conflict itself. That is a rule in the data layer, on purpose. A second one: `src/routes/auth.js` decides which `/signin?error=` code to redirect to, based on the service's error code.

## Acceptance criteria
- [AC-1] A visitor who registers with an e-mail and a password of at least 8 characters is signed in, and `users.password_hash` holds a hash, never the password.
- [AC-2] A sign-in with a wrong password gets 401 and "E-mail or password is incorrect.", and no session starts.
- [AC-3] A Google sign-in with a verified e-mail that matches a local account signs in as that same user: one new `oauth_accounts` row, no new `users` row.
- [AC-4] A Google sign-in with an unverified e-mail that matches an existing account is refused with "Sign in with your password first", and no `oauth_accounts` row is created.
- [AC-5] A member who books a free slot gets 201, and one row with status `active` appears in `bookings`.
- [AC-6] A member who books a slot that overlaps an active booking of the same lab gets 409 "This lab is already booked from 10:00 to 12:00.", and no row is added; the database refuses it too.
- [AC-7] A member who cancels another member's booking gets 403 "You can only cancel your own bookings.", and that booking stays `active`.
- [AC-8] A member who tries to create a lab gets 403 "Only a lab manager can change labs.", and `labs` is unchanged.
- [AC-9] A booking that ends before it starts, or starts in the past, gets 400 with a sentence such as "A booking must end after it starts.", and no row is added.
- [AC-10] When the model returns a valid suggestion for a free slot, the member gets it as an AI suggestion with the lab, the time and a reason.
- [AC-11] When the key is missing, the model times out or answers 429, the member still gets a 200 with a rule-based suggestion and a sentence saying why.
- [AC-12] When the model suggests a lab that does not exist or a slot that is taken, the suggestion is thrown away and the rule-based one is shown instead.
- [AC-13] `cancel_booking` called over MCP on another member's booking returns `isError` with "You can only cancel your own bookings.", and the booking stays `active`.

### Slice 1: sign-in and the labs list
AC-1, AC-2 and AC-8, plus the Labs screen with its four states.

## Traceability
| Criterion | Test |
| --- | --- |
| AC-1 | `test/authService.test.js` "AC-1 a visitor who registers…", `test/api.test.js` "AC-1 registering over HTTP…" |
| AC-2 | `test/authService.test.js` "AC-2 a sign-in with a wrong password…", `test/api.test.js` "AC-2 a wrong password is 401…" |
| AC-3 | `test/authService.test.js` "AC-3 Google sign-in with a verified e-mail…", `test/api.test.js` "AC-3 Google sign-in … same session…" |
| AC-4 | `test/authService.test.js` "AC-4 Google sign-in with an unverified e-mail…", `test/api.test.js` "AC-4 … refused over HTTP" |
| AC-5 | `test/bookingService.test.js` "AC-5 a member who books a free slot…", `test/api.test.js` "AC-5 and AC-6 booking over HTTP…" |
| AC-6 | `test/bookingService.test.js` "AC-6 a booking that overlaps…", `test/api.test.js` "AC-5 and AC-6…", `test/db.integration.test.js` "AC-6 the database itself refuses…" |
| AC-7 | `test/bookingService.test.js` "AC-7 a member who cancels another member's booking…", `test/api.test.js` "AC-7 cancelling someone else's booking over HTTP…" |
| AC-8 | `test/labService.test.js` "AC-8 a member who tries to create a lab…", `test/api.test.js` "AC-8 a member creating a lab over HTTP…" |
| AC-9 | `test/bookingService.test.js` "AC-9 a booking that ends before it starts…", `test/api.test.js` "AC-9 a backwards booking…" |
| AC-10 | `test/assistantService.test.js` "AC-10 a valid model suggestion…" |
| AC-11 | `test/assistantService.test.js` "AC-11 with no key, a timeout or a 429…", `test/api.test.js` "AC-11 the assistant route answers 200…" |
| AC-12 | `test/assistantService.test.js` "AC-12 a suggestion of a lab that does not exist…" |
| AC-13 | `test/mcp.test.js` "AC-13 cancel_booking on another member's booking…" |

## Spec vs result
The agent built every criterion; all 13 pass (71 tests, 75 with the database tests). What it changed or reinterpreted, and what I changed in this spec because of it:
- The plan said `gemini-2.5-flash`; the pricing page checked on 2026-12-12 no longer lists it, so the default became `gemini-2.5-flash-lite` and the model section says why.
- AC-6 was first only a service rule. Two requests at the same moment could both pass that check, so the exclusion constraint went into migration 004 and AC-6 now also says "the database refuses it too", with its own database test.
- The plan put a 7-day week grid on the lab screen. The result is one day at a time with a date picker, because a week of one-hour buttons did not fit at 380 px. The UI section above describes what was built.
- Node's coverage counts only files that some test imports, so the SQL repositories do not count towards the 80% unless `TEST_DATABASE_URL` is set. That is a gap in what the number means, written down in `READINESS.md`.
