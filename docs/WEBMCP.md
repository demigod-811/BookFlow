# WebMCP: setup, tools and how it was tested

WebMCP lets a page hand tools to a browser agent. BookFlow registers two imperative tools from the root layout and
exposes the search form as a declarative tool.

## Tools

| Tool | Kind | What it does | Writes data? |
|---|---|---|---|
| `search_available_slots` | imperative (`document.modelContext.registerTool`) | Searches free one-hour slots. Calls `POST /api/slots/search`. | No (`readOnlyHint: true`) |
| `prepare_booking_draft` | imperative | Creates a **draft** for a `slotId` returned by the search. Calls `POST /api/drafts`, then the page opens `/book/<draftId>`. | A draft only. Never a reservation. |
| `search_availability_form` | declarative (`<form toolname=… tooldescription=… toolautosubmit>`) | The home page search form. The browser fills the fields, the submit handler answers with `event.respondWith(...)`. | No |

The tools run in the user's own browser session, so if the person is signed in the draft belongs to their account,
otherwise to their guest session. They can't see or touch anyone else's drafts.

A reservation is written by exactly one endpoint, `POST /api/drafts/:id/confirm`, and the only caller is the
**Confirm booking** button. There is no tool for it on purpose.

Input schema of `search_available_slots`:

```json
{
  "type": "object",
  "properties": {
    "date":      { "type": "string", "description": "YYYY-MM-DD, or today / tomorrow" },
    "fromHour":  { "type": "integer", "minimum": 0, "maximum": 23 },
    "capacity":  { "type": "integer", "minimum": 1, "maximum": 20 },
    "equipment": { "type": "array", "items": { "enum": ["projector", "whiteboard", "video-call", "sound-system", "standing-desks", "step-free"] } },
    "layout":    { "enum": ["boardroom", "classroom", "u-shape", "open-plan", "pod"] },
    "roomSlug":  { "type": "string" }
  },
  "required": ["date"]
}
```

Errors are returned as data (`{ ok: false, error: { code, message, issues } }`) so an agent can read why a call failed and
retry. The error codes are the same ones the website shows.

## Feature detection

`lib/webmcp/tools.ts` only registers if `document.modelContext.registerTool` exists. In any other browser nothing is
registered, the footer says "WebMCP not available in this browser", and the whole site plus the built-in assistant keep
working (covered by the `feature detection` tests).

## Browser configuration

The API is still an early preview and has changed between Chrome versions
([API updates](https://developer.chrome.com/docs/ai/webmcp/updates)). What this project relies on:

* `document.modelContext` as the entry point (the older `navigator.modelContext` was removed in Chrome 152),
* `registerTool(tool, { signal })`, where aborting the signal unregisters the tool,
* `getTools()` / `executeTool()` for discovery and invocation in tests.

**Chrome / Chromium**

1. Use a recent Chrome (Canary or Dev is safest; I tested on Chromium 159, the build bundled with Playwright 1.5x).
2. Open `chrome://flags/#enable-webmcp-testing`, set it to **Enabled**, relaunch.
   (Alternative when launching from a terminal: `chrome --enable-features=WebMCP`.)
3. Open the app on `http://localhost:3000`. `localhost` counts as a secure context, which WebMCP needs.
4. The footer should read **"WebMCP tools registered"** with a green dot.

**Playwright Chromium** has no flag UI, but it can be launched with `--enable-features=WebMCP`.
`node scripts/probe-webmcp.mjs` prints which flag combinations expose `document.modelContext`
on your Chromium build (I found that `WebMCPTesting` alone is not enough on 159, `WebMCP` is).

## Trying it by hand in DevTools

With the flag on and the app open:

```js
// 1. discover
const tools = await document.modelContext.getTools();
tools.map(t => t.name);
// ['search_available_slots', 'prepare_booking_draft', 'search_availability_form']  (the last one only on the home page)

// 2. search
const find = tools.find(t => t.name === 'search_available_slots');
const res = JSON.parse(await document.modelContext.executeTool(find, { date: 'tomorrow', fromHour: 15, capacity: 4 }));
res.slots.map(s => s.slotId);

// 3. prepare a draft from the first slot (the page jumps to the review screen)
const draftTool = tools.find(t => t.name === 'prepare_booking_draft');
await document.modelContext.executeTool(draftTool, { slotId: res.slots[0].slotId, criteria: res.criteria });
```

Then check the three things the brief cares about:

1. the review screen shows the draft with a yellow **"Draft – not booked yet"** badge,
2. *My reservations* is still empty,
3. only after typing a name and pressing **Confirm booking** does a reservation appear.

You can also point an agent at it, for example the *Model Context Tool Inspector* extension or Google's example agent
extension that the Chrome docs link to. They see the same tools.

## Test configuration

| Layer | Command | What it is |
|---|---|---|
| Unit | `npm test` | Vitest: date parsing, validation, slot ids, assistant extraction and merge logic |
| E2E | `npx playwright test` | Form-versus-tool comparison and booking conflicts. The WebMCP spec installs a small stand-in for `document.modelContext` that records `registerTool` calls and lets the test call `execute` |

Notes for running the e2e tests:

* They start their own server on port **3100** with `ASSISTANT_MODE=rules`, so the tests never depend on what a language
  model answers. Stop `npm run dev` first (Next only allows one dev server per folder).
* They use the real database. Each test books slots 5–8 days ahead and cancels what it created.

## Same inputs, both paths

`tests/e2e/webmcp.spec.ts` feeds identical inputs to the search **form** (typing in the page) and to the **tool**
(`execute`), and compares:

| Case | Input | Form result | Tool result |
|---|---|---|---|
| Valid search | `date = today+5, fromHour 15, capacity 4` | list of slots | the same slot ids, in the same order |
| **Ambiguous date** | `date = "03/04/2030"` | red box, code `AMBIGUOUS_DATE`, "could mean 3 April 2030 or 4 March 2030" and two buttons to pick one | `{ ok: false, error.code: "AMBIGUOUS_DATE" }` with the same message |
| **Invalid request** | `capacity = 25` (largest room holds 20) | `INVALID_REQUEST`, "Capacity must be at most 20." | `{ ok: false, error.code: "INVALID_REQUEST", issues: [{ field: "capacity" }] }` |
| Past date | `date = "2020-01-01"` | `DATE_OUT_OF_RANGE` | `DATE_OUT_OF_RANGE` |

Both paths hit the same API route, which runs the same Zod schema and `parseDateInput`, so they cannot drift apart.

`tests/e2e/conflict.spec.ts` covers the **slot taken after the draft was created** case:

1. Session A drafts slot X through the form. Session B drafts the same slot through the tool.
2. A confirms. B presses Confirm on the now stale draft.
3. B sees "That slot was taken", the original search (`from 5:00 PM · 4+ people`) is still shown, and fresh slots are
   offered. The taken slot is not among them, and the list equals what a new search returns.
4. B picks one of the offered slots and books it.

There is also a race test: two confirmations for the same slot sent at the same moment return `201` and `409`, never two
`201`s. That is the database index doing its job, not application code.

## Things I'd flag

* The preview API will keep moving. If a Chrome update renames something, `lib/webmcp/tools.ts` and
  `lib/webmcp/types.ts` are the only files that touch it.
* `executeTool()` returns a JSON string in the Chromium build I used; the tests accept either a string or an object.
* The declarative tool relies on the browser filling the form and firing a normal `submit` event. React inputs are
  uncontrolled for that reason.
