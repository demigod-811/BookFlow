# Problem statement: Agent-ready booking website with WebMCP

Build a booking portal for a shared space (a campus studio or coworking room). People filter availability and
confirm reservations. A built-in AI assistant turns requests like *"find a room for four after 3 pm"* into
structured searches. The same search and booking-draft actions are exposed to a browser agent through **WebMCP**.

This file restates the brief and says where each point lives in the code. Ticked = done.

## Must requirements

| # | Requirement | Status | Where |
|---|---|---|---|
| 1 | Searchable catalog | ✅ | `app/rooms/page.tsx`, `lib/services/rooms.ts` |
| 2 | Availability calendar | ✅ | `app/rooms/[slug]/page.tsx`, `components/calendar-grid.tsx`, `lib/services/slots.ts` |
| 3 | Booking confirmation screen | ✅ | `app/book/[draftId]/page.tsx`, `components/draft-confirm.tsx` |
| 4 | Reservations history | ✅ | `app/reservations/page.tsx` |
| 5 | Prevent double booking **in the database** | ✅ | partial unique index in `lib/db/schema.ts` + trigger in `drizzle/0001_guards.sql` |
| 6 | Two-turn booking assistant, model extracts date / time / capacity into a validated schema | ✅ | `lib/assistant/schema.ts`, `model.ts` |
| 7 | Store unresolved fields, merge only the supplied values on the reply | ✅ | `lib/assistant/merge.ts`, `assistant_conversations` table |
| 8 | Search current inventory through the backend and use the returned slot ids to fill the draft | ✅ | `lib/assistant/converse.ts` → `searchSlotsByCriteria` → `POST /api/drafts` |
| 9 | Two browser-side WebMCP tools registered through `document.modelContext` (search slots, prepare draft from a slot) | ✅ | `lib/webmcp/tools.ts`, `components/webmcp-provider.tsx` |
| 10 | Tools reuse the website's backend and validation | ✅ | tools call `/api/slots/search` and `/api/drafts`, the same routes the forms use |
| 11 | Draft shown on the page, explicit confirmation click needed to write a reservation | ✅ | tools can only create drafts; only `POST /api/drafts/:id/confirm` writes |
| 12 | Feature-detect WebMCP so the site and assistant work in other browsers | ✅ | `registerWebMcp()` checks `document.modelContext?.registerTool` |
| 13 | Document the WebMCP test configuration | ✅ | [`docs/WEBMCP.md`](./WEBMCP.md) |
| 14 | Test the same inputs against the form and the tool path: ambiguous date, invalid request, slot taken after the draft was created | ✅ | `tests/e2e/webmcp.spec.ts`, `tests/e2e/conflict.spec.ts` |

## Optional features

| Feature | Status | Where |
|---|---|---|
| Availability form exposed as a declarative WebMCP tool | ✅ | `components/search-form.tsx` (`toolname`, `tooldescription`, `toolautosubmit`) |
| Accessible filters for equipment / room layout | ✅ | catalog filters (`app/rooms/page.tsx`) and the search form |
| Admin view for blocked times | ✅ | `app/admin/page.tsx`, `lib/services/blocks.ts` |

## Acceptance criteria

1. **Incomplete request → one follow-up → original constraints preserved; slot ids match the normal form.**
   Covered by the merge tests in `tests/unit/assistant.test.ts` (earlier values survive a reply) and by the shared search code the form uses. Try it by hand with the steps in the README.
2. **In a WebMCP-enabled Chromium, discover and invoke the two native tools; a draft appears; the reservation is only saved after confirmation.**
   Manual DevTools steps are in `docs/WEBMCP.md`. `tests/e2e/webmcp.spec.ts` checks the tools through a stand-in for `document.modelContext`.
3. **Confirm the same slot from two sessions; the stale draft detects the conflict and offers fresh availability while keeping the original criteria.**
   `tests/e2e/conflict.spec.ts` ("two sessions, one slot").

## Recommended stack (what this project uses)

Next.js App Router · React · TypeScript · Tailwind CSS · shadcn/ui-style components · Route Handlers with Zod ·
PostgreSQL on Neon with Drizzle ORM · Vercel AI SDK with Zod (Gemini) · Chromium WebMCP preview · Playwright.
