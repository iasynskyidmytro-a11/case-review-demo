# Case Review Demo - plan

A small demo of one screen from an accounting workflow: an accountant opens a
case, goes through the review points the system raised, accepts or rejects
each suggested next step, and asks questions in a chat beside the list.

It is a portfolio demo, not a client project. The firm, the clients and the
figures are invented; the wording of the review points is illustrative, not
tax advice. It is built with an AI coding assistant: this plan first, then
small commits. Every stage that has a number, such as 1.7, is built in a
branch of its own and goes into `main` through one pull request that has
passed CI. The tasks of the stages and their criteria are in
[docs/DEVELOPMENT-ARCHIVE.md](docs/DEVELOPMENT-ARCHIVE.md).

## What it shows

| Engineering practice | Where to look |
|---|---|
| A typed client generated from an OpenAPI spec | `openapi/case-review.yaml` -> Orval -> the client in `lib/api/generated`, used through `lib/api`; CI fails when the generated client is stale |
| Building against a mock of the API | the mock is written from the same spec, and a contract test checks every answer of it against the spec; one setting points the client at a real server instead |
| Sign-in with Microsoft accounts | Microsoft Entra ID through Better Auth, plus a "Continue as demo user" entry |
| An accessible, fast, plain interface | keyboard-only use, focus handling, live regions; WCAG 2.2 AA is the target; an automated axe check; the Lighthouse numbers in `README.md` |
| Tests | component tests (Vitest, Testing Library), the contract test, two end-to-end flows (Playwright) |
| Keeping secrets out of the repository | gitleaks in CI reads every commit; the Git hooks in `.githooks/` check a commit before it is made and before it is pushed |
| Working with an AI coding agent | `AGENTS.md` - the rules the agent works by, the architecture rules among them; the repeatable commands in `.claude/skills/`; every change goes into `main` through a pull request that passes the same checks in CI; the history of small commits |

## In

- Sign-in page.
- One case page: case header, review points, chat.
- A not-found page and an error page of our own.
- A review point: what was found, the figure and the document it comes from,
  the suggested next step, Accept / Reject (reject with an optional note), Undo.
- Filter (all / open / decided) and a progress count.
- Loading, empty and error states for every request. A failed save rolls back
  and offers Retry.
- Chat: history, a streamed answer, Stop, and "Try again" after an error,
  after Stop and after a reload. The text of an answer can be copied. In
  the demo a prepared answer can name
  phrases of its text that are picked as the next message, and the chat
  has three jokes.
- Demo controls: put the data back, make requests slow, make the next save
  or the next chat answer fail - so that the states above can be seen.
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
| A screen-reader audit | not claimed; `docs/TESTING.md` says what the accessibility checks cover |

## Screens

1. `/sign-in` - two entries (Microsoft, demo user) and a short note on what
   is kept: the name and email, with the network address and the browser of
   the session, in the session cookie and, until the server restarts, in its
   memory; the id of the Microsoft account, in that memory; the address and
   the browser of a demo session as well; nothing is stored for good.
2. `/cases/[caseId]` - header (client, year, progress), the review points, the
   chat beside them, the demo controls in a panel. Only the demo case
   exists: another case id answers 404.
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
- A sign-in that is running is shown, and another press does nothing until
  it has ended. A sign-in that did not work leads back to the sign-in page
  with a plain message - cancelled at Microsoft, too many attempts, or a
  failure - and the visitor can try again at once. A sign-out that did not
  work changes nothing.
- The case page shows the name of the user and "Sign out". An account with
  no name is shown as "Signed-in user". No email address and no id is
  shown.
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
- The rate limit lets three sign-in requests through from one address in
  ten seconds. It counts by the address of the visitor, so it works as
  meant only when `TRUSTED_IP_HEADER` names the header the host really
  sets. Requests with no usable address are not let off: they all share one
  counter.
- Two different Microsoft accounts with the same email address: the second
  one can be refused (`account_not_linked`).
- The administrators of another organisation can forbid its people to sign
  in to an app they do not know. The demo-user entry is their way in.
- A sign-out in one tab is not told to the other tabs. Another tab notices
  it at its next page load, or when the time of the session is up, and keeps
  its own demo data until then.

A host has to give the app three things: HTTPS, the Node.js line the
project fixes, and a header with the address of the visitor, which
`TRUSTED_IP_HEADER` names as the only one the rate limit trusts. On any
host a server must not start with a setting that is missing or not valid.
Deployment is a task of its own, outside this plan: how the app is hosted
is in `docs/ARCHITECTURE.md`, "Deployment".

## Case header

The header of the case page shows what `GET /cases/{caseId}` answers with.

- The name of the client is the main heading of the page. The financial
  year is shown with its dates, as the spec defines it: 2025 is 1 July 2024
  to 30 June 2025.
- Until the answer comes the heading reads "Case", and a status line says
  that the case is loading. The server sends the page in this state: in the
  demo the mock answers in the browser only.
- A case the API does not have is said in words. A 404 is an answer and not
  a failure, so there is no button to ask again. The same holds for the
  list of review points and for the history of the chat.
- Every other status, one the spec does not name among them, and a request
  that got no answer are a failure. It is shown at once, with "Try again",
  and is not asked again by itself.
- "Try again" stays in its place, inactive, while the case is asked for
  again, so the keyboard focus is not lost. A failure that comes back is
  announced again. When the case comes, the button goes and the focus moves
  to the heading, unless the user has moved it to another control in the
  meantime. The page is not scrolled to the heading.
- Only the answer to that button moves the focus. A request the page
  repeats by itself keeps the case on the screen while it runs and when it
  fails, and moves no focus.
- The request carries the id of the route, and it is cancelled when the
  header leaves the page before the answer.
- The failure and the case that was not found are announced as alerts, the
  loading as a status.
- The header has a place beside the name of the client and does not know
  what the page puts there: the progress count stands in it.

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
- The chat panel takes the whole width on a phone and stands at the right
  edge of a wider screen. Escape, "Close" and a press beside the panel
  close it. A panel that is open when the screen gets wide goes, and does
  not come back by itself when the screen is narrow again.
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
- A review point is a white card with the strong line around it, so that it
  does not run into the grey page. The column of the cards keeps them off
  its scrollbar. On the left of a card stand the title, with the state of
  the decision beside it, what was found, and the suggested next step; the
  note of a rejection and the buttons of a decision belong under that step.
  On the right, on a light grey column, stand the figure and the document it
  comes from, so they line up from card to card. The card follows its own
  width, not the width of the window: in a narrow card that column is a band
  across the card, between what was found and the suggested step, and the
  state moves under the title.
- In the chat a message of the user stands at the right, on the soft
  accent, and an answer at the left, white with the strong line around it.
  Each has above it, in words, who wrote it, and its corner on that side is
  the small one. A chat with no messages says so in the middle of the list,
  under a small picture; in the demo a first message of the assistant
  stands there in its place. What belongs to an answer stands under it, at the
  left: that it is being written, that it was stopped, that it failed, and
  "Try again".
- A phrase of an answer that can be picked as the next message is a small
  label inside the text: the strong line around it, the quieter surface
  under it, its words in the colour of the brand. A mark that stands right
  after it, such as a comma, stays on its line.
- A message of the assistant has a small button with a picture of two
  sheets at its top right corner: on the line of "Assistant", in line with
  the right edge of the answer, so it never lies over the text. It is
  always there. After a copy the picture is a tick for two seconds.
- An answer that is a dialogue has the name of each speaker in bold at the
  left, and what the speakers say in one column beside the names. A line
  that nobody says runs across the whole width.
- Under the messages a strong line runs across the chat, and under it
  stands the message field: its label, the field, and below it a hint at
  the left with "Send" at the right. The field is one line high and grows
  with its text up to about six lines; a longer text scrolls inside it.

| Role | Colour |
|---|---|
| Brand: the bar, the main action | `#183B56`, on hover `#0F2A3F` |
| Success, and its surface | `#0B6B52` on `#E2F5ED` |
| Error, and its surface | `#9F2D2D` on `#FBEAEA` |
| A point that waits for a decision, and its surface | `#92600A` on `#FFF4D6` |
| Page | `#EDF1F5` |
| Surface, and the quieter one | `#FFFFFF`, `#F6F8FB` |
| Soft accent | `#E8EEF4` |
| Line, and the strong one | `#DCE3EA`, `#C3CBD6` |
| Line of a text field | `#64748B` |
| Text: main, secondary, muted | `#14202C`, `#465668`, `#64748B` |

- The colours are named by role in one place, `app/globals.css`. A
  component uses the name of a role and never a colour value.
- Navy is for the main action, a neutral look for the others. Green, red and
  amber are kept for states: green for what is accepted, red for what is
  rejected and for an error, amber for a review point that still waits for a
  decision. A state is never shown by colour alone.
- The amber is for the mark of that state only: no card and no part of a
  card takes it. Its text on its surface has a contrast of 4.9 to 1.
- System fonts. What is emphasised - a button, the suggested next step, a
  document, a count - is semibold: the system font of Windows has no medium
  weight, and browsers put different weights in its place. A card has
  corners of 12 px, a button of 8 px. An active
  button shows the pointer, an inactive one shows that it cannot be pressed.
- The focus ring is navy on a light surface and white on the navy bar.
- No gradients, no heavy shadows, no animation for decoration.
- A list that scrolls keeps room for its scrollbar, so nothing changes its
  width when the scrollbar comes or goes.
- With forced colours, as in a contrast theme of Windows, the browser takes
  the backgrounds of the page away. A control that is told by its
  background keeps a shape then: a main button an outline, the chosen
  filter a tick with the colours of a selection, a switch its track and
  its knob.
- The muted text is for the white surface only: on the grey page its
  contrast is 4.2 to 1, under the 4.5 that WCAG AA asks for.
- The strong line is enough around a button that has a label. Around a text
  field it is not: its contrast with white is 1.6 to 1. A text field has a
  line of a role of its own, 4.8 to 1 against white. The note of a rejection
  is the first field that has it.

## Keyboard and screen readers

- After Accept or Reject the focus moves to the heading of the next open
  point, not to one of its buttons.
- What ends later, such as an answer or a save, does not take the focus from
  a control the user has moved to in the meantime.
- Closing the chat panel returns the focus to the button that opened it;
  Escape closes it.
- Errors and finished actions are announced. A streamed answer is announced
  once, when it is complete, not word by word.
- The chat does not jump to the end while the user is reading earlier
  messages.
- A focused control is never hidden under the fixed header.
- A choice of the filter is named by the words that are shown and then by
  what is counted, as "Open 4 points". A phrase of an answer that can be
  picked is named by its own words, and says what a press does: "Puts this
  phrase into the message field."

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
| Send | Enter or "Send" sends the message, and Shift+Enter starts a new line; the message of the user appears at once |
| Streaming | the answer grows as the pieces arrive; Send turns into Stop |
| Stop | the request is cancelled; the part already received stays and is marked as stopped; nothing changes after the cancellation |
| Error, or a stream that ends without `done` | the part already received stays; the error is shown with "Try again" |
| Try again | offered under the last question when it has no answer and no answer is running: after an error, after Stop and after a reload. The answer is asked for again by the id of the message and takes the place of the part that was received before; the message of the user is not stored twice |
| Reload | the finished history is back; the part of an answer that was stopped or has failed is not |
| Reset | a running answer is cancelled, the history is emptied and the text being typed is cleared; what was shown of a copy goes |
| Second message while one is answered | not possible: one answer at a time |
| The chat of the demo is opened | the answer that offers a joke and two topics stands there as the first message, before anything is asked |
| A phrase of a demo answer is pressed | the phrase is put into the message field, which gets the focus; nothing is sent |
| "Copy response" is pressed | the whole text of the answer is put on the clipboard, plain and with its line breaks; for two seconds the button shows a tick and is named "Copied", and that is announced. When the browser refuses, the button stays as it was, and under its line the message "Couldn't copy. Try again." stands until a copy works |
| The chat panel is closed, or the width crosses 1024 px | nothing is lost: the history, the text being typed and an answer that is running stay as they were. An answer that ends while the panel is closed is not announced and puts no mark on "Open chat": it is there when the panel is opened |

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
| The mock can make the next chat answer fail, as it can the next save, and the demo controls have a switch for each | the error event of the answer stream is tested through the real mock, and a visitor can see an answer that fails and its "Try again" |
| Better Auth without a database, set up as "Sign-in" describes | it meets what this plan asks of sign-in with its own settings, and no database is needed for this |
| A demo-user entry beside the Microsoft sign-in | some organisations do not let their people sign in to unknown apps; a visitor must always get in |
| Libraries that shape the architecture sit behind one module of ours each: sign-in, the API client together with its reader of the answer stream, the demo data storage. Other libraries are not wrapped for the sake of wrapping; `AGENTS.md`, "Architecture", says how each of them is used | replacing one of them changes one module, and nothing is wrapped for the sake of wrapping |
| Demo-only parts (the mock, the demo controls, the demo-user entry) live in their own folders and are switched by configuration | removing one changes only the places in `app/` that put a page together, the sign-in screen among them, and no independent feature |
| Pinned versions of supported releases that have been out for a while; the lockfile is committed, the Node version is fixed, CI runs `npm audit` | fewer surprises than with the newest ones, and a known state to return to |
| Nothing host-specific in the code | the host can be changed without a rewrite |
| A scan for secrets at three points: gitleaks in CI on every commit, a pinned release whose checksum is checked, and the Git hooks in `.githooks/` before a commit and before a push. The hooks take private rules of the developer from a folder outside the repository. Every check fails closed | CI is the check that nobody can skip; the hooks stop a secret before it leaves the computer. Private rules stay private, and a check that cannot run refuses instead of letting a commit through |
| A small, real set-up for the AI agent in the repository | it is how the project is built, so it is shown as it is: rules, commands and checks, nothing staged for show |
| Every numbered stage is built in a branch of its own, in small tasks, and goes into `main` through one pull request that waits for a green CI run and for the owner. The steps are in `AGENTS.md`, "How the work goes" | `main` always holds a state that has passed the checks, and a stage can be read and reviewed as one piece |
| MIT licence | a demo is meant to be read and reused |

## Stages

Tests and accessibility are part of every stage; stage 4 is the last look,
not the first. Deployment is no stage: it is a task of its own, outside
this plan of development.

Status of the plan: Completed. A status says that a stage is built and that
its checks have passed. It does not say that a pull request is merged: the
merge and a green run of CI on GitHub are conditions of the integration,
set in `AGENTS.md`, "How the work goes".

| Stage | Done when | Status |
|---|---|---|
| 1. Foundation | the hands-on check of sign-in is done; the rules file and the commands for the agent are in place; the spec is written and linted; the client is generated; the mock answers every request and passes the contract test; both sign-in entries and the protected pages work; the case page skeleton reads real data from the mock; CI is green | PASS |
| 2. Review points | accept, reject, undo, filter, progress, loading / error / retry, the demo controls; component tests; the Review end-to-end flow; the list works with the keyboard | PASS |
| 3. Chat | history, streamed answer, Stop, Retry, errors, the history kept across a reload; the history, the draft and a running answer kept when the chat panel is closed and when the width crosses 1024 px; tests; the chat panel on narrow screens | PASS |
| 4. Final pass | both end-to-end flows pass, the Review flow as stage 2 wrote it and not written again; the axe check; the screen sizes, among them the wrap of an answer with phrases, in which no mark after a phrase starts a line; an error page and a not-found page of our own; README with measured load numbers | PASS |

A task outside the stages:

| Task | Done when | Status |
|---|---|---|
| Secret scanning in CI and Git hooks | CI scans every commit with gitleaks and fails on a finding and on a scan that cannot run; `.githooks/` refuse a secret, an author address that is not a GitHub noreply one, a file under `internal/`, and a match of the private rules where they are set up, before a commit and again before a push; every check fails closed; the check by hand of the Git hooks in `docs/TESTING.md` passes | PASS on the computer of the owner; its run in CI is shown by its pull request |

The four stages are done. How each of them is split into tasks, with the
criteria that say when a task is done, is in
[docs/DEVELOPMENT-ARCHIVE.md](docs/DEVELOPMENT-ARCHIVE.md). Those criteria
stay in force: a later change is checked against them.

Microsoft sign-in needs an app registration in Microsoft Entra, and it exists.
The sign-in is checked by hand, by the steps in `docs/TESTING.md`: an
automated test cannot sign in to a real Microsoft account.

The two end-to-end flows, each with the axe check on its page:

| Flow | Steps |
|---|---|
| Review | sign in as the demo user -> accept -> reject -> a save that fails -> Retry -> Undo -> Reset |
| Chat | the first message and a phrase picked from it -> send -> streamed answer -> Stop -> send again -> an answer that fails -> Try again -> a copy that is refused -> reload -> the history is there -> Reset -> on a narrow screen, the panel closed while an answer comes -> sign out |
