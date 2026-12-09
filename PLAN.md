# Case Review Demo - plan

A small demo of one screen from an accounting workflow: an accountant opens a
case, goes through the review points the system raised, accepts or rejects
each suggested next step, and asks questions in a chat beside the list.

It is a portfolio demo, not a client project. The firm, the clients and the
figures are invented; the wording of the review points is illustrative, not
tax advice. It is built with an AI coding assistant: this plan first, then
small commits, each one checked in CI.

## What it shows

| Skill | Where to look |
|---|---|
| A typed client generated from an OpenAPI spec | `openapi/case-review.yaml` -> `openapi-typescript` -> `openapi-fetch`; CI fails when the generated types are stale |
| Building against a mock of the API | the mock is written from the same spec, and a contract test checks every answer of it against the spec; one setting points the client at a real server instead |
| Sign-in with Microsoft accounts | Microsoft Entra ID through Better Auth, plus a "Continue as demo user" entry |
| An accessible, fast, plain interface | keyboard-only use, focus handling, live regions; WCAG 2.2 AA is the target; an automated axe check |
| Tests | component tests (Vitest, Testing Library), the contract test, two end-to-end flows (Playwright) |
| Working with an AI coding agent | `AGENTS.md` - the rules the agent works by, the architecture rules among them; the repeatable commands in `.claude/commands/`; every change passes the same checks in CI; the history of small commits |

## In

- Sign-in page.
- One case page: case header, review points, chat.
- A review point: what was found, the figure and the document it comes from,
  the suggested next step, Accept / Reject (reject with an optional note), Undo.
- Filter (all / open / decided) and a progress count.
- Loading, empty and error states for every request. A failed save rolls back
  and offers Retry.
- Chat: history, a streamed answer, Stop, Retry after an error.
- Demo controls: put the data back, make requests slow, make the next save
  fail - so that the states above can be seen.
- The working set-up for the AI agent: one rules file and two or three
  commands that are really used. No more than this project needs.

## Left out on purpose

| Left out | Why |
|---|---|
| Dashboard of jobs, document upload, settings | one screen done properly instead of five done halfway |
| A real AI behind the chat | answers come from the mock; the subject is the interface around a streamed answer |
| A database and data on the server | nothing to keep: the session is a signed cookie, the demo data lives in the browser of the visitor |
| Dark theme, translations | one plain light theme, English, Australian date and money formats |
| Single-key shortcuts | they need a way to switch them off or remap them (WCAG 2.1.4), which means a settings screen |
| A screen-reader audit | not claimed; the README says what was checked and how |

## Screens

1. `/sign-in` - two entries (Microsoft, demo user) and one sentence on what is
   kept: the name and email in the session cookie, nothing stored.
2. `/cases/[caseId]` - header (client, year, progress), the review points, the
   chat beside them, the demo controls in a menu.
3. `/` redirects to the demo case. Not-found and error pages.

## Sign-in

- Accounts: work or school accounts of any organisation, and personal
  Microsoft accounts.
- Both entries end in the same kind of session: a signed cookie, no database.
- Only the name and the email are read from Microsoft. Nothing is stored, and
  no Microsoft token is kept after the sign-in. An account that has no email
  address signs in as well.
- Pages behind the sign-in are checked on the server. Signing out, or a
  session that has ended, leads back to the sign-in page and clears the demo
  data and the cached answers; signing in again starts from the starting set.
- The demo-user entry is switched by a setting that the server checks.
- Secrets live in the settings of the host, never in the code.

The hands-on check at the start of stage 1 covers: Microsoft sign-in without a
database; the demo-user entry without a database; one session mechanism for
both; no Microsoft token left after the sign-in; signing out, the end of a
session and the check of pages on the server; an account without an email
address. If Better Auth cannot do this in a plain, documented way, the
fallback is used: no database is added and no sign-in code of our own is
written to make it fit.

## Screen sizes

Built for a desk, where the app often shares the screen with Excel.

| Width | Layout |
|---|---|
| 1024 px and wider | two columns: review points and chat side by side |
| 320 - 1023 px (half of a wide screen, tablets, phones) | one column; the chat opens as a panel over the list |

- Smallest supported width: 320 CSS px, the same as 1280 px at 400% zoom
  (WCAG 1.4.10). Phones are not the target, but nothing breaks on them and
  nothing scrolls sideways.
- Text zooms to 200% without loss: sizes are in rem, no fixed pixel heights.
- Height: at 1366 x 768 the list and the chat scroll inside their own panels
  and the header stays in place.
- Controls are at least 24 x 24 CSS px; a state is never shown by colour
  alone; `prefers-reduced-motion` is respected.
- Browsers: current Chrome, Edge and Firefox. Safari is covered through the
  WebKit build of Playwright, which is close to Safari but is not Safari.
- Widths checked: 1440, 1280, 1024, 960, 768, 390 and 320 px.

## Keyboard and screen readers

- After Accept or Reject the focus moves to the next open point.
- Closing the chat panel returns the focus to the button that opened it;
  Escape closes it.
- Errors and finished actions are announced. A streamed answer is announced
  once, when it is complete, not word by word.
- The chat does not jump to the end while the user is reading earlier
  messages.
- A focused control is never hidden under the fixed header.

## API requests

Base path `/v1`, as in the spec. Errors use `application/problem+json`.

| Request | Purpose |
|---|---|
| `GET /cases/{caseId}` | the case header |
| `GET /cases/{caseId}/review-points` | the list |
| `PUT /cases/{caseId}/review-points/{pointId}/decision` | accept or reject; idempotent, so a retry is safe |
| `DELETE /cases/{caseId}/review-points/{pointId}/decision` | undo |
| `GET /cases/{caseId}/chat/messages` | the chat history |
| `POST /cases/{caseId}/chat/messages` | send a message; the answer comes as `text/event-stream` |
| `POST /cases/{caseId}/chat/messages/{messageId}/answer` | ask again for the answer to a message that is already there; the same stream |
| `POST /demo/reset` | put the demo data back |

The chat answer is a stream of events: `delta` (a piece of text), `done` and
`error`. It is read with `fetch`, because `EventSource` cannot send a `POST`,
and parsed by a maintained library, not by code of our own. Every message has
an id. A stream that ends without `done` is an error. The contract test also
checks the order and the content of the events.

## Chat behaviour

| Moment | What happens |
|---|---|
| Send | the message of the user appears at once |
| Streaming | the answer grows as the pieces arrive; Send turns into Stop |
| Stop | the request is cancelled; the part already received stays and is marked as stopped; nothing changes after the cancellation |
| Error, or a stream that ends without `done` | the part already received stays; the error is shown with Retry |
| Retry | the answer is asked for again by the id of the message; the message of the user is not sent twice |
| Reload | the finished history is back |
| Reset | a running answer is cancelled and the history is emptied |
| Second message while one is answered | not possible: one answer at a time |

## Decisions

| Decision | Reason |
|---|---|
| Next.js 16 (App Router), React 19, TypeScript, Tailwind, Radix primitives | the same stack as my other project; Radix brings tested keyboard and focus behaviour |
| `openapi-typescript` + `openapi-fetch` | types only, no generated runtime code to maintain; the spec stays the single source |
| TanStack Query for server state | accept / reject shown at once and rolled back on failure is its standard case |
| The mock runs in the browser, as the transport of the typed client: a function from `Request` to `Response` | every visitor has their own data; nothing is stored on a server; any host will do |
| The mock applies a change to the newest data in one step, after its delay, and never keeps a copy across a wait. Reset cancels what is still running, and an answer that comes late cannot bring old data back | the demo controls make requests slow on purpose, so two changes at once and a reset in the middle do happen |
| Demo data is kept in the session storage of the browser, with a version mark | a reload keeps the work and a new visit starts clean; data of an older version, or data that cannot be read, is replaced by the starting set |
| Mock Service Worker was considered for the mock and set aside | after a hard reload its worker stops answering until the next ordinary reload, and its worker file is not meant for production - a public demo cannot depend on that |
| The mock logic is plain functions, used by the app and by the tests | the tests and the demo cannot drift apart |
| Better Auth in its database-free mode. Stage 1 begins with a hands-on check of both entries; `next-auth` 4 is the fallback if the demo-user entry cannot be done without a database | recommended for new projects by the team that maintains Auth.js; no database is needed for this; the choice is checked before anything is built on it |
| A demo-user entry beside the Microsoft sign-in | some organisations do not let their people sign in to unknown apps; a visitor must always get in |
| Libraries that shape the architecture sit behind one module of ours: sign-in, the API client, the demo data storage, the stream reader. Radix is used through our own interface components, TanStack Query through the hooks of a feature. React and Tailwind are used directly | replacing one of them changes one module, and nothing is wrapped for the sake of wrapping |
| Demo-only parts (the mock, the demo controls, the demo-user entry) live in their own folders and are switched by configuration | they can be removed without touching the screens |
| Pinned versions of supported releases that have been out for a while; the lockfile is committed, the Node version is fixed, CI runs `npm audit` | fewer surprises than with the newest ones, and a known state to return to |
| Nothing host-specific in the code, and a trial deploy in stage 1 | the host can be changed without a rewrite, and a problem with sign-in on the host shows early |
| A small, real set-up for the AI agent in the repository | it is how the project is built, so it is shown as it is: rules, commands and checks, nothing staged for show |
| MIT licence | a demo is meant to be read and reused |

## Stages

Tests and accessibility are part of every stage; stage 4 is the last look,
not the first.

| Stage | Done when |
|---|---|
| 1. Foundation | the hands-on check of sign-in is done and its result is written into this plan; the rules file and the commands for the agent are in place; the spec is written and linted; types are generated; the mock answers every request and passes the contract test; the demo-user entry and the protected pages work; the case page skeleton reads real data from the mock; CI is green; a trial deploy runs on the host |
| 2. Review points | accept, reject, undo, filter, progress, loading / error / retry, the demo controls; component tests; the list works with the keyboard |
| 3. Chat | history, streamed answer, Stop, Retry, errors, the history kept across a reload; tests; the chat panel on narrow screens |
| 4. Final pass | both end-to-end flows; the axe check; the screen sizes; README with screenshots and measured load numbers; the final deploy |

Microsoft sign-in needs an app registration in Microsoft Entra. It is wired in
the stage in which the registration becomes available, and it is checked by
hand: an automated test cannot sign in to a real Microsoft account.

The two end-to-end flows, each with the axe check on its page:

| Flow | Steps |
|---|---|
| Review | sign in as the demo user -> accept -> reject -> a save that fails -> Retry -> Undo -> Reset |
| Chat | send -> streamed answer -> Stop -> send again -> reload -> the history is there -> sign out |
