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

| Engineering practice | Where to look |
|---|---|
| A typed client generated from an OpenAPI spec | `openapi/case-review.yaml` -> Orval -> the client in `lib/api/generated`, used through `lib/api`; CI fails when the generated client is stale |
| Building against a mock of the API | the mock is written from the same spec, and a contract test checks every answer of it against the spec; one setting points the client at a real server instead |
| Sign-in with Microsoft accounts | Microsoft Entra ID through Better Auth, plus a "Continue as demo user" entry |
| An accessible, fast, plain interface | keyboard-only use, focus handling, live regions; WCAG 2.2 AA is the target; an automated axe check; the Lighthouse numbers in `README.md` |
| Tests | component tests (Vitest, Testing Library), the contract test, two end-to-end flows (Playwright) |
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

Still to check, on a deployed app: the header in which the host gives the
address of the visitor, set as the only one the rate limit trusts; HTTPS
and the cookie attributes in production; a real Microsoft sign-in on the
deployed app; that the host builds and runs the app on the Node.js line the
project fixes; that a server with a wrong setting does not start there.
Deployment is a task of its own, outside this plan.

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

The sub-stages of stage 1:

| Sub-stage | State |
|---|---|
| 1.1 The project scaffold, with lint, the type check and the build | done |
| 1.2 The hands-on check of sign-in with a personal and a work Microsoft account | done |
| 1.3 The engineering tooling: the test tools, CI and the commands for the agent | done |
| 1.4 Sign-in: both entries, the session check on the case page and sign-out | done |
| 1.5 The API contract: the spec with its lint, the generated client behind `lib/api` with the check that it is current, and the TanStack Query provider around the case pages | done |
| 1.6 The mock of the API: the starting set, the demo data in the session storage, all eight requests with the answer stream, reset, slow requests and a save that fails, the end of a session in the page, and the contract test | done |
| 1.7 The case page skeleton: the API client of the page, with the mock behind it unless `API_BASE_URL` is set; the header of the case; the layout; a message with "Try again" and "Sign out" for a browser that refuses the session storage | done |

The four stages are done. The tasks of stages 2, 3 and 4 are below.

Microsoft sign-in needs an app registration in Microsoft Entra, and it exists.
The sign-in is checked by hand, by the steps in `docs/TESTING.md`: an
automated test cannot sign in to a real Microsoft account.

The two end-to-end flows, each with the axe check on its page:

| Flow | Steps |
|---|---|
| Review | sign in as the demo user -> accept -> reject -> a save that fails -> Retry -> Undo -> Reset |
| Chat | the first message and a phrase picked from it -> send -> streamed answer -> Stop -> send again -> an answer that fails -> Try again -> a copy that is refused -> reload -> the history is there -> Reset -> on a narrow screen, the panel closed while an answer comes -> sign out |

## Stage 2: the tasks

Stage 2 is done: its five tasks are in `main`. What was decided for them
still holds, and a later change is checked against it.

| Task | State |
|---|---|
| 2.1 The list: asking for it and showing it | done |
| 2.2 Decisions: Accept, Reject with a note, Undo, failures | done |
| 2.3 The filter and the progress count | done |
| 2.4 The demo controls | done |
| 2.5 Putting it together, and the accessibility check | done |

Decided for the whole stage:

- A review point and a decision have the types of the generated client. The
  feature has no models of its own.
- A decision is shown at once. The list on the screen is the last answer of
  the API with the saves that are still running laid over it; a copy of the
  whole list is never put back. So rolling one point back cannot undo a
  change to another, and an answer that comes late cannot wipe a save.
- One save at a time for a point. Different points are saved side by side.
- A save that was cancelled, by Reset or by the end of the session, is not a
  failure: it is rolled back and no error is shown.
- Only the status that is expected is a success: 200 for a save, 204 for an
  undo.
- The progress count is a component of `features/review-points`. The page
  puts it into the header of the case, so `features/case` imports no other
  feature.
- No new dependency. The filter is the radio buttons of the browser, the
  demo controls are in the `SidePanel` that is there, and an amount is
  formatted by `Intl`.
- The demo controls are shown only when the mock answers. With
  `API_BASE_URL` set there are none, and no new setting is needed.
- Left out: editing a note after a rejection; changing an accepted point to
  a rejected one without Undo; the time of a decision; sorting; a decision
  on several points at once; the filter kept in the address of the page.

### 2.1 The list

`features/review-points` asks for `GET /cases/{caseId}/review-points` and
shows each point as a white card on the page.

Done when:

- the six points of the demo are shown in the order of the API, each with
  its title, what was found, the figure, the document as text with its place
  when it has one, the suggested next step and the state of its decision;
- an amount is shown from its cents in Australian dollars, as `$18,450.00`;
- loading, a failure with "Try again", a case with no points and a case the
  API does not have each have a state of their own; an answer with the
  success status and no list in it is a failure, not an empty list;
- the request is cancelled when the list leaves the page; a failure is shown
  at once and is not asked again by itself;
- "Try again" keeps the focus while it asks; when its answer comes the focus
  goes to the first point, or to the message that stands in place of the
  list, unless the user has moved it;
- a request the page repeats by itself keeps the list on the screen, also
  when it fails, and moves no focus;
- a state is said in words and not by colour alone;
- nothing scrolls sideways from 320 px to 1440 px, also with the text at
  twice its size.

Tests: component tests with the real mock, and with a small transport for
what the mock never answers; a unit test of the amount.

### 2.2 Decisions

An open point has "Accept" and "Reject". "Reject" opens a note in the card:
optional, up to 500 characters, with a count of them, and with "Reject" and
"Cancel". A decided point shows its state, its note and "Undo". Needs 2.1.

Done when:

- a decision is on the screen before the answer; until the answer the card
  says that it is saving, and the controls of that point are inactive and
  still hold the focus;
- after the answer the decision is stored, and a reload shows it;
- a save that fails is rolled back and said on the card, with "Try again",
  which sends the same decision with the same note, and with a way to close
  the message without trying again;
- two points saved at the same moment both count, and the failure of one
  does not touch the other;
- the answer to a request for the list that was sent before a save worked
  does not put the old state back;
- a save that was cancelled is rolled back and shows no error;
- when the answer to Accept or Reject has come, the focus goes to the
  heading of the next open point: the next one below, or else the first one
  above; with none left it stays on the point. After Undo, and after the
  message of a failure is closed, it goes to the heading of the point
  itself. It moves only when it was still in the card of the save;
- a second press on a point whose save is running sends nothing;
- "Cancel" and Escape close the note and give the focus back to "Reject";
- a save that worked is announced as a status, a failure as an alert that
  names the point;
- the note cannot be longer than 500 characters, an empty one is not sent,
  and no note is sent with an accepted decision;
- the characters of a note are counted as the API counts them, so an emoji
  is one, and a note is sent without the spaces around it;
- the announcement of a save that worked says how many points are decided;
- the field of the note has the line of a text field, described under
  "Look".

Tests: component tests with the real mock and the timers of the test tool,
one for each line above; a small transport for a status the spec does not
name and for a lost connection.

### 2.3 The filter and the progress count

All, Open and Decided, each with its count, in the row of the heading
"Review points", at the right; on a narrow screen in a row of its own under
the heading. It stays in place while the list scrolls. All at the start; the
choice is not kept across a reload. The header of the case says
how many points are decided, as "2 of 6 decided", with a small bar under the
words. Needs 2.1 and 2.2.

Done when:

- the filter works with the arrow keys, its group has a name, and the chosen
  one is not shown by colour alone;
- a point whose save is running or has failed stays in the list under every
  filter until that is settled, so no failure is out of sight;
- under Open a point that was decided leaves the list when it is saved; by
  then the focus is on the next open point, or on the message when none is
  left. Under Decided a point whose decision was undone leaves the same way,
  for the next decided point or the message;
- a card that the filter does not show stays in the page, hidden, so a note
  that is being written in it is kept;
- a filter that shows nothing says so in words;
- the count of the header and the counts of the filter follow a decision at
  once and go back when the save fails;
- between the answer to a save and the next drawing of the page no point is
  shown as it was before the save;
- the list is asked for once, however many parts of the page read it;
- while the list is loading or could not be loaded the header has no count:
  the list says its state once;
- a case with no points has no count either.

Tests: component tests of the three choices, the counts, the messages and
the focus; of the count after a decision, after a failure and after Undo; of
the header with a count and with none.

### 2.4 The demo controls

A button "Demo controls" in the bar opens a panel with "Reset demo", "Slow
requests" and "Fail next save", each with a line that says what it is for.
The last two are switches, and they show what the mock does at that moment.
Needs 2.2; the count of 2.3 shows a reset in the header.

Done when:

- each control does its one thing: the starting set; an answer after two
  seconds; one failure of the next save or undo, after which the switch is
  off again by itself. A failure that still waits can be switched off;
- a reset while a slow save is running shows no error, gives the starting
  set, and no answer that comes late brings the old data back;
- a reset also clears what the page holds about the old data: the messages
  of saves that failed, with their "Try again", and a note that is being
  written. The filter and the switches stay as they are;
- a save that is started while a reset is still running keeps its state,
  its failure and its place in the count, takes no second press, and does
  not bring back what the reset removed;
- a reset says that it is running, says when it could not be done, and can
  be pressed again. A page that could not ask for its data again after the
  reset counts as a reset that did not work;
- a reset that ends after its panel was closed is said all the same, once,
  and the panel shows how it ended when it is opened again. The panel is
  not opened by force;
- the words beside the button say that the decisions and the chat are lost;
- the panel works with the keyboard, Escape closes it, the focus goes back
  to its button, and what a control did is announced;
- nothing that ends later takes the focus from where the user has moved it;
- with `API_BASE_URL` set the button is not there;
- the controls are in a folder of their own, and taking them away changes
  only the line of the page that places them.

A part of the page that holds state of its own about the data, such as a
card with its note, starts again when the data was replaced as a whole. It
is told so by `lib/api`, at the moment the reset is sent, and does not know
that a reset of the demo did it.
The chat of stage 3 takes the same sign.

Tests: component tests with the real mock, one for each line above; tests of
the mock for the state of its switches; a test of who answers, for the
page with no controls.

### 2.5 Putting it together

Needs 2.1 to 2.4.

Done when:

- the Review flow of this plan runs in three browsers, inside the one test
  that signs in;
- axe finds nothing on the list, on an open note, on a save that failed, on
  a filter that shows nothing and on the open panel of the demo controls;
- the flow is gone through with the keyboard alone - Enter, Escape, the
  space bar and the arrow keys of the filter - and the place of the focus
  is checked after each step;
- nothing scrolls sideways from 320 px to 1440 px and with the text at twice
  its size, with the real cards and with a note open;
- a reload in the flow keeps the decisions;
- the end-to-end test of the session stores its decision with a press, not
  by writing into the session storage;
- the documents say what the stage built, how it is tested and what is not
  checked, each in the document that holds it by `AGENTS.md`,
  "Documentation";
- the app builds with no settings in a clean copy of the repository.

The full run of every check is made once, when the stage is finished, by
`/project-verify`. Task 2.5 runs the end-to-end tests and the build and does
not repeat that run. There is no round of planted defects in this stage.

## Stage 3: the tasks

Stage 3 is done: its seven tasks are in `main`. What was decided for them
still holds, and a later change is checked against it.

| Task | State |
|---|---|
| 3.1 The history and the frame of the chat | done |
| 3.2 Sending a message and the streamed answer | done |
| 3.3 Stop, failures and "Try again" | done |
| 3.4 The demo controls | done |
| 3.4.1 Phrases to pick in the demo answers, and the jokes | done |
| 3.4.2 Copying an answer | done |
| 3.5 Putting it together, and the accessibility check | done |

The look of the chat is described under "Look".

Decided for the whole stage:

- A message has the type of the generated client. The feature has no models
  of its own.
- The state of the chat is kept by `ChatSession`, a provider of
  `features/chat` that the page puts around both places of the chat: the
  text being typed, the request that is running, and what the page knows of
  an answer that was stopped or has failed. `Chat` only shows it, and
  `CaseWorkspace` holds none of it.
- The chat fills the body of its pane and lays it out itself: the list of
  messages scrolls, and the message field stays under it. The body of the
  pane, in the column and in the panel, scrolls only when the window is
  too low for both.
- The message field takes its height from its text by CSS alone
  (`field-sizing: content`), between one line and about six. No script
  measures it, so a text that is put back into the field has its height
  at once.
- The history is a query, and the provider reads it. So it is asked for
  also while the chat panel is closed, and a reset asks for it again with
  the rest.
- An exchange is a question with what is known of its answer. The list on
  the screen is the history of the API with the exchanges of this page laid
  over it, matched by the id of the question. Nothing is written into the
  cached history by hand.
- The exchanges of the page keep their order and fill in only what the
  history does not hold yet. When an exchange ends the history is asked for
  again, and what the history holds is shown from the history. An exchange
  that the history has held and no longer holds is dropped. The part of an
  answer that was stopped or has failed stays, because the API never has
  it.
- The answer to a request for the history that was sent before a message
  cannot take that message from the screen.
- The answer stream is read by a plain function with an `AbortController`
  of its own, not by a mutation: the text that grows and Stop would stand
  beside a mutation as a second state of one exchange.
- Every request for an answer has a mark of its own. An event changes the
  page only while its request is the current one of its question: after
  Stop, after "Try again", after a reset and after the end of the session
  an event of the earlier stream changes nothing.
- "Try again" always asks for the answer by the id of the question, with
  `requestChatAnswer`. The question is sent again, with the same id, only
  when the API answers 404 with the code `message-not-found`. On 409 with
  `answer-exists` the answer is read from the history; when the history
  cannot be read, "Try again" stays. "Stop" ends the wait for that
  history and not the request for it, which other parts of the page share.
- Only 200 is a success. A request that was cancelled by a reset or by the
  end of the session is not a failure, and no error is shown.
- A reset starts the chat again where it stands, on the sign of
  `lib/api/data-epoch`. Nothing around the chat is made anew, so the review
  points keep their filter. From that moment the chat shows nothing of the
  history it holds, which is of the data that was replaced, and asks for
  the history again itself.
- The button of a retry reads "Try again", as everywhere in the app.
- A prepared answer of the demo can name phrases of its text that the
  user picks as the next message. The chat has a place for that and knows
  nothing of the demo: for the text of a whole answer it asks which
  phrases can be picked, and with nobody to ask the answer is none. In
  the same way it can be told the speakers of an answer that is a
  dialogue, and given a first message to open with. All of it is given to
  it in `ApiProvider`, the place that chooses the mock. With
  `API_BASE_URL` set nothing is given, so no text of a real API becomes a
  control and a chat with no messages says so. No markup is read out of a
  message.
- The jokes are answers of the mock like the others, through the same
  request and the same stream. Which joke is next is counted from the
  jokes that are stored, and the mock keeps no count beside the data.
- No new dependency. The chat is built from the parts that are there: the
  `SidePanel`, the `Button`, the `ErrorMessage`, `useFocusAfterRetry` and
  the test kits of the mock.
- Left out: the time of a message; Markdown in an answer; editing and
  deleting a message; a block of suggested questions apart from the
  messages; a mark on "Open chat" for an
  answer that ended while the panel was closed; the text being typed kept
  across a reload; "Try again" for a question that is not the last; a
  round of planted defects.

### 3.1 The history and the frame of the chat

`features/chat` asks for `GET /cases/{caseId}/chat/messages` through
`useApiClient()` and TanStack Query, and shows the messages in a list that
scrolls by itself. The message field stands under the list, in its place
and with its look. It takes text and sends nothing yet: "Send" is inactive
until 3.2.

Done when:

- the messages are shown in the order of the API; who wrote a message is
  said in words, not by a colour or by its side alone; the line breaks of
  a message are kept;
- loading, a failure with "Try again", a history with no messages and a
  case the API does not have each have a state of their own; an answer
  with the success status and no list in it is a failure;
- the message field is there once the history is;
- the request is cancelled when the page is left; a failure is shown at
  once and is not asked again by itself;
- "Try again" keeps the focus while it asks; when its answer comes the
  focus goes to the list of messages, or to the words that stand in its
  place, unless the user has moved it;
- a request the page repeats by itself keeps the history on the screen,
  also when it fails, and moves no focus;
- a reload shows the history again;
- the chat opens at the end of the history, and the list can be scrolled
  with the keyboard;
- from 1024 px the list scrolls inside the chat column, and below that
  inside the chat panel; nothing scrolls sideways from 320 px to 1440 px,
  also with the text at twice its size;
- at 1366 x 768 the list scrolls and the message field stays in view; at
  320 px with the text at twice its size the list and the field can both
  be reached;
- the layout test no longer looks for the sentence of the placeholder.

Tests: component tests with the real mock, and with a small transport for
what the mock never answers.

### 3.2 Sending a message and the streamed answer

The message field sends its message. Needs 3.1.

Done when:

- Enter and "Send" send the message, Shift+Enter starts a new line, and
  Enter does not send while a word is being composed with an input method;
- a message of spaces only is not sent; a message is sent without the
  spaces around it; it cannot be longer than 2000 characters, counted as
  the API counts them;
- the message field is one line high while it is empty; it grows with its
  text, by a new line and by a line that wraps, up to about six lines,
  and a longer text scrolls inside it; it gets lower again when text is
  taken away;
- the field is one line high again after a message is sent; a text that
  is put back into it - the panel opened again, the width taken across
  1024 px - gives it the height of that text;
- the list of messages takes the room the field leaves, and a list that
  is at its end stays there while the field grows;
- the field behaves the same in the column and in the panel;
- the message of the user is on the screen at once and the field is empty;
  the id of the message is a UUID that the page makes;
- the answer grows as the pieces arrive; "Send" turns into "Stop" in the
  same button, which keeps the focus;
- while an answer is running no second message is sent, and the next one
  can be typed;
- when `done` comes the answer is a message of the list, and it is
  announced once, in full, not piece by piece;
- the history is asked for again when the answer is complete, and an
  exchange that the history holds is shown from the history, once;
- the answer to a request for the history that was sent before or during
  an answer neither takes the question and the answer from the screen nor
  shows them twice;
- the list follows the answer only while the user is at its end; it goes
  to the end when the user sends a message; otherwise nothing scrolls;
- the panel closed and opened again, and the width taken across 1024 px
  both ways: the history, the text being typed and the running answer
  stay, the answer goes on and ends, and no request is sent a second time;
- an answer that ends takes the focus from no control.

Tests: component tests with the real mock and the timers of the test tool.
The tests of what is kept sit in `app/cases`, with the real
`CaseWorkspace`. The height of the field is checked in the three browsers
by the layout check: jsdom lays nothing out.

### 3.3 Stop, failures and "Try again"

Needs 3.2.

Done when:

- "Stop" cancels the request; the part already received stays and is
  marked "Stopped" in words; nothing changes after it, and a new message
  can be sent at once; that the answer was stopped is announced as a
  status;
- "Stop" before the API has answered leaves the question on the screen,
  marked as stopped; the mock has not stored it, so a reload does not
  bring it back;
- an `error` event, a stream that ends without `done`, any status but 200
  and a request that got no answer are a failure: the part already
  received stays, and the failure is an alert with "Try again";
- "Try again" stands under the last question when it has no answer and no
  answer is running - after a failure, after "Stop" and after a reload -
  and under no other question; after a reload the words beside it say
  that the question has no answer yet;
- "Try again" asks for the answer by the id of the question; the new
  answer takes the place of the part that was received before and is not
  joined to it;
- the question is sent again, with the same id, only after a 404 with
  `message-not-found`; no other answer makes the page send it again, and
  it is never stored twice;
- after a 409 with `answer-exists` the answer is read from the history;
  when the history cannot be read, the failure stays with "Try again";
- "Stop" while that history is read lets go at once: a new message can be
  sent before the history has come, and the history that comes late
  changes nothing of the new question;
- after "Stop" and after "Try again" an event of the earlier stream
  changes nothing;
- a request that was cancelled by a reset or by the end of the session
  shows no error;
- after "Try again" the focus is in the message field; nothing that ends
  later takes the focus from where the user has moved it;
- the marks and the part of an answer stay when the panel is closed and
  when the width crosses 1024 px; a reload does not bring them back.

Tests: component tests with the real mock, and a small transport for the
statuses, the lost connection and the three ways of "Try again".

### 3.4 The demo controls

The panel gets a third switch, "Fail next answer". Needs 3.3.

Done when:

- a reset cancels an answer that is running, with no error; from the
  moment it is sent the chat shows no message of before it, the marks of
  answers that were stopped or have failed are gone, the text being typed
  is cleared, and the message field is one line high again;
- a reset that could not be done shows the messages that are still there,
  when the history that the chat asked for comes;
- no message of before the reset comes back: not by an answer for the
  history that comes late, and not by an event of a stream that the reset
  cut;
- an exchange that is started while a reset is still running is of the
  new data: it keeps its question, its answer and its state when the
  reset ends;
- a reset that could not ask for the history again counts as a reset that
  did not work;
- "Slow requests" slows the pieces of an answer as well;
- "Fail next answer" makes the next chat answer fail after its first
  piece, once; the switch shows what the mock does at that moment, turns
  itself off when that has happened, and can be switched off before;
- a failed answer does not use up a failed save, nor a failed save a
  failed answer.

Tests: tests of the mock for the state of its three switches; the panel in
`features/demo-controls`; the chat with the controls in `app/cases`.

### 3.4.1 Phrases to pick in the demo answers, and the jokes

A question the demo has no answer for is answered with "I'm running in
demo mode, but we can still have some fun! Ask me for a joke, or let's get
down to business and talk about motor vehicle expenses or the loan to a
director." Needs 3.4.

Done when:

- in that answer "joke", "motor vehicle expenses" and "the loan to a
  director" are controls inside the text, with the look of a label: a
  frame and a colour of their own, no line under them, and a visible
  focus;
- a press puts the phrase into the message field, in place of what was
  typed there, and the focus into the field; the text can be changed, and
  nothing is sent until Enter or "Send";
- the phrases work with the keyboard;
- only a whole answer of the demo has such phrases: not an answer that is
  running, was stopped or has failed, not a message of the user, and with
  `API_BASE_URL` set no text at all;
- a question with "joke" in it, in any letters, as in "Tell me a joke", is
  answered with the first of three jokes, the next one with the second,
  then the third; after that the answer says that there are no more and
  names the two topics, which can be picked there as well;
- a joke comes through the same request and the same stream as every
  answer;
- a joke is a short dialogue. After its first line stands an empty line,
  and what a speaker says begins with the name of the speaker and a
  colon. The chat shows the names in bold and the words in one column
  beside them, also while the joke is still coming. The text of the
  message is as the API sent it, and with `API_BASE_URL` set it is shown
  as plain text;
- the next joke is the one after the jokes that are stored: an answer
  that was stopped or has failed uses up none, "Try again" tells the same
  joke and stores no second question, a reload goes on where the chat
  was, and a reset starts with the first joke again;
- in the demo the chat opens with that answer as its first message,
  before anything is asked. It stands above the history, also after
  messages were sent, after a reload and after a reset. It is no message
  of the API: it is not stored, not sent, and not counted as an answer;
- the answers about the review points are as they were.

Tests: tests of the mock for the order of the jokes and for their
speakers; component tests of the phrases and of a dialogue with a stand-in
for the answers that have them, and of the
jokes with the real mock; one test of the page with the mock and one with
the address of an API.

### 3.4.2 Copying an answer

Needs 3.3.

Done when:

- every message of the assistant that has text and is not being written
  has a small button with a copy picture at its top right corner, and it
  is always visible. A message of the user has none, and neither has an
  answer while it comes or one with no text;
- an answer that was stopped or has failed has the button, and it copies
  the part that came;
- a press puts the whole text of the answer on the clipboard through the
  Clipboard API of the browser: plain text with its line breaks, without
  markup, without the name of the author and without the notes under the
  answer;
- after a copy the picture is a tick for two seconds, and the name and
  the tooltip of the button are "Copied" in place of "Copy response". The
  tooltip is the one of the browser;
- when the browser refuses the copy, nothing says that it worked: the
  button stays as it was, and a press tries again. Under the line of the
  button stands the message "Couldn't copy. Try again.", in the look of
  the other errors. It stays until a copy works, it stands under the
  answer whose copy failed last, and it goes when its answer is asked for
  again;
- the result is announced to assistive technology, also when it is the
  same as the one before: a copy in the status line of the chat, a
  refusal by its message, which is an alert;
- the button is reached and pressed with the keyboard, and the focus
  stays on it;
- a reset of the demo takes away what a message shows of a copy: the
  tick, the message of a refusal and what was said of it, also on the
  first message of the demo, which stays. A copy that ends after the
  reset shows nothing;
- the button never lies over the text, also at 320 px and with the text
  at 200%.

Tests: component tests of where the button is and is not, of what is
copied, of a copy and of a refusal, of the two seconds, of the
announcement and of the keyboard. The place of the button at 320 px and
at 200% is looked at in the three browsers.

### 3.5 Putting it together

Needs 3.1 to 3.4.2.

Done when:

- the Chat flow of this plan runs in three browsers, inside the one test
  that signs in, with the keyboard; "Stop" is pressed with "Slow requests"
  on;
- the flow starts at the first message of the demo and at a phrase picked
  from it, which is not sent by the pick. A reset in it leaves only that
  message. It ends with the sign-out, which removes the chat with the
  rest of the demo data;
- the flow follows the focus: where it is after each step, and that it
  can be seen;
- the flow reads what is said to assistive technology: a whole answer
  once, a stop, an answer that failed and a copy that was refused each by
  one message, and nothing twice;
- axe finds nothing on the chat with its first message only, with a
  history, with an answer that was stopped, with an answer that failed,
  with a copy that was refused, and in the chat panel at 320 px;
- on a narrow screen the panel is closed while an answer is running, and
  the answer is there when the panel is opened again;
- nothing scrolls sideways from 320 px to 1440 px and with the text at
  twice its size, with the real chat: a long question, a joke, phrases
  inside a text, the copy button and the message of a refused copy. In a
  low window the message field and its button can still be reached;
- a reload in the flow keeps the history;
- the documents say what the stage built, how it is tested and what is not
  checked, each in the document that holds it by `AGENTS.md`,
  "Documentation", and "Look" describes the chat;
- the app builds with no settings in a clean copy of the repository.

The full run of every check is made once, when the stage is finished, by
`/project-verify`. Task 3.5 runs the end-to-end tests and the build and does
not repeat that run.

## Stage 4: the tasks

Stage 4 is done: its five tasks are built and checked. What was decided for
them still holds, and a later change is checked against it.

| Task | State |
|---|---|
| 4.1 Custom error and not-found pages | done |
| 4.2 Final UI/UX and accessibility review | done |
| 4.3 Performance measurements | done |
| 4.4 Final documentation update | done |
| 4.5 Final verification and integration | done |

### 4.1 Custom error and not-found pages

The app has a not-found page and an error page of its own in place of the
pages of Next.js, built with the files of the App Router:
`app/not-found.tsx`, `app/error.tsx` and, for the pages behind the sign-in,
`app/cases/error.tsx`. They look like "The demo cannot start": the name of
the app, and under it a white card with a heading, a sentence and the ways
out. The three pages and that message share one frame, which stands in the
middle of the window, as the sign-in page does.

Done when:

- an address that no route has, and a case id that does not exist, show
  "Page not found" with the status 404, the title of that page in the tab,
  and one link, "Go to the demo case";
- the not-found page does not read the session. Its link leads to the demo
  case, and the server sends a visitor with no session on to the sign-in
  page;
- a visitor with no session cannot learn which case ids exist: the case
  page checks the session before the case id, and the answer that sends
  the visitor to the sign-in page is the same for every id, its title
  included;
- a page that fails while it is drawn, on the server or in the browser, is
  replaced by "Something went wrong", with "Try again", which asks the
  server for the page again;
- the error page of a page behind the sign-in also has "Sign out", as "The
  demo cannot start" has: a sign-out removes the demo data, so it is the
  way out of a failure that comes back. The error page of the other pages
  has "Try again" alone, because its visitor may have no session;
- the end of the session is watched on an error page of the case pages by
  the same watch as on the case page: when the time is up the page cancels
  what is running, clears the demo data and the cached answers and goes to
  the sign-in page;
- "Try again" on an error page whose session the server no longer knows
  leads to the sign-in page;
- an error page shows nothing of the error: no message, no stack and no
  id;
- the message of an error page is an alert. "Try again" says that it is
  running and takes no second press until the answer has come. A failure
  that comes back is said again;
- the focus is not lost: it goes to the heading of the error page when
  that page takes the place of another, and to the main heading of the
  page that "Try again" brings back, the case page or the sign-in page;
- the pages work with the keyboard, and nothing scrolls sideways at 320 px
  with the text at twice its size;
- a request that fails is still shown by its own part of the page, with
  its own "Try again", and never brings an error page.

Left out: `app/global-error.tsx`, the page for a failure of the root
layout. That layout is fixed markup that reads nothing, so it has nothing to
fail on, and such a page could be tested only with a defect planted in the
layout. Next.js shows a page of its own there, and when an error page of
ours fails itself.

Tests: component tests of the three pages. In the end-to-end run: the
not-found page with no session and with one; the answers that send a
visitor with no session away, compared for a case that exists and one that
does not; the error page in the production build, brought by a failure that
the test plants in the browser; the end of a session while that page is
shown; the axe check on both pages.

### 4.2 Final UI/UX and accessibility review

A last look at the whole app as a visitor meets it: the sign-in page, the
case page with its review points, its chat and its demo controls, the
not-found page and the error pages. What was looked at: that the pages and
their parts agree with each other and with "Look"; how a text reads, how a
part goes from one state to the next and how a page scrolls; the screen
sizes of "Screen sizes"; and accessibility beyond what the automated checks
show - the structure of a page, the names of its controls, contrast, the
focus, what is announced, and text that is made larger.

Done when:

- no mark that stands right after a phrase of an answer, such as a comma,
  starts a line, at any width. A phrase still wraps inside itself when it
  is longer than its line, and never leaves its message;
- a list that scrolls keeps room for its scrollbar - the review points of
  the two columns, and the messages of the chat. A card and a message have
  one width, with the scrollbar and without it;
- with forced colours, as in a contrast theme of Windows, a main button
  has an outline and an inactive button the grey of the theme; the chosen
  filter has a tick and the colours of a selection, and its words can be
  read; a switch shows its track and its knob, and says "On" or "Off" in
  words;
- what is emphasised has one weight, semibold, in every browser;
- a panel that takes the whole width has no line at its edge, and the icon
  of the app keeps its size beside a text of any size;
- a choice of the filter is named by the words that are shown and then by
  what is counted, as "Open 4 points"; a phrase that can be picked is
  named by its own words and says what a press does;
- with the text alone at twice its size the two columns of a wide screen
  stay, and everything can still be reached, read and used;
- the look that was agreed stays as it is;
- no conformance with WCAG is claimed, because no audit is made. A check in
  Safari itself is not required: the WebKit build of the tests stays the
  cover for it.

Tests: unit tests of the parts of an answer; component tests of the names
of the filter and of what a phrase says. In the end-to-end run: the mark
after a phrase over two ranges of widths, in which a phrase ends a line;
the room kept for a scrollbar; forced colours; the edge of a panel and the
icon of the app. A real contrast theme of Windows, and a scrollbar that
takes room, are checks by hand in `docs/TESTING.md`.

### 4.3 Performance measurements

A basic look at how fast the two pages load, in proportion to a portfolio
demo: the sign-in page, and the case page after a sign-in as the demo user.
The bundles, the dependencies and the rendering are not looked into without
a sign of a real problem.

Done when:

- the production build is measured with Lighthouse, served by `next start`,
  never the development server;
- each of the two pages is measured with the desktop and with the mobile
  profile of Lighthouse;
- the numbers are the performance score, First Contentful Paint, Largest
  Contentful Paint, Cumulative Layout Shift and Total Blocking Time;
- the conditions are written with the numbers: the versions of the tools,
  the profile and its throttling;
- each number is the median of five runs. A series of five is made again
  only when its numbers are unstable or look wrong;
- a real problem is written down with its cause and with a correction that
  the numbers justify. A score of 100 is no goal in itself;
- the numbers are called what they are: laboratory measurements on one
  computer, with the mock of the API in the browser. They are no Core Web
  Vitals of real users, and say nothing about a real server or a host;
- the README gets a short table of the numbers, in task 4.4. No report of
  Lighthouse and no record of single runs is kept in the repository;
- no code changes without the word of the owner.

### 4.4 Final documentation update

A last reading of the documents against the code and against each other:
`README.md`, this plan, `AGENTS.md`, `CLAUDE.md` and the three documents in
`docs/`. A mismatch that is known does not wait for this task: each task
corrects its own documents.

Done when:

- the README has a short section with the Lighthouse numbers of 4.3 and
  their conditions, and says that they are laboratory numbers of a local
  production build with the mock of the API, and no numbers of real users;
- what a document says of the app, of its tests, of its dependencies and of
  the state of the project is true of the code as it is. The tasks 4.1 to
  4.3 and the limits that are known are looked at first;
- no two documents contradict each other, and every link leads to what it
  names;
- only what is wrong, out of date or contradicts is corrected. A part that
  is right is not written again, nothing is said twice, and the documents
  keep the homes that `AGENTS.md`, "Documentation", gives them;
- the screenshots stay as they are.

### 4.5 Final verification and integration

The whole change of the stage is checked and read before it goes into
`main`.

Done when:

- the criteria of the tasks 4.1 to 4.4 are looked at once more, and hold;
- `/project-verify` has run every check of "Done means" in `AGENTS.md`,
  with `npm audit`, on the whole change, and every one passes: both
  end-to-end flows and the axe check among them;
- `/project-review` has read the whole change against this plan and
  `AGENTS.md`, and each thing it found is corrected or accepted by the
  owner. The owner starts both commands;
- what is known and stays as it is is named: the limits, and what was not
  checked;
- the change is split into commits, each a small change with a meaning of
  its own, and the owner has agreed to the split.

The pull request, a green run of CI on GitHub and the merge are conditions
of the integration, as `AGENTS.md`, "How the work goes", sets them: the
owner asks for the commits and the push, opens the pull request and merges
it with a merge commit, and the agent commits, pushes and merges nothing on
its own. They are no criteria of this plan, and the plan does not say
whether they have happened.
