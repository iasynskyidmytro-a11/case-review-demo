# Case Review Demo - plan

A small demo of one screen from an accounting workflow: an accountant opens a
case, goes through the review points the system raised, accepts or rejects
each suggested next step, and asks questions in a chat beside the list.

It is a portfolio demo, not a client project. The firm, the clients and the
figures are invented; the wording of the review points is illustrative, not
tax advice. It is built with an AI coding assistant: this plan first, then
small commits. Every stage that has a number, such as 1.7, is built in a
branch of its own and goes into `main` through one pull request that has
passed CI.

## What it shows

| Skill | Where to look |
|---|---|
| A typed client generated from an OpenAPI spec | `openapi/case-review.yaml` -> Orval -> the client in `lib/api/generated`, used through `lib/api`; CI fails when the generated client is stale |
| Building against a mock of the API | the mock is written from the same spec, and a contract test checks every answer of it against the spec; one setting points the client at a real server instead |
| Sign-in with Microsoft accounts | Microsoft Entra ID through Better Auth, plus a "Continue as demo user" entry |
| An accessible, fast, plain interface | keyboard-only use, focus handling, live regions; WCAG 2.2 AA is the target; an automated axe check |
| Tests | component tests (Vitest, Testing Library), the contract test, two end-to-end flows (Playwright) |
| Working with an AI coding agent | `AGENTS.md` - the rules the agent works by, the architecture rules among them; the repeatable commands in `.claude/skills/`; every change goes into `main` through a pull request that passes the same checks in CI; the history of small commits |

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
| A database or any other permanent storage on the server | nothing to keep for long: the session is a signed cookie, the demo data lives in the browser of the visitor. The sign-in library does keep records in the memory of the server process - see "Sign-in" |
| Dark theme, translations | one plain light theme, English, Australian date and money formats |
| Single-key shortcuts | they need a way to switch them off or remap them (WCAG 2.1.4), which means a settings screen |
| A screen-reader audit | not claimed; the README says what was checked and how |

## Screens

1. `/sign-in` - two entries (Microsoft, demo user) and a short note on what
   is kept: the name and email, with the network address and the browser of
   the session, in the session cookie and, until the server restarts, in its
   memory; the id of the Microsoft account, in that memory; the address and
   the browser of a demo session as well; nothing is stored for good.
2. `/cases/[caseId]` - header (client, year, progress), the review points, the
   chat beside them, the demo controls in a menu.
3. `/` redirects to the demo case. Not-found and error pages.

## Sign-in

- Accounts: work or school accounts of any organisation, and personal
  Microsoft accounts.
- Both entries end in the same kind of session: a signed cookie, no database.
  A session lasts 24 hours from the sign-in and is not extended by use.
- Only the name and the email are read from Microsoft: the scopes are
  `openid`, `profile` and `email`. No Microsoft Graph permission, no refresh
  token and no photo are asked for, and no Microsoft token is kept after the
  sign-in.
- An account that has no email address signs in as well. It gets a unique
  technical address in place of the email, and the interface never shows
  that address as the email of the user.
- The email is never proof of who the user is: Microsoft does not confirm
  it, and nothing is granted on the strength of it.
- Pages behind the sign-in are checked on the server. Signing out, or a
  session that has ended, leads back to the sign-in page and clears the demo
  data and the cached answers; signing in again starts from the starting set.
- A session also ends in a page that stays open. When its time is up, or
  when the user comes back to a tab after that, the page cancels what is
  running, clears the demo data and the cached answers and goes to the
  sign-in page. After that moment the mock stores nothing.
- The demo-user entry is switched by a setting that the server checks. When
  it is off, the address that creates a demo session does not exist.
- Secrets live in the settings of the host, never in the code.

How it is built:

- Better Auth 1.7.30 without a database, behind `lib/auth`; the screens do
  not import the library. This is the approved version: another one is taken
  only by agreement, by the rules of `AGENTS.md`, and after the tests of the
  ID token check have passed on it.
- Microsoft: the provider built into the library, with the `common` tenant.
  The ID token is checked before a session is made: signature, issuer,
  audience and time. The library does not do this by itself in this flow, so
  `lib/auth` calls the library's own `verifyProviderIdToken` from the
  `getUserInfo` option of the provider. When the check fails, no session is
  made, and there is no path around the check.
- Demo user: the `anonymous` plugin of the library, loaded only when the
  setting is on.
- The sign-in, demo and sign-out buttons call the standard addresses of the
  library through its own browser client, not through server actions: the
  rate limit built into the library counts only such calls.
- Sessions live in cookies and are checked on the server on every protected
  page. There is no database, no Redis and no other permanent storage. A
  session does not depend on one server process: every copy of the app that
  has the same secret accepts it, and a sign-in started on one copy can
  finish on another.
- The library is told not to keep the tokens of Microsoft: no account cookie
  (`storeAccountCookie: false`), and its documented hooks remove the tokens
  before a record is written.
- The server gives a page two things about its session: how long it still
  lasts, and a mark. The mark is a hash of the id the library gives the
  session, so it is the same at every check, different for every session,
  and none of the secrets of the session. The demo data in the browser is
  kept under it.
- The page counts the time that is left from the moment the number reaches
  it, and keeps the earliest end it was ever given. So it ends a session a
  little later than the server does, by the time the page took to load, and
  never earlier.

Known limits, accepted for a demo:

- `verifyProviderIdToken` is exported by the library but is not in its
  documentation. It is used in `lib/auth` only, and after every update of
  the library a test must show that broken tokens are still refused.
- The library keeps records of users, accounts and sessions in the memory of
  the server process. Records of users and accounts can stay until the
  process restarts, and every demo sign-in adds one.
- One session cannot be ended early from the server. A copy of the session
  cookie made before signing out stays valid until its 24 hours are over.
- The rate limit counts on each copy of the app separately.
- Two different Microsoft accounts with the same email address: the second
  one can be refused (`account_not_linked`).
- The administrators of another organisation can forbid its people to sign
  in to an app they do not know. The demo-user entry is their way in.
- A sign-out in one tab is not told to the other tabs. Another tab notices
  it at its next page load, or when the time of the session is up, and keeps
  its own demo data until then.

Still to check, on the trial deploy in stage 1: the header in which the host
gives the address of the visitor, set as the only one the rate limit trusts;
HTTPS and the cookie attributes in production; a real Microsoft sign-in on
the deployed app.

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
  and the header stays in place. This holds from 1024 px. Below that the
  page scrolls as one, header included: at 400% zoom a header that stays
  would take most of the screen.
- The two columns start at 64rem, which is 1024 px at the usual text size
  of a browser.
- Controls are at least 24 x 24 CSS px; a state is never shown by colour
  alone; `prefers-reduced-motion` is respected. So far nothing moves: the
  chat panel appears and goes at once.
- Browsers: current Chrome, Edge and Firefox. Safari is covered through the
  WebKit build of Playwright, which is close to Safari but is not Safari.
- Widths checked: 1440, 1280, 1024, 960, 768, 390 and 320 px.

## Look

One light theme, "navy bar and soft panels": a strict bar of the product on
top, and under it a quiet working surface of white panels on light grey.

- A navy bar holds the icon of the app with its name, and at the right the
  signed-in user with "Sign out".
- The page is light grey. The client and the financial year stand in a white
  card under the bar. The chat is a white panel with round corners; the
  review points lie on the page itself. The parts have space between them.
- From 1024 px the review points and the chat share the width that is left
  after that space as 65 to 35.
- The chat panel of a narrow screen looks like the chat column.
- The sign-in page and the page that says the demo cannot start have the
  same look: the icon and the name, and a white card on the grey page.

| Role | Colour |
|---|---|
| Brand: the bar, the main action | `#183B56`, on hover `#0F2A3F` |
| Success, and its surface | `#0B6B52` on `#E2F5ED` |
| Error, and its surface | `#9F2D2D` on `#FBEAEA` |
| Page | `#EDF1F5` |
| Surface, and the quieter one | `#FFFFFF`, `#F6F8FB` |
| Soft accent | `#E8EEF4` |
| Line, and the strong one | `#DCE3EA`, `#C3CBD6` |
| Text: main, secondary, muted | `#14202C`, `#465668`, `#64748B` |

- The colours are named by role in one place, `app/globals.css`. A
  component uses the name of a role and never a colour value.
- Navy is for the main action, a neutral look for the others. Green and red
  are kept for states, and a state is never shown by colour alone.
- System fonts. A card has corners of 12 px, a button of 8 px. An active
  button shows the pointer, an inactive one shows that it cannot be pressed.
- No gradients, no heavy shadows, no animation for decoration.
- The muted text is for the white surface only: on the grey page its
  contrast is 4.2 to 1, under the 4.5 that WCAG AA asks for.
- The strong line is enough around a button that has a label. Around a text
  field it is not: its contrast with white is 1.6 to 1, and the field of the
  chat in stage 3 needs a darker line.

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
and parsed by the generated client, not by code of our own. The reader hands
over the data of an event and not its name, so the data repeats the name in
`type`. After a break the reader does not connect a `POST` stream again by
itself: that is off unless a call passes `reconnect: true`, and the app never
passes it. Every message has an id, and the client makes the id of a message
of the user, so asking again for an answer cannot store that message twice. A
stream that ends without `done` is an error. The contract test also checks
the order and the content of the events.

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
| The chat panel is closed, or the width crosses 1024 px | nothing is lost: the history, the text being typed and an answer that is running stay as they were |

## Decisions

| Decision | Reason |
|---|---|
| Next.js 16 (App Router), React 19, TypeScript, Tailwind, Radix primitives | the same stack as my other project; Radix brings tested keyboard and focus behaviour |
| Orval generates the types and the `fetch` client from the spec. The generated files are committed, never edited by hand, and CI checks that they are current | it is maintained, it accepts the TypeScript of this project, and its client reads the answer stream as well, so no stream parser of our own is needed. The spec stays the single source |
| The generated client is given its transport once, in `lib/api`: a function from `Request` to `Response` | the mock of the demo, a test and a real server are connected in the same place, and the generated code does not know which one answers |
| One optional setting of the server, `API_BASE_URL`, chooses who answers the API client of a page: with none, the mock in the browser; with the address of an API, a server at that address, asked with `fetch`. The choice is made in one place, the provider around the case page. The interface has no switch for it, and no real server is connected | the demo needs no server for its data, and connecting one later changes a setting and not a screen. How that server learns who the user is belongs to the day it exists |
| The chat is shown in one of two places, a column from 1024 px and a panel below that, and is in the page once at a time. The panel is the Dialog of Radix behind our own `SidePanel` | one chat and not two copies of it; keeping the focus in a panel, Escape, the return of the focus and the page that does not scroll behind are the tested behaviour of the library, not code of our own. A closed panel is not in the page, so stage 3 keeps the state of the chat - the history, the draft and the running request - above both places |
| TanStack Query for server state. A query that failed is not asked again by itself, and a request or a change is sent whatever the browser says about the network | accept / reject shown at once and rolled back on failure is its standard case. A failure is shown at once with a way to try again, and the visitor decides. The mock needs no network, and a request to a server that cannot be sent has to fail: left to its default the library would wait, and the page would show neither a request nor a failure |
| The mock runs in the browser, as the transport of the typed client: a function from `Request` to `Response` | every visitor has their own data; no demo data is stored on a server; any host will do |
| The mock applies a change to the newest data in one step, after its delay, and never keeps a copy across a wait. Reset cancels what is still running, and an answer that comes late cannot bring old data back | the demo controls make requests slow on purpose, so two changes at once and a reset in the middle do happen |
| The mock of a page is started outside the render of React: in an effect, or by the first request when that comes earlier. When the browser refuses the session storage, the page says so and offers "Try again" and "Sign out"; no other storage takes its place. When the demo then starts, the focus goes to the heading of the page and the start is announced. A browser can need the page loaded again after the permission is given back, as Chrome does, and the message says so. The end of the session is watched outside the provider, so it comes on that page too | a render that React repeats or throws away writes nothing and registers nothing; and a demo that cannot keep its data says so instead of failing request by request |
| Demo data is kept in the session storage of the browser, with a version mark and the mark of the session | a reload keeps the work and a new visit starts clean; data of an older version, of another session, or data that cannot be read, is replaced by the starting set. A page takes the key over only when it opens the storage, and changes the data only while the key holds its own: a page of an old session can neither write over the data of a new one, nor remove it, nor take the key back |
| The mock logic is plain functions, used by the app and by the tests | the tests and the demo cannot drift apart |
| The contract test reads the spec itself and checks with Ajv, in strict mode: the real requests and answers of the mock, and the answer stream as it is sent | a second reading of the spec that does not go through the generator; a mock that drifts from the spec fails the test |
| The mock checks its requests by hand, a few fields each; the contract test compares these checks with the schemas of the spec | no schema library runs in the browser for two small request bodies, and the checks still cannot drift from the spec unseen |
| The mock can make the next chat answer fail, as it can the next save. No demo control shows it; the tests use it | the error event of the answer stream can be tested through the real mock |
| Better Auth without a database, set up as "Sign-in" describes | it meets what this plan asks of sign-in with its own settings, and no database is needed for this |
| A demo-user entry beside the Microsoft sign-in | some organisations do not let their people sign in to unknown apps; a visitor must always get in |
| Libraries that shape the architecture sit behind one module of ours: sign-in, the API client together with its reader of the answer stream, the demo data storage. Radix is used through our own interface components, TanStack Query through the hooks of a feature. React and Tailwind are used directly | replacing one of them changes one module, and nothing is wrapped for the sake of wrapping |
| Demo-only parts (the mock, the demo controls, the demo-user entry) live in their own folders and are switched by configuration | they can be removed without touching the screens |
| Pinned versions of supported releases that have been out for a while; the lockfile is committed, the Node version is fixed, CI runs `npm audit` | fewer surprises than with the newest ones, and a known state to return to |
| Nothing host-specific in the code, and a trial deploy in stage 1 | the host can be changed without a rewrite, and a problem with sign-in on the host shows early |
| A small, real set-up for the AI agent in the repository | it is how the project is built, so it is shown as it is: rules, commands and checks, nothing staged for show |
| Every numbered stage is built in a branch of its own and goes into `main` through one pull request. A large stage is split into small tasks, done one after another in that branch and committed after the review of the whole stage. The merge waits for a green CI run and for the owner | `main` always holds a state that has passed the checks, and a stage can be read and reviewed as one piece |
| MIT licence | a demo is meant to be read and reused |

## Stages

Tests and accessibility are part of every stage; stage 4 is the last look,
not the first.

| Stage | Done when |
|---|---|
| 1. Foundation | the hands-on check of sign-in is done; the rules file and the commands for the agent are in place; the spec is written and linted; the client is generated; the mock answers every request and passes the contract test; both sign-in entries and the protected pages work; the case page skeleton reads real data from the mock; CI is green; a trial deploy runs on the host |
| 2. Review points | accept, reject, undo, filter, progress, loading / error / retry, the demo controls; component tests; the list works with the keyboard |
| 3. Chat | history, streamed answer, Stop, Retry, errors, the history kept across a reload; the history, the draft and a running answer kept when the chat panel is closed and when the width crosses 1024 px; tests; the chat panel on narrow screens |
| 4. Final pass | both end-to-end flows; the axe check; the screen sizes; an error page and a not-found page of our own; README with screenshots and measured load numbers; the final deploy |

Done so far in stage 1: stage 1.1, the project scaffold with lint, the type
check and the build; stage 1.2, the hands-on check of sign-in with a personal
and a work Microsoft account; stage 1.3, the engineering tooling: the test
tools, CI and the commands for the agent; stage 1.4, sign-in: both entries,
the session check on the case page and sign-out, checked by hand on a local
run with a personal Microsoft account, a work one and one that has no email
address; stage 1.5, the API contract: the spec with its lint, the generated
client behind `lib/api` with the check that it is current, and the TanStack
Query provider around the case pages; stage 1.6, the mock of the API: the
starting set, the demo data in the session storage, all eight requests with
the answer stream, reset, slow requests and a save that fails, the end of a
session in the page, and the contract test; stage 1.7, the case page
skeleton, in four tasks: the API client of the page, with the mock behind
it unless `API_BASE_URL` is set, and the end of a session on every state of
the page; the header of the case, which asks the API for the client and the
financial year and has its loading, error and not-found states; the layout,
two columns from 1024 px and below that one column with the chat as a
panel, with a placeholder for the review points and for the chat; and the
tests of all of it in three browsers, with the look described under "Look"
and a message with "Try again" and "Sign out" for a browser that refuses
the session storage. The case page was checked by hand in Chrome, by the
steps in the README, in its present look; the README names what that check
did not show. The progress count of the header
comes with the list of review points.

Microsoft sign-in needs an app registration in Microsoft Entra, and it exists.
The sign-in is checked by hand, by the steps in the README: an automated test
cannot sign in to a real Microsoft account.

The two end-to-end flows, each with the axe check on its page:

| Flow | Steps |
|---|---|
| Review | sign in as the demo user -> accept -> reject -> a save that fails -> Retry -> Undo -> Reset |
| Chat | send -> streamed answer -> Stop -> send again -> reload -> the history is there -> sign out |
