# BookFlow

A room booking site for shared campus spaces (studios, a boardroom, huddle rooms…) that works three ways:

1. **the normal website**: browse rooms, check a calendar, search by date / time / people, confirm a booking,
2. **a chat assistant**: *"find a room for four after 3 pm"* becomes a structured search, and it asks a follow-up if something is missing,
3. **a browser agent**: the page exposes its search and "prepare draft" actions as [WebMCP](https://developer.chrome.com/docs/ai/webmcp) tools.

You can use it as a **guest** or with an **account** (email + password). Bookings made as a guest are moved into the
account when you sign up or sign in.

Whichever way you come in, you end up on a **draft** screen and nothing is booked until you press **Confirm**.

I built this for the "Agent-Ready Booking Website with WebMCP" brief ([restated here](docs/PROBLEM_STATEMENT.md), with a
checklist of what covers each point).

![Assistant keeping the first message's details after the reply](docs/screenshots/assistant-two-turns.png)

## What's in it

| | |
|---|---|
| **Catalog** | 8 rooms, text search plus accessible filters for capacity, equipment and layout (plain GET form, works without JS) |
| **Calendar** | 7 days × opening hours per room, free / booked / blocked / past cells, each free cell starts a draft |
| **Search form** | date, earliest start, people, layout, equipment. Also registered as a *declarative* WebMCP tool |
| **Assistant** | two-turn (or more) conversation, extracts date / time / capacity with Gemini into a Zod schema, remembers what it already knows |
| **Drafts** | held for 15 minutes, one live draft per visitor, shown on a review page |
| **Confirmation** | explicit button, name required, idempotent if you double-click |
| **Conflicts** | if someone else took the slot first you see why, your original search is kept, and fresh slots are offered |
| **Accounts** | sign up / sign in with email and password, bookings follow you to any device, guest bookings carry over |
| **History** | upcoming and past reservations, cancel through a proper confirmation dialog (not the browser's default pop-up) |
| **Admin** | passcode-protected view to block rooms/times, refuses to block over an existing booking |
| **WebMCP** | `search_available_slots` and `prepare_booking_draft` via `document.modelContext`, feature-detected |

| Review a draft | Stale draft after someone else booked it |
|---|---|
| ![Draft](docs/screenshots/draft.png) | ![Conflict](docs/screenshots/conflict.png) |

| Room catalog with filters | Availability calendar |
|---|---|
| ![Rooms](docs/screenshots/rooms.png) | ![Calendar](docs/screenshots/calendar.png) |

| Create an account | Cancel confirmation dialog |
|---|---|
| ![Sign up](docs/screenshots/signup.png) | ![Cancel dialog](docs/screenshots/cancel-dialog.png) |

### Accounts and guests

Every record (draft, reservation, chat) has an **owner id**. For a guest that is a random id kept in an httpOnly cookie.
For a signed-in user it is `u_<user id>`, so the same account sees the same bookings on every device. The services only
ever see the owner id, so nothing else in the app had to change.

* Passwords are hashed with **scrypt** (Node's built-in `crypto`) with a random salt per password.
* The login cookie holds a random token. Only its **SHA-256 hash** is stored in `user_sessions`, so a leaked database
  can't be used to sign in. Sessions last 30 days and are deleted on sign out.
* Wrong password and unknown email return the same message and take about the same time.
* Sign-in attempts are rate limited per browser, and `?next=` redirects only follow local paths.
* When someone signs up or in, `claimGuestData` moves whatever they did as a guest (bookings, drafts, chats) to the account.
* The admin page is separate and still uses its own passcode.

### Double booking

Prevented by Postgres, not by hoping the app checks first:

* a **partial unique index** on `reservations (room_id, date, start_hour) WHERE status = 'confirmed'`. Two simultaneous
  confirms race, one insert wins and the other gets a conflict. A cancelled row doesn't count, so the slot frees up again.
* a **trigger** (`drizzle/0001_guards.sql`) that rejects a reservation inside a blocked period, and a matching one that
  rejects a block over an existing reservation. Both take an advisory lock per day so they can't interleave.

### Slot ids

A slot is `room-slug_YYYY-MM-DD_HH`, for example `studio-a_2026-12-10_15`. It's deterministic, so there's no table of
pre-generated slots to keep in sync. Availability is computed from reservations and blocks. The id appears in every
result list so you can compare what the form, the assistant and a tool returned.

### The assistant

* The model returns `null` for anything the message doesn't say, so a reply of *"tomorrow"* can't overwrite the group
  size from the first turn. `mergeExtraction` (`lib/assistant/merge.ts`) only takes values that were actually supplied.
* Things that can't be used (an ambiguous date like `03/04/2030`, a date in the past, 80 people) are stored as
  **unresolved** with a reason instead of being guessed, and the next reply asks about exactly those.
* Replies are built from templates in code, not generated by the model, so what it says is predictable.
* If there is no `GOOGLE_GENERATIVE_AI_API_KEY`, or the model call fails, a small rule-based parser takes over
  (the chat shows "Understood by the basic parser" so it's visible). The e2e tests force this mode so they're deterministic.

## Tech

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · shadcn/ui-style components (button, input, card, badge
written by hand with `cva`) · Zod 4 · Drizzle ORM · PostgreSQL on Neon · Vercel AI SDK 7 with Google Gemini ·
Vitest · Playwright.

## Running it

You need Node 20+ and a Postgres database (a free [Neon](https://neon.tech) project is fine).

```bash
npm install
cp .env.example .env.local      # then fill it in (see below)
npm run db:setup                # runs the migrations and seeds rooms + a little demo data
npm run dev                     # http://localhost:3000
```

`.env.local`:

| Variable | Meaning |
|---|---|
| `DATABASE_URL` | Neon / Postgres connection string |
| `GOOGLE_GENERATIVE_AI_API_KEY` | Gemini key from [AI Studio](https://aistudio.google.com/apikey). Optional, without it the rule-based parser is used |
| `GEMINI_MODEL` | defaults to `gemini-3.5-flash-lite` |
| `ASSISTANT_MODE` | `auto` (model, falling back to rules), `model`, or `rules` |
| `VENUE_TIMEZONE` | all dates and hours are interpreted in this zone, default `Asia/Kolkata` |
| `ADMIN_PASSCODE` | passcode for `/admin` (separate from user accounts) |

Other scripts: `npm run db:seed` (rooms only), `npm run db:clear` (remove everything users created, including accounts),
`npm run db:generate` (new migration after changing `lib/db/schema.ts`), `npm run lint`, `npm run build`.

### Trying the WebMCP part

Turn on `chrome://flags/#enable-webmcp-testing` in a recent Chrome, open the app and the footer will say
**WebMCP tools registered**. Step by step instructions (including DevTools snippets) are in
[`docs/WEBMCP.md`](docs/WEBMCP.md). In any other browser the footer says it isn't available and everything else still works.

## Tests

```bash
npm test                                          # 37 unit tests (Vitest)
npx playwright test                               # 13 end-to-end tests (Playwright)
```

Stop `npm run dev` before running Playwright, it starts its own server on port 3100. The suite uses the real database
and cleans up after itself.

What the e2e tests cover, mapped to the brief:

* **form vs tool**: same inputs, same slot ids, same errors for an ambiguous date, an invalid request and a past date,
* **two sessions, one slot**: the stale draft gets a conflict, keeps the original criteria and offers fresh slots,
* **confirm-only writes**: a draft (from the form *or* a tool) never creates a reservation,
* race (two confirms at once → one `201`, one `409`), double-click, superseded drafts, drafts belonging to another session.

## Project layout

```
app/
  page.tsx                   search form + assistant
  rooms/ , rooms/[slug]/     catalog, calendar
  book/[draftId]/            draft + confirmation screen
  reservations/              history
  login/ , register/         sign in, create account
  admin/                     blocked times
  api/                       slots/search, drafts, drafts/[id]/confirm, reservations, assistant, auth/*, admin/*
components/                  UI (ui/ = small shadcn-style primitives)
lib/
  validation.ts              Zod schemas, date parsing, slot ids, error type
  auth.ts                    password hashing (scrypt), session tokens
  session.ts                 guest + signed-in owner id, cookies
  services/                  search, drafts, reservations, blocks, accounts (shared by every entry point)
  assistant/                 schema, merge, model call, rule parser, conversation handling
  webmcp/                    tool definitions + registration
  db/                        Drizzle schema + client
drizzle/                     SQL migrations (0001_guards.sql = triggers)
scripts/                     migrate, seed, clear-user-data, screenshots, WebMCP probe
tests/unit , tests/e2e       Vitest and Playwright
docs/                        problem statement, WebMCP guide, screenshots
```

## Limits

* Accounts are basic: email and password only, with no email verification or password reset.
* Slots are one hour long, from 08:00 to 20:00, and can be booked up to 14 days ahead.
* Admin uses a single shared passcode, not user accounts.
* The assistant's rate limit is kept in memory, so it is per server instance.
* WebMCP is a preview API and may change. Only `lib/webmcp/` would need updating.

