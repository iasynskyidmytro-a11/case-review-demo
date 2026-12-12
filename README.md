# Case Review Demo

## Overview

A small demo of one screen from an accounting workflow: an accountant opens
a case, goes through the review points the system raised, accepts or rejects
each suggested next step, and asks questions in a chat beside the list.

The review points, the chat and the demo controls are built: the list, the
decisions with their failures, the filter and the progress count; the
history of the chat, a streamed answer with Stop, and a failure with "Try
again". Under them the repository holds the project scaffold, the
sign-in, the API contract with its generated client and the mock of the
API; see [Current status](#current-status).

## Purpose

An independent portfolio demo. It is not a client project and not a product,
and any data it shows is invented.

It is built with an AI coding assistant that works by the rules in
[AGENTS.md](AGENTS.md). The scope, the stages and the reason behind each
decision are in [PLAN.md](PLAN.md).

## Technology stack

In place today:

- Next.js 16 with the App Router, and React 19
- TypeScript 6 in strict mode
- Tailwind CSS 4
- ESLint 10 and Biome for linting and formatting
- Vitest and Testing Library for unit and component tests
- Playwright for end-to-end tests in Chromium, Firefox and WebKit, with axe
  for the accessibility check
- GitHub Actions for continuous integration
- Better Auth for sessions in cookies, with no database
- An OpenAPI 3.1 spec, linted with Redocly CLI, and a typed `fetch` client
  that Orval generates from it
- TanStack Query for the answers of the API in the browser: the header of
  the case, the list of review points, the saving of a decision and the
  history of the chat use it
- Radix Dialog for the chat panel of a narrow screen and for the panel of
  the demo controls, behind a component of our own
- A mock of the API that runs in the browser, and a contract test that
  checks it against the spec with Ajv

The exact versions, the licences and the purpose of every dependency are in
[docs/DEPENDENCIES.md](docs/DEPENDENCIES.md). What is planned on top of this
is listed in [PLAN.md](PLAN.md).

## Prerequisites

- Node.js 24, version 24.24.0 or a later 24.x release. `.nvmrc` holds the
  exact version the project is developed on. The install stops with an error
  on another major line.
- npm 11, which comes with Node.js 24.

## Getting started

Clone the repository, then run in its folder:

```bash
npm ci
cp .env.example .env.local
```

Fill in `.env.local` as [Configuration](#configuration) describes, then:

```bash
npm run dev
```

Open <http://localhost:3000>. It leads to the sign-in page, where "Continue
as demo user" needs no account.

## Configuration

The server reads its settings from the environment. For local work they go
into `.env.local`, which Git ignores; `.env.example` lists them with
comments and holds no real value.

| Setting | Required | What it is |
|---|---|---|
| `BETTER_AUTH_SECRET` | yes | signs and encrypts the session cookies; at least 32 characters, random |
| `BETTER_AUTH_URL` | yes | the address the app is opened at, such as `http://localhost:3000`; https, except for localhost |
| `MICROSOFT_CLIENT_ID` | yes | the "Application (client) ID" of the app registration in Microsoft Entra |
| `MICROSOFT_CLIENT_SECRET` | yes | the value of a client secret of that registration |
| `DEMO_USER_ENABLED` | yes | `true` or `false`; there is no default |
| `TRUSTED_IP_HEADER` | no | the header in which the host gives the address of the visitor |
| `API_BASE_URL` | no | the address of a real API, such as `https://api.example/v1`; with none the mock in the browser answers |

To make a secret:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

- The settings are checked when a server starts: `npm run dev` and
  `npm run start` stop at once and list every setting that is missing or
  not valid. The list names the settings and never shows a value.
- `npm run build` needs no setting.
- `API_BASE_URL` is not a secret: the server gives it to the page. It
  starts with `https://` or `http://` and has no user name, password,
  query or fragment. See [Who answers](#who-answers).
- The tests need no `.env.local` either. They bring made-up values of
  their own, and no value from a local file reaches them.
- The app registration in Microsoft Entra accepts accounts of any
  organisation and personal Microsoft accounts. Its redirect address, of
  the "Web" kind, is the address of the app followed by
  `/api/auth/callback/microsoft`.

## Sign-in

- `/sign-in` has two entries: "Sign in with Microsoft" and, when
  `DEMO_USER_ENABLED` is `true`, "Continue as demo user". A sign-in that is
  running is shown, and another press does nothing until it has ended.
- A sign-in that did not work leads back to `/sign-in` with a plain
  message: cancelled at Microsoft, too many attempts, or a failure. The
  visitor can try again at once.
- `/` leads to the demo case, `/cases/demo`. A case page needs a session:
  the server checks it on every request and sends a visitor without one to
  `/sign-in`. Another case id answers 404.
- The case page shows the name of the user and "Sign out". An account with
  no name is shown as "Signed-in user". No email address and no id is
  shown.
- The buttons call the sign-in endpoints of the library, under `/api/auth`,
  through its browser client, so the limit on requests counts them: three
  sign-in requests from one address in ten seconds.
- Microsoft: a work, school or personal account signs in at Microsoft,
  which sends the visitor back to `/api/auth/callback/microsoft`. Only the
  name and the email are asked for.
- The ID token of Microsoft is checked before a session is made: signature,
  issuer, audience and time. A token that fails the check makes no session,
  and a client cannot hand in a token of its own.
- An account is known by its id at Microsoft, never by its email. An account
  with no email signs in as well. No token of Microsoft is kept after the
  sign-in.
- Sessions live in two cookies that scripts cannot read; the session data
  in them is encrypted. A session ends 24 hours after the sign-in, and
  using it does not make it longer. No database holds it: every copy of the
  app that has the same secret accepts the session.
- When `DEMO_USER_ENABLED` is `true`, `POST /api/auth/sign-in/anonymous`
  makes a session for a demo user, with no name and no password. When it
  is `false`, that address does not exist and the sign-in page has no demo
  entry.
- A session ends in the page as well as on the server. After a sign-out
  that worked, and when the 24 hours are over, the page cancels the
  requests that are running, removes the demo data and the cached answers
  and goes to `/sign-in`. A sign-out that did not work changes nothing.
- The server tells the page how long the session still lasts, so the clock
  of the browser does not have to agree with the clock of the server. One
  timer waits for that moment. A timer can be late in a tab that was in the
  background and does not run while the computer sleeps, so the time is
  checked again when the tab is shown, when the window gets the focus, and
  when the mock gets a request. Nothing asks the server in between.
- The page counts that time from the moment the number reaches it. So it
  ends the session later than the server does, by the time the page took
  to load, and never earlier. A number that is used again later, as when a
  part of the page is shown again, gives the page no more time: the
  earliest end is kept.
- A page that the browser brings back from its cache is loaded again, so
  the server checks its session.

Known limits, accepted for a demo:

- The library keeps records of users, accounts and sessions in the memory
  of the server process until the process restarts. Nothing is stored for
  good.
- Two different Microsoft accounts with the same email address are never
  joined: while the process remembers the first one, the second is refused.
- A copy of the session cookies made before signing out stays valid until
  its 24 hours are over.
- A sign-out in one tab is not told to the other tabs. Another tab notices
  it at its next page load, or when the time of the session is up, and
  keeps its own demo data until then.
- The limit on sign-in requests counts by the address of the visitor, so it
  works as meant only when `TRUSTED_IP_HEADER` names the header the host
  really sets. Requests with no usable address are not let off: they all
  share one counter.
- The counters live in the memory of one server process. Two processes
  count apart.

### Checking the Microsoft sign-in by hand

No automated test signs in at Microsoft. It is checked by hand after a
change to sign-in and after an update of the sign-in library:

1. The app registration in Microsoft Entra has the redirect address
   `http://localhost:3000/api/auth/callback/microsoft`. Its client id and a
   client secret are in `.env.local`, and `BETTER_AUTH_URL` there is
   `http://localhost:3000`.
2. Run `npm run dev` and open <http://localhost:3000>.
3. Sign in with a personal Microsoft account: the case page shows the name.
   Sign out.
4. Sign in with a work or school account, if possible one that has no
   email address. Sign out.
5. Start a sign-in and refuse it at Microsoft: the sign-in page says that
   the sign-in was cancelled, and the next attempt works. Start one more
   and go back in the browser: the buttons can be used again.
6. After a sign-out open `/cases/demo`: the sign-in page comes back.
7. On the case page there is a name, and no email address and no id.

## API contract

The spec is [openapi/case-review.yaml](openapi/case-review.yaml), in OpenAPI
3.1: eight requests under `/v1`, errors as `application/problem+json`, the
chat answer as `text/event-stream`. It is the single source for the API. It
is the contract of this demo and not the API of a real firm.

```bash
npm run api:lint       # checks the spec
npm run api:generate   # writes the client from the spec
npm run api:check      # fails when the committed client is out of date
```

- `api:lint` runs Redocly CLI with the rules in `redocly.yaml`. A warning
  fails it.
- `api:generate` runs Orval by `orval.config.ts`. It writes two files into
  `lib/api/generated`: the types of the spec, and a function for each
  request. The files are committed and never edited by hand.
- `api:check` compares the committed files with what the spec gives. It
  writes nothing, so a client that is out of date fails the check and is
  not replaced unseen. CI runs it on every pull request.
- After a change to the spec: lint it, generate, and commit the spec and
  the generated files together.

The app reaches the API through one module, `lib/api/client.ts`:

```ts
const api = createApiClient({ baseUrl: "/v1", transport });
const result = await api.getCase("demo", { signal });
if (result.status === 200) result.data.clientName;
```

- `transport` is a function from `Request` to `Response`. The mock of the
  demo is one, a test gives its own, and with none the requests go to the
  network. The generated code does not know which of them answers.
- `baseUrl` is an absolute address or a path such as `/v1`. A path works
  in a browser only.
- An answer with an error status is not thrown. It is a result with its
  `status`, and the problem in `data`.
- The client hands over any status, also one the spec does not name. So
  the code that calls it takes the success status it expects, 200 or 204,
  as success, and every other status as a failure.
- A request that got no answer is thrown: a failed connection as a
  `TypeError`, a cancelled request as an `AbortError`. An ordinary request
  also throws a `SyntaxError` when the body of the answer is not valid
  JSON.
- These and the other limits of the generated client are listed in
  [docs/DEPENDENCIES.md](docs/DEPENDENCIES.md#the-api-client-and-its-generator).
- An id goes into a path escaped, and only letters, digits and hyphens are
  let through, as the spec says. A request with any other id, such as
  `..` or `demo/chat/messages`, is not sent: it is thrown as a
  `RangeError`. So an id cannot turn a request into one for another path.
- The two chat requests give `result.stream`, read with `for await`. Each
  item is one event of the spec, told apart by its `type`: `delta`, `done`
  or `error`. A stream that ends without `done` or `error` has failed. The
  `AbortSignal` of the request stops it.
- The stream reader would connect again after a break only when a call
  passes `reconnect: true`. No call does: that would send the message of
  the user a second time.

A part of a page takes its client from `useApiClient()` in
`lib/api/provider.tsx`, and never makes one. The header of the case page
sends `GET /cases/{caseId}`, the review points send the request for the
list and the two requests of a decision, the chat sends the request for
its history and the two requests of an answer, and the demo controls send
`POST /demo/reset`; see [Case page](#case-page). The Next.js server has no
routes for these requests.

### Who answers

`ApiProvider` in `app/cases/api-provider.tsx` is around the case page and is
the one place that chooses who answers its client:

- With no `API_BASE_URL` the mock in the browser answers. This is the
  demo, and the default.
- With `API_BASE_URL` the client is made with that address and no
  transport of its own, so its requests go there with `fetch`. The mock is
  not opened and nothing is put into the session storage.

The interface has no switch for this. No real server is connected, and the
second way was never run against one: a test checks it with `fetch`
replaced. Nothing of the session is sent to such a server, so how it would
know the user is not built, and it has to allow requests from the address
of the app itself.

The answers of the API are kept by TanStack Query. Its provider is in
`app/cases/layout.tsx`, so only the pages behind the sign-in have it. On the
server every request gets a query client of its own; in the browser one
client lives as long as the page. When the session ends the client is
emptied, and what it was fetching is cancelled. A query that failed is not
asked again by itself: the failure is shown at once, with a button to try
again. A request and a change are sent whatever the browser says about the
network. The mock needs none, and a request to a server that cannot be sent
fails and is shown as a failure. Left to its default the library would
wait for the network, and the page would show neither a request nor a
failure.

## Mock API

In the demo no server answers the requests of the API: a mock in the browser
does. It is written from the spec and lives in `lib/mock-api`; its data
lives in `lib/demo-data`. The case page opens it through `MockApiProvider`
in `lib/mock-api/provider.tsx`:

```ts
const storage = openDemoStorage(window.sessionStorage, session.mark);
const mock = createMockApi({ storage, sessionHasEnded });
const api = createApiClient({
  baseUrl: `${window.location.origin}${MOCK_BASE_PATH}`,
  transport: mock.transport,
});
```

- The provider does this once for a page, in the browser, with the mark
  the server gave for the session. The client and the mock are kept outside
  React, so a render that is run again, a part of the page that is taken
  away and put back, and the double run of Strict Mode in development all
  get the same ones.
- The mock is not started while React renders. An effect of the provider
  starts it, or the first request when that comes earlier: the effects of
  the page run before the effect of the provider around it. So a render
  that React repeats or throws away writes nothing and registers nothing,
  and no request reaches a mock that has not started.
- When the browser refuses the session storage - it throws when the page
  asks for it, it gives none, or it refuses the first write - the demo does
  not start. In place of the page the visitor reads "The demo cannot
  start", with "Try again" and with the name of the user and "Sign out".
  "Try again" starts the demo once the browser allows the storage. No
  other storage takes its place.
- When the demo starts that way, the focus goes to the main heading of the
  page, and "The demo has started." is said to assistive technology.
- A browser can go on refusing a page that is already open after the
  permission was given back. In Chrome, in the check by hand, the page had
  to be loaded again after the site data was allowed. The message on the
  page tells the visitor to reload.
- The end of the session is watched beside the provider, not inside it. So
  the session also ends on a page that cannot start the demo, and a demo
  that starts late, after "Try again", gets no more time for its session.
- On the server nothing is opened: the session storage is a thing of the
  browser. The client the provider gives there sends no request.
- The provider hands `mock.close` to the end of the session, and the mock
  asks `sessionHasEnded` of `lib/auth/session-end.ts`. Nothing else removes
  the data: not a render, not a part of the page that goes away, not a
  reload.
- A page belongs to one session, because a sign-in and a sign-out load the
  next page in full. So the provider reads the mark once, and a different
  mark given to the same page later is not looked at.
- `mock.transport` is a function from `Request` to `Response`, so the
  typed client does not know that no server is behind it. A request the
  spec does not have gets no answer: it is thrown as a `TypeError`.
- The data is one invented case with six review points and prepared
  answers for the chat, in `lib/demo-data/fixtures.ts`. Only what the
  visitor changes is stored: the decisions and the chat, under one key of
  the session storage, with a version and the mark of the session.
- A reload keeps the work. Data of another version or of another session,
  and data that cannot be read, gives the starting set. So does data whose
  content is damaged, such as a time that is not a time or a message id
  that is not a UUID.
- A page takes the key when it opens the storage, and at no other time.
  After that it changes the data only while the key still holds its own.
  So a page of an older session that the browser brings back cannot write
  over the data of a newer session, cannot remove it, and cannot take the
  key back, also after the newer session has removed its data. A change
  that is refused this way gets no answer.
- A page whose key is gone, or is held by another session, does not
  recover by itself: every later change is refused until the page is
  loaded again. The new page takes the key and starts from the starting
  set.
- A request gets its answer after 200 ms, or after two seconds once
  `mock.setSlow(true)` was called. The answer is made in one step with no
  wait in it: the request is checked, the data is read, changed and
  written. So two changes at once both count, and a change never writes
  over newer data.
- A request that is cancelled before its answer changes nothing.
- `POST /demo/reset` works at once, before its own answer. Every other
  request that is running is cancelled, a read too, and ends as an
  `AbortError`; an answer that is being streamed is cut. No answer with
  the old data arrives after a reset.
- A reset puts back the data only. The switches of the mock stay as they
  are: slow requests stay slow, and a failure that was asked for with
  `failNextSave` or `failNextAnswer` still waits for its request.
- A chat answer is sent as events, a piece every 60 ms, or every 400 ms
  once `mock.setSlow(true)` was called. The message of the
  user is stored when the request is accepted, the answer when `done` is
  sent. One answer runs at a time. An answer that is stopped - the request
  is cancelled, or the reader lets go of the stream - is not stored, and it
  can be asked for again by the id of the message.
- The answers of the chat are prepared. A question that names a review
  point, by one of its words, gets the answer about that point. A question
  with "joke" in it, in any letters, gets the next of three jokes, and
  after the third an answer that there are no more. A joke is a short
  dialogue: an empty line after its first line, and the name of the
  speaker with a colon before what is said. Every other question gets one
  answer that offers a joke and two of the topics.
- Which joke is next is counted from the jokes that are stored, and the
  mock keeps no count beside the data. So an answer that was stopped or
  has failed uses up no joke, asking again tells the same one, a reload
  goes on where the chat was, and a reset starts with the first joke.
- `mock.failNextSave()` makes the next save or undo of a decision answer
  500 and store nothing; `mock.failNextSave(false)` takes back a failure
  that still waits. `mock.failNextAnswer()` ends the next chat answer with
  an `error` event after its first piece, and `mock.failNextAnswer(false)`
  takes that back. The two failures are apart: a save does not use up the
  failure of an answer, nor an answer the failure of a save.
- `mock.switches()` says whether the answers are slow, whether a failed
  save waits and whether a failed answer waits. `mock.onSwitch(listener)`
  tells a listener when one of the three changes, also when a failure has
  turned itself off: the one of a save when that save is answered, the one
  of an answer when that answer starts. The demo controls read them
  through `useMockSwitches()` in `lib/mock-api/switches.tsx`, which gives
  nothing when no mock answers.
- The mock checks the ids and the bodies of its requests by hand, a few
  fields each, and answers 400 with what is wrong. An id is decoded first,
  as a server reads a path. The contract test compares these checks with
  the schemas of the spec.
- The id of a message is taken in capital or in small letters and kept in
  small ones, in a body and in a path. So one UUID is one message: it is
  not stored twice, and a retry finds it, whatever the case.
- `mock.close()` is the end of the session for the mock: what is running
  is cancelled, the data of the session is removed, and every later request
  is refused. The mock closes itself when `sessionHasEnded` says so, which
  it asks when a request arrives and before anything is stored. The data of
  the session is removed also when its content is damaged. Data of another
  session or of a version the page does not know is left alone.
- When the browser refuses a write, such as into a full storage, the
  request gets no answer: it fails like a lost connection, and nothing is
  half stored.
- An extra field in a request is not refused: the spec forbids none.

## Case page

`/cases/demo` has its header, its layout, the review points, the chat and
the demo controls. The bar at the top holds the icon and
the name of the app, and at the right "Demo controls", the name of the user
and "Sign out". Under it `CaseHeader` in `features/case` shows, in a white
card, the case that `GET /cases/{caseId}` answers with.

- The hook `useCase` in `features/case/use-case.ts` asks for the case
  through `useApiClient()` and TanStack Query. The id is the one of the
  route, in the request and in the key of the query. The signal of the
  query goes to the client, so the request is cancelled when the header
  goes away before the answer.
- 200 is the case: the name of the client is the main heading of the page,
  and the financial year is shown with its dates, as the spec defines it -
  2025 is 1 July 2024 to 30 June 2025.
- 404 is shown as "This case was not found." It is an answer and not a
  failure, so there is no button to ask again.
- Every other status, 400 and one the spec does not name among them, and
  a request that got no answer are shown as "The case could not be
  loaded." with "Try again".
- Until the answer comes the heading reads "Case" and a status line says
  "Loading the case...". The server sends the page in this state: in the
  demo the mock answers in the browser only.
- "Try again" stays in its place, inactive, while the case is asked for
  again, so the keyboard focus is not lost. A failure that comes back is
  said again. When the case comes, the button goes away and the focus
  moves to the heading - unless the user has moved it to another control
  in the meantime. The page is not scrolled to the heading.
- Only the answer to that button moves the focus. A request that the page
  repeats by itself - the query library asks again when the window gets
  the focus - leaves the case on the screen while it runs and when it
  fails, and moves no focus.
- The messages are announced: the failure and the case that was not found
  as alerts, the loading as a status.
- The progress count stands beside the name of the client. The header has
  a place for it and does not know what the page puts there; see
  [Filter and progress](#filter-and-progress).

### Review points

`ReviewPoints` in `features/review-points` asks for
`GET /cases/{caseId}/review-points` through `useApiClient()` and TanStack
Query, and shows each point as a white card.

- A point and a decision have the types of the generated client. The
  feature has no models of its own.
- A card has the title with the state of the decision beside it, what was
  found and the suggested next step. On a light grey column at its right
  stand the figure and the document it comes from, with its place when it
  has one. The document is text, not a link.
- An amount comes in cents and is shown in Australian dollars by
  `Intl.NumberFormat`, as `$18,450.00`.
- The state is said in words, with a small picture and a colour: "Open" in
  amber, "Accepted" in green, "Rejected" in red.
- A card goes by its own width, not by the width of the window. From 42rem
  of card width the facts stand at the right; below that they are a band
  across the card, and the state moves under the title.
- Until the answer comes a status line says "Loading the review points...".
- A failure is shown as "The review points could not be loaded." with "Try
  again": any status but 200 and 404, a request that got no answer, and a
  200 with no list in it.
- A case with no points says "This case has no review points." A 404 says
  "The review points of this case were not found." and has no button.
- "Try again" keeps the focus while it asks. When its answer comes the
  focus goes to the heading of the first point, or to the message that
  stands in place of the list, unless the user has moved it. A request the
  page repeats by itself keeps the list on the screen and moves no focus.
- The list is asked for once, however many parts of the page read it.

### Decisions

An open point has "Accept" and "Reject"; a decided one has "Undo".

- "Reject" opens a note in the card: optional, up to 500 characters, with
  a count of them, and with "Reject" and "Cancel". "Cancel" and Escape
  close it and give the focus back to "Reject".
- The count is of characters as the API counts them, so an emoji is one.
  A note is sent without the spaces around it, and an empty one is not
  sent.
- A decision is shown at once, before the answer. The page does not write
  it into its copy of the list: it lays the save that is running over what
  the API last said. So a failure needs no rollback of the list, and the
  failure of one point cannot touch another.
- While a save runs the card says "Saving...", and the buttons of that
  point are inactive and keep the focus. A second press sends nothing.
  Different points are saved side by side. A save is sent once: nothing
  repeats it by itself.
- When the answer comes the decision is written into the copy of the list.
  A request for the list that is running at that moment is cancelled
  first: its answer was asked for before the save and would put the old
  state back. It is then asked for again, because whoever sent it still
  needs the list.
- A save that fails leaves the point as it was and says so on the card,
  with "Try again", which sends the same decision with the same note, and
  with "Dismiss". A failure is any status but 200 for a save and 204 for
  an undo, and a request that got no answer.
- A save that was cancelled, by a reset of the demo or by the end of the
  session, is not a failure: the point goes back and nothing is said.
- When the answer to Accept or Reject comes, the focus goes to the heading
  of the next open point: the next one below, or else the first one above.
  With none left it stays on the point. After Undo and after "Dismiss" it
  goes to the heading of the point itself. It moves only when it was still
  in the card of the save.
- A save that worked is announced as a status, with the count: "Accepted:
  ... 2 of 6 decided." A failure is an alert that names the point.

### Filter and progress

- "All", "Open" and "Decided", each with its count, stand in the row of
  the heading "Review points", at the right; on a narrow screen in a row
  of their own. They are radio buttons of the browser, so the arrow keys
  move the choice. "All" at the start; the choice is not kept across a
  reload.
- The counts follow a decision at once and go back when the save fails.
- A card that the filter does not show stays in the page, hidden, so a
  note that is being written in it is kept. A point whose save is running
  or has failed is shown under every filter until that is settled.
- Under "Open" a point that was decided leaves the list when it is saved.
  The focus is by then on the next open point, or on the message when none
  is left. Under "Decided" a point whose decision was undone leaves the
  same way.
- A filter that shows nothing says "No open points. Every point is
  decided." or "No decided points yet."
- `ReviewProgress` shows "2 of 6 decided" with a small bar under the
  words, in the header of the case. The page puts it there:
  `features/case` imports nothing of `features/review-points`.
- While the list is loading, could not be loaded or has no points there is
  no count: the list says its state once.

### Chat

`Chat` in `features/chat` shows the history that
`GET /cases/{caseId}/chat/messages` answers with and, under it, the message
field. `ChatSession`, a provider that the page puts around `CaseWorkspace`,
holds what has to outlive the chat: the chat is taken out of the page when
its panel closes and when the width crosses 1024 px.

- A message of the user stands at the right and an answer at the left,
  each with who wrote it above it, in words: "You" and "Assistant". The
  line breaks of a message are kept.
- Until the history comes a status line says "Loading the chat...". A
  failure is shown as "The chat could not be loaded." with "Try again"; a
  404 says "The chat of this case was not found." and has no button; a
  chat with no messages says "No messages yet. Ask a question about this
  case." - unless it was given a first message to open with, as it is in
  the demo. The message field is there once the history is.
- `ChatSession` is the one reader of the history. So it is asked for once,
  also while the chat panel is closed, and opening the panel sends nothing.
- Enter and "Send" send the message, and Shift+Enter starts a new line.
  The Enter that ends a word composed with an input method does not send.
  A message is sent without the spaces around it, one of spaces only is
  not sent, and the text is cut at 2000 characters, counted as the API
  counts them.
- The field is one line high and takes its height from its text, up to
  about six lines; a longer text scrolls inside it. This is the
  `field-sizing: content` of CSS and no script, so a text that is put back
  into the field has its height at once. In a browser that does not know
  the property the field stays one line high and scrolls.
- The message is on the screen at once, with an id that the page makes, a
  UUID, and the field is empty. The answer is read from the stream of
  `sendChatMessage` and grows piece by piece, with "Answering..." under
  it. "Send" reads "Stop" meanwhile, in the same button, so the focus
  stays. One answer runs at a time: the next message can be typed, and is
  sent after it.
- A question of this page with what is known of its answer is an
  exchange. The list is the history of the API with the exchanges of the
  page laid over it, matched by the id of the question, and what the
  history holds is shown from the history. Nothing is written into the
  cached history by hand. When an exchange ends the history is asked for
  again. So an answer for the history that was asked for before a message
  neither takes that message from the screen nor shows it twice.
- "Stop" cancels the request. The part that came stays and is marked
  "Stopped", and a new message can be sent at once. Stopped before the
  API has answered, the question stays on the screen with the same mark;
  in the demo the mock has not stored it, so a reload does not bring it
  back.
- An `error` event, a stream that ends without `done`, any status but 200
  and a request that got no answer are a failure: the part that came
  stays, with the alert "The answer was not completed." under it.
- "Try again" stands under the last question when it has no answer and
  none is running: after a failure, after "Stop", and after a reload,
  where the words beside it say "This question has no answer yet." It
  asks for the answer with `requestChatAnswer`, by the id of the question,
  and the new answer takes the place of the part that came. The question
  is sent again, with the same id, only when the API answers 404 with
  `message-not-found`. On 409 with `answer-exists` the answer is read
  from the history; when the history cannot be read, the failure stays.
  "Stop" while the history is read lets go at once: the answer is marked
  "Stopped" and a new message can be sent. The request for the history is
  not cancelled, and what it brings is shown when it comes.
- Every request for an answer has a mark of its own, and an event counts
  only while its request is the one of its question. So nothing of an
  earlier stream changes the page after "Stop", after "Try again" or
  after a reset. A request that a reset or the end of the session
  cancelled is not a failure and shows nothing.
- The list goes to its end when the user sends a message, and follows an
  answer only while the user is at the end. A user who reads earlier
  messages is not moved.
- A whole answer is said to assistive technology once, as "Assistant:"
  with its text, and a stop as "Answer stopped."; the text that grows is
  not a live region. An answer that ends while the chat panel is closed is
  not said when the panel is opened. After "Try again" the focus is in the
  message field, and nothing that ends later moves it.
- The text being typed, the exchanges with their parts and marks, and an
  answer that is running stay when the panel is closed and when the width
  crosses 1024 px. A reload keeps what the API has stored: the questions
  and the whole answers.
- A reset of the demo starts the chat again where it stands, on the sign
  of `lib/api/data-epoch.ts`. The request that is running is cancelled
  with no error; the exchanges, the marks and the text being typed go; and
  from that moment the chat shows nothing of the history it holds, which
  is of the data that was replaced. What a message shows of a copy goes as
  well: the list of messages is made anew on that sign, so the first
  message of the demo, which stays, has no tick and no message of a
  refusal, and the status line says nothing of a copy. A copy that ends
  after the reset shows nothing. It asks for the history again itself,
  so a reset that could not be done shows the messages that are still
  there. An exchange that is started while the reset is still running is
  of the new data and stays.
- A message of the assistant that has text has a small button at its top
  right corner, `CopyButton` of `features/chat/copy-button.tsx`: on the
  line of "Assistant", in line with the right edge of the answer, so it
  takes no room from the text and never lies over it. It is always
  visible. An answer has none while it comes; one that was stopped or has
  failed has it, for the part that came. A message of the user has none.
- A press puts the text of the message on the clipboard with
  `navigator.clipboard.writeText()`: the text as the API sent it, with its
  line breaks, and nothing of the page around it. For two seconds the
  picture is a tick, and the name and the tooltip of the button are
  "Copied" in place of "Copy response". The tooltip is the `title` of the
  button, so the browser shows it. The focus stays on the button.
- A copy can be refused: by the browser, or because a page that is not
  served over HTTPS or from `localhost` has no clipboard. Then nothing
  says that it worked. The button stays as it was and keeps the focus, and
  a press tries again. Under the line of the button stands "Couldn't copy.
  Try again.", the red message of `components/ui/error-message.tsx`. It
  stays until a copy works. Only the answer whose copy failed last has
  it, and it goes when that answer is asked for again and with a reset.
- The result is said to assistive technology. A copy is said in the
  status line of the chat, as "Copied.", each time in an element of its
  own, so the same words are said again; the line holds the last thing
  that happened, a copy or the end of an answer. A refusal is said by its
  message, which is an alert and is put into the page anew for every
  refusal.
- A whole answer can have phrases of its text that the user picks as the
  next message: buttons inside the text, with the look of a label, in a
  frame of their own. A press
  puts the phrase into the message field, in place of what was typed
  there, and the focus into the field; nothing is sent until Enter or
  "Send". An answer that is running, was stopped or has failed has none,
  and neither has a message of the user.
- The chat does not know which phrases these are. It asks
  `useAnswerPrompts()` of `features/chat/answer-prompts.tsx`, and with
  nobody to say so no text has any. In the demo `ApiProvider`, the place
  that chooses the mock, gives it `promptsIn()` of
  `lib/demo-data/fixtures.ts`, which knows two answers of the mock by
  their whole text: the one to a question it has no answer for, with
  "joke", "motor vehicle expenses" and "the loan to a director", and the
  one after the last joke, with the two topics. No markup is read out of a
  message.
- In the same way the chat can be given a first message to open with. In
  the demo it is the answer that offers a joke and the two topics, so the
  labels are there before anything is asked. It stands first, above the
  history, also after messages were sent, after a reload and after a
  reset. It is no message of the API: it is not stored, not sent, and
  uses up no joke.
- The jokes of the demo are dialogues. `speakersIn()` of the same file
  names the speakers of each, and the chat shows a name in bold at the
  left, with what the speakers say in one column beside the names; a line
  that nobody says runs across the whole width. It is shown that way while
  the joke is still coming. The text of the message stays as the API sent
  it.
- With `API_BASE_URL` set the chat sends the same three requests to that
  address, no text of that API becomes a control or a dialogue, and the
  chat opens with no first message of its own. That was never run against
  a server.

### Demo controls

`DemoControls` in `features/demo-controls` is a button in the bar that
opens a panel. It is there only when the mock answers: with `API_BASE_URL`
set it shows nothing, and it needs no setting of its own.

- "Reset demo" sends `POST /demo/reset`. Every point is open again, the
  count is back at 0 of 6, and the chat holds its first message only.
- A reset cancels the saves that are running, with no error. It clears the
  messages of saves that failed, with their "Try again", and a note that
  is being written. The filter and the three switches stay as they are.
  What it does to the chat is under [Chat](#chat).
- While it runs the panel says "Resetting...", then "The demo was reset."
  or "The demo could not be reset. Try again.", and the button can be
  pressed again. A page that could not ask for its data again after the
  reset counts as a reset that did not work.
- A reset that ends after its panel was closed is said all the same: a
  status line outside the panel, for assistive technology, says "The demo
  was reset." or "The demo could not be reset." The panel is not opened by
  force. When it is opened again it shows how the reset ended, and it
  forgets that when it is closed.
- "Slow requests": every answer takes two seconds, and a chat answer
  brings a piece every 400 ms.
- "Fail next save": the next Accept, Reject or Undo fails once, and the
  switch turns itself off when that has happened. It can be switched off
  before that.
- "Fail next answer": the next chat answer fails once, after its first
  piece, and the switch turns itself off when that answer has started. It
  can be switched off before that. It leaves "Fail next save" alone, and
  that one leaves it alone.
- The switches show what the mock does at that moment.
- The cards start again when a reset is sent, because
  `startNewDataEpoch()` in `lib/api/data-epoch.ts` changes a number they
  take as their key. The list keeps its filter, and does not know that a
  reset of the demo replaced the data.
- A save that is started while a reset is still running, with its panel
  closed, is a save on the new data. It keeps its "Saving...", its failure
  and its place in the count, and it is not lost when the reset ends. That
  is why the cards start again when the reset is sent and not when it is
  done; a reset that then fails has cleared the notes all the same.
- The panel is the `SidePanel` of the chat panel: Escape closes it and the
  focus goes back to its button.
- In the demo every tab has data of its own, in its own session storage. A
  decision made in one tab does not come to another.

### Checking the case page by hand

The tests cover these steps in three browsers; this list is for a person
with a browser. It was gone through by hand on 2026-12-11, in Chrome, when
the page had its header and its layout and no review points yet. What that
found, and the two things it did not show, are under the list. Run
`npm run dev`, or `npm run build` and `npm run start`, and open
<http://localhost:3000> in a window at least 1100 px wide.

1. Press "Continue as demo user". Expected: the case page; for a moment
   "Loading the case...", then the heading "Demo Joinery Pty Ltd" and
   "Financial year 2025: 1 July 2024 to 30 June 2025"; "Signed in as Demo
   user" and "Sign out" at the right.
2. Look at the page at this width. Expected: two columns, "Review points"
   on the left and wider, "Chat" on the right; no "Open chat" button; the
   page itself does not scroll.
3. Make the window narrower than 1024 px. Expected: one column, "Review
   points"; the chat column is gone; "Open chat" stands beside the heading.
4. Press Tab until "Open chat" has the focus and press Enter. Expected: a
   panel "Chat" at the right edge, the focus on "Close"; Tab does not
   leave the panel; the page behind cannot be scrolled or pressed.
5. Press Escape. Expected: the panel is gone and the focus is on "Open
   chat". Open it again and close it with "Close", then with a click
   beside the panel: the same.
6. Open the panel and make the window wider than 1024 px. Expected: the
   panel is gone, the chat is the right column, nothing covers the page,
   and both columns can be used. Make the window narrow again: the panel
   stays closed.
7. At 320 px, by the device toolbar of the developer tools. Expected: no
   sideways scrolling, with the panel closed and open; the panel takes the
   whole width.
8. Zoom the browser to 200% in a window that is narrower than 2000 px.
   Expected: the layout of step 3, nothing cut off and no sideways
   scrolling.
9. In the developer tools open the session storage of the page. Expected:
   one key, `case-review-demo`. Reload the page: the key is there with
   the same `session`.
10. Open <http://localhost:3000/cases/demo> in a second tab by typing the
    address. Expected: the case page with a key of its own in its session
    storage.
11. In the first tab press "Sign out". Expected: the sign-in page, and the
    key `case-review-demo` is gone from the session storage. Open
    <http://localhost:3000/cases/demo>: the sign-in page again.
12. Sign in again, go to another site in the same tab and come back with
    the Back button of the browser. Expected: the case page, loaded again
    or as it was, and the session storage holds the key.
13. Block the site data of `localhost:3000` in the settings of the browser
    while the case page is open, and reload. Expected: either the sign-in
    page, when the browser drops the cookies of the session too, or "The
    demo cannot start" with "Try again" and "Sign out". Allow the site
    data again and press "Try again": the case page, or the same message
    until the page is loaded again.

What the check by hand found, and what it did not show:

- At step 13 the page had to be loaded again after the site data was
  allowed. The message on the page tells the visitor to reload.
- The message "The demo cannot start" was not seen by hand. The tests show
  it, with a refusal that a script makes.
- At step 12 it was not established that the browser took the page from
  its back-forward cache, so a real return from that cache is not checked.

Not in this list, because a browser cannot be made to show it in a few
minutes: the page that ends a session after 24 hours, and the error state
of the case header.

### Checking the review points by hand

For a person with a browser, on the case page of a demo user:

1. Press "Accept" on the first point. Expected: "Accepted" on the card,
   "Undo" in place of the two buttons, "1 of 6 decided" in the header.
2. Press "Reject" on the second point, write a note and press "Reject".
   Expected: "Rejected" and the note on the card, "2 of 6 decided". Open a
   note on another point and press Escape, then "Cancel": the note closes.
3. Press "Undo" on the first point. Expected: "Open" again, "1 of 6
   decided".
4. Reload the page. Expected: the same decisions.
5. Choose "Open", then "Decided", then "All". Expected: the open points,
   the decided ones, all of them, with a count beside each choice. With no
   decided point "Decided" says "No decided points yet."
6. Open "Demo controls" and turn on "Slow requests". Close the panel and
   accept a point. Expected: "Saving..." on the card for two seconds.
7. Turn on "Fail next save" and accept a point. Expected: the point is open
   again, the card says that the decision was not saved, and the count is
   as before. "Try again" saves it. In the panel the switch is off.
8. Press "Reset demo". Expected: "The demo was reset.", every point open,
   "0 of 6 decided"; the filter and "Slow requests" are as they were.
9. Open the case in a second tab. Expected: every point open there,
   whatever was decided in the first tab.
10. Go through steps 1 to 5 with the keyboard alone, at a width of 320 px,
    and with the browser zoomed to 200%.

The owner checked these by hand on 2026-12-11 and 2026-12-12, the decisions
in Chrome: Accept, Reject, the note, Undo, the decisions kept across a
reload, the filter, the progress count, the empty results, slow requests, a
failed save with its rollback and "Try again", the reset, the narrow
widths, and two tabs with data of their own. That was before this list was
written, so it did not follow these steps one by one, and step 10 with the
keyboard alone was not reported.

### Checking the chat by hand

For a person with a browser, on the case page of a demo user:

1. Type a question and press Enter. Expected: the question at the right at
   once and an empty field; "Assistant" with "Answering...", then the
   answer, which grows; the button reads "Stop", and "Send" again at the
   end.
2. Turn on "Slow requests" and send a question. While the answer comes,
   type the next one and press Enter. Expected: nothing is sent and the
   text stays. After the answer Enter sends it.
3. Press Shift+Enter several times. Expected: the field grows to six
   lines, then scrolls inside, and the messages above it take less room.
   Remove the text: the field gets lower. Send a message: one line again.
4. With several answers in the chat, scroll up while an answer comes.
   Expected: the list does not move. At its end it follows the answer.
5. Make the window narrower than 1024 px and open the chat. Type three
   lines, close the panel and open it. Expected: the text, with its
   height. Send a question with "Slow requests" on, close the panel while
   the answer comes, wait, and open it. Expected: the whole answer, once.
6. Press "Stop" while an answer comes. Expected: the part that came,
   "Stopped" and "Try again". "Try again" takes the part away, puts the
   focus into the message field and brings the whole answer. Press "Stop"
   at once, before the first words: the question stays, with "Stopped".
7. Stop an answer and reload the page. Expected: the question, and under
   it "This question has no answer yet." with "Try again".
8. Turn on "Fail next answer" and send a question. Expected: the first
   words, "The answer was not completed." and "Try again", which brings
   the whole answer. In the panel the switch is off.
9. With "Slow requests" on, press "Reset demo" while an answer comes.
   Expected: at once only the first message of the assistant is left,
   and the field is empty and one line high; "The demo was reset."
10. Reload the page. Expected: the finished answers are there.
11. Open the case in a new tab. Expected: the chat has one message of
    the assistant, in which "joke", "motor vehicle expenses" and "the loan
    to a director" are labels. Press one, with the
    mouse and with Tab and Enter. Expected: the phrase is in the message
    field, which has the focus, and nothing is sent. Change the text and
    press Enter: it is sent.
12. Ask for a joke four times. Expected: three jokes, each with the names
    of its speakers in bold and their words in one column, then an answer
    that there are no more, with the two topics as labels. Stop a joke and press
    "Try again": the same joke. Reload and ask again: the sequence goes
    on. Press "Reset demo" and ask: the first joke.
13. Press the button at the top right of an answer, with the mouse and
    with Tab and Enter. Expected: a tick for two seconds and the tooltip
    "Copied". Paste into a text editor: the text of the answer with its
    line breaks, and nothing else. A message of the user and an answer
    that is still coming have no such button. Stop an answer and copy it:
    the part that came. A copy that the browser refuses is not easy to
    make by hand: the tests make it.

The owner checked the look and the layout of the chat by hand on
2026-12-12, when it had its history and its message field and sent nothing
yet. Later that day the owner reported that the check by hand of the chat
as it was built after that had passed, the copy of an answer among it.
Which of these steps, which browser and which widths that check took was
not reported, and no check with a screen reader was.

### Look

One light theme: a navy bar with the icon and the name of the app, and under
it white panels on a light grey page. `PLAN.md`, "Look", holds the approved
direction and its colours.

- The colours are design tokens in `app/globals.css`: the values once, in
  `:root`, and a name for each role given to Tailwind. A component writes
  `bg-surface`, `text-ink-secondary` or `border-line`, never a colour
  value and never a colour of the stock Tailwind palette.
- `components/ui/button.tsx` has three looks: `primary` in navy for the
  main action, `secondary` in white with a line, and `ghost`, which takes
  the colour of the text around it and so serves on the navy bar and on a
  white card alike. The cursor is set there, once: a pointer on an active
  button, "not allowed" on an inactive one.
- `components/ui/brand.tsx` shows the icon of the app, `app/icon.svg`,
  with its name: on the bar, on the sign-in page and on the page that says
  the demo cannot start.
- `components/ui/pane.ts` holds the classes of a white panel with its
  heading row. The chat column and the chat panel of a narrow screen both
  use them. A panel can hand its body over with no padding, to a part that
  fills it and lays it out itself: the chat does.
- `components/ui/error-message.tsx` is the red message that is an alert.
- A state has three pairs of roles, each a colour with its surface:
  `success`, `error`, and `attention`, the amber of a review point that
  is still open. `line-field` is the line of a text field.
- The focus ring is navy on a light surface and white on the navy bar.

### Layout

`CaseWorkspace` in `app/cases/case-workspace.tsx` puts the two parts of the
page under the header: "Review points" and "Chat". Each part is a named
region with its heading. What is inside comes from `features/review-points`
and `features/chat`.

- From 1024 px the parts are two columns, the review points on the left
  with about 65% of the width, the chat on the right with the rest. The
  page is as high as the window: the header stays, and each column scrolls
  by itself under its heading.
- Below 1024 px there is one column, the review points, and the page
  scrolls as one, header included. At 400% zoom a header that stays would
  take most of the screen.
- There the chat is a panel over the review points, opened with "Open chat"
  beside the heading. On a phone it takes the whole width; on a wider
  screen it stands at the right edge.
- While the panel is open the focus stays inside it and the rest of the
  page cannot be reached or scrolled. Escape, "Close" and a press beside
  the panel close it, and the focus goes back to "Open chat".
- The panel is `components/ui/side-panel.tsx`, our component over the
  Dialog of Radix. No code of ours keeps the focus, listens for Escape or
  stops the scrolling. It appears and goes at once: nothing moves, so there
  is nothing for `prefers-reduced-motion` to switch off.
- The chat is in the page once at a time, in the column or in the panel.
  What is shown of it is made again when it moves between them: when the
  panel opens, and when the width crosses 1024 px. Its state is not lost:
  `ChatSession` holds it above both places. A panel left open goes when
  the screen gets wide and does not come back by itself.
- The chat fills the body of its pane and lays it out itself: the list of
  messages scrolls, and the message field stays under it. The body of the
  pane, in the column and in the panel, scrolls only when the window is too
  low for both, so that at 320 px with the text at twice its size the list
  and the field can both be reached.
- A panel that is open when the screen gets wide leaves nothing behind: no
  cover over the page, no lock on its scrolling, no hold on the focus.
  "Open chat" is not shown on a wide screen, so the focus goes to the page
  itself and not to a control.
- A part can put a control into the row of its heading, with
  `InPaneHeader` of `components/ui/pane-header.tsx`. The filter of the
  review points stands there, and its state stays in the list.
- From 1024 px the column of the review points keeps 12 px free at its
  right, so its scrollbar does not touch the cards.
- The two columns start at 64rem, the `lg` of Tailwind: 1024 px at the
  usual text size of a browser, later with a larger one.
- The server does not know the width. It sends both columns and the button,
  and the styles show what fits, so nothing jumps when the page starts.
- No sideways scrolling from 320 px, also with the text at twice its size.

## Available commands

| Command | What it does |
|---|---|
| `npm run dev` | starts the development server |
| `npm run build` | builds the app for production |
| `npm run start` | serves the production build; run `npm run build` first |
| `npm run api:lint` | lints the OpenAPI spec |
| `npm run api:generate` | writes the API client in `lib/api/generated` from the spec |
| `npm run api:check` | checks that the generated client is current; writes nothing |
| `npm run lint` | runs ESLint, then Biome with the format check |
| `npm run lint:eslint` | runs ESLint alone |
| `npm run lint:biome` | runs Biome alone |
| `npm run format` | fixes the formatting and the order of imports |
| `npm run typecheck` | generates the route types, then runs the TypeScript check |
| `npm run test` | runs the unit and component tests once |
| `npm run test:watch` | runs them again on every change |
| `npm run test:coverage` | runs them once and writes a coverage report |
| `npm run e2e` | builds the app, then runs the end-to-end and accessibility tests in three browsers |
| `npm run e2e:ui` | opens the same tests in the interactive mode of Playwright |
| `npm run check` | runs every check: the spec lint, the generated client, the types, the lint, the unit and component tests, the build, the end-to-end tests |

## Code quality

Two tools share the lint, and a rule lives in one of them only:

- ESLint checks the code: JavaScript and TypeScript rules with type
  information, React Hooks and Next.js.
- Biome checks accessibility and a few JSX rules. It also formats the code
  and orders the imports.

A warning fails the check in both tools. The type check is a command of its
own. Why there are two tools, and what each of them covers, is explained in
[docs/DEPENDENCIES.md](docs/DEPENDENCIES.md#lint-and-format-two-tools-one-job-each).

## Tests

The tests cover the settings, sign-in, the pages behind it, the API client,
the mock of the API, the header of the case page, the review points, the
chat and the demo controls.

### Unit and component tests

Vitest runs them in Node.js. A test of a component or of a browser API
starts with the line `// @vitest-environment jsdom`: it gets jsdom, a browser
environment inside Node.js, and Testing Library. A test file sits beside the
code it tests and ends in `.test.ts` or `.test.tsx`.

```bash
npm run test            # once
npm run test:watch      # again on every change
npm run test:coverage   # once, with a coverage report
```

The coverage report is printed, and written to `coverage/index.html`. No
minimum is set.

The tests of sign-in run the real library through its HTTP handler; nothing
of it is replaced by a stub:

- `lib/env.test.ts` - the settings: a valid set, each missing value, a
  wrong address, a short secret, a wrong `true` or `false`, the address of
  an API in its allowed and refused forms, and an error message that never
  repeats a value.
- `lib/auth/server.test.ts` - a demo session and its cookies; the check of
  a session with no cookies, with changed cookies and with a part missing;
  the end of a session after 24 hours, with the clock moved and no waiting;
  two copies of the app with the same secret and with different ones;
  the mark of a session: the same at every check, different for every
  session, none of its secrets; sign-out; the demo user switched off; the
  limit on requests; a request from another site.
- `lib/auth/microsoft.test.ts` - the Microsoft sign-in against a stand-in
  for Microsoft that signs ID tokens with a test key: a valid token; an
  account with no email; a token with a wrong signature, algorithm,
  audience, issuer or time, or with a required claim missing; an ID token
  handed in by a client; the keys of Microsoft out of reach; a sign-in
  cancelled at Microsoft; the tokens of Microsoft not kept; two accounts
  that share an email.
- `lib/auth/failure.test.ts` - the reason a sign-in came back with.
- `instrumentation.test.ts` - a server that stops when a setting is wrong.

The component tests of the pages run the real browser client of the
library; only `fetch` is replaced:

- `app/sign-in/sign-in-screen.test.tsx` - the sign-in page: both entries;
  no demo entry when the demo user is switched off; a sign-in that is
  running; the messages after too many attempts, after a failure and after
  a sign-in cancelled at Microsoft; a page that the browser brings back
  from its cache.
- `features/sign-in/signed-in-user.test.tsx` - the name of the user, the
  label for an account with no name, a sign-out that did not work.

No automated test calls Microsoft. A sign-in with real accounts is checked
by hand: see
[Checking the Microsoft sign-in by hand](#checking-the-microsoft-sign-in-by-hand).

The tests of the API client run the generated client through
`lib/api/client.ts`, with a small transport of their own in place of a
server:

- `lib/api/client.test.ts` - the transport that is given, and the network
  when none is; the base address, the method and the path of all eight
  requests, and the body; an answer with JSON, with no body and with a
  problem; a failed connection and a cancelled request, told apart; ids
  that the spec allows, and ids that would change the path, refused before
  anything is sent; the answer stream: its events in order, the first one
  given while the stream is still open, an end without `done`, a break, a
  cancellation while the reader waits, and no request sent twice. Its last
  test holds calls that
  the spec does not allow: the type check fails if one of them compiles.
- `app/cases/query-client.test.ts` and `app/cases/query-provider.test.tsx` -
  a query client of its own for every call on the server, one client kept
  across renders in the browser, a request and a change that are sent also
  when the browser says it has no network, and a client that is emptied,
  with its requests cancelled, when the session ends.
- `lib/api/provider.test.tsx` - a part of a page gets the client that was
  given, and is refused with no provider above it.
- `app/cases/case-workspace.test.tsx` - the layout with the real panel, on
  a stand-in for the width of the screen, which jsdom does not know: two
  named regions on a wide screen; no chat in the page on a narrow one until
  the panel is opened; the panel opened with the keyboard, the focus kept
  inside it, the rest of the page out of reach, Escape and "Close" with
  the focus back on "Open chat"; a panel left open when the screen gets
  wide; a control that a part puts into the row of its heading. `app/cases/case-workspace.server.test.tsx` - what the server
  sends, in Node.js, where there is no window to ask for a width.
- `features/case/case-header.test.tsx` - the header of the case with the
  real query client. With the real mock behind the API client: the loading
  line, then the client and the financial year of the answer; a case the
  API does not have. With a small transport in place of a server, because
  the mock never fails this request: the id of the route in the request,
  and a new request for another id; the request cancelled when the header
  goes away; a failure - a status of the spec, a status it does not name,
  a lost connection - shown at once and asked for only once; "Try again",
  which keeps the button and its focus while it asks, says a second
  failure again, and puts the focus on the heading when the case comes,
  without scrolling to it, but takes it from no other control; a request
  the page repeats by itself, which keeps the case on the screen while it
  runs and when it fails, and moves no focus, also after a try of the user
  that failed; "Try again" pressed while the browser says it has no
  network, which still sends the request; the place beside the name of
  the client, filled by the page and left empty.
- `app/cases/api-provider.test.tsx` - who answers: with the address of an
  API the requests go there with `fetch`, no demo data is opened and the
  page has no demo controls; with none the mock answers, no server is
  asked and the controls are there. And the real sign-out on the page
  where the demo cannot start.

The tests of the review points and of the demo controls run the real query
client, the real API client and the real mock, with the timers of the test
tool in place of waiting. A small transport stands in for a server where
the mock never gives the answer that is needed:

- `features/review-points/review-points.test.tsx` - the list: the loading
  line, then the six points in the order of the API; what a card shows; a
  decision that is stored; the request, and its cancellation; a case with
  no points; a case the API does not have; a failure in four forms, a 200
  with no list among them; "Try again" and its focus; a request the page
  repeats by itself.
- `features/review-points/decisions.test.tsx` - Accept, shown at once and
  then stored; Reject with a note, with none and with spaces only; the
  limit of 500 characters, an emoji counted as one; "Cancel" and Escape;
  Undo; a reload; the focus after a save: the next open point, the first
  one above, the point itself, not a point that is still being saved, and
  left alone when the user has moved it.
- `features/review-points/decision-failures.test.tsx` - a save that fails,
  with "Try again" and "Dismiss"; the statuses and the lost connection
  that count as a failure; an undo that fails; two saves at the same
  moment, with a failure and with none; a second press; a request for the
  list that was sent before a save worked, dropped and asked for again; a
  save cancelled by a reset and by the end of the session.
- `features/review-points/filter.test.tsx` - the three choices and their
  counts; a filter that shows nothing; a note kept in a card that is
  hidden; the counts that follow a decision and go back; a point whose
  save is running or has failed under a filter that does not show it; the
  focus when a point leaves the list.
- `features/review-points/review-progress.test.tsx` - the count while the
  list loads, after a decision, after a failure and after Undo; no count
  with no list; one request for the list.
- `features/review-points/format-amount.test.ts` - cents as Australian
  dollars.
- `features/demo-controls/demo-controls.test.tsx` - the panel alone: no
  panel when no mock answers; the four controls and the words beside
  them; the keyboard; the switches and the mock; a failure of a save and
  one of an answer that turn themselves off; the reset with its waiting,
  its failure and the next press;
  a reset that ends after the panel was closed, done or not: said outside
  the panel and shown when the panel is opened again.
- `app/cases/demo-controls.test.tsx` - the controls with the list and the
  count: a reset after several decisions, during a save and during a
  request for the list; the cards started again, also by a reset that
  could not be done; a save that is started while a reset is still
  running, which keeps saving, shows its failure, does not undo the reset
  and is not disturbed by an earlier save that the reset cancelled; slow
  requests; one failed save with its rollback and "Try again". It is here
  and not in a feature, because a feature does not import another.

`lib/mock-api/component-test-kit.ts` and
`features/review-points/test-kit.tsx` hold what these tests share. The
arrow keys of the filter are the browser's own and jsdom does not have
them: the end-to-end test presses them.

The tests of the chat run the same real parts. Where the order of the
answers matters a small transport stands in for a server, with an answer
stream that the test feeds event by event:

- `features/chat/chat.test.tsx` - the history: the loading line, then the
  messages in the order of the API, each with who wrote it and with its
  line breaks; no messages; a case the API does not have; a reload; the
  request, its cancellation, and one request also when the chat comes into
  the page later; a failure in four forms, "Try again" and its focus; a
  request the page repeats by itself, which does not scroll a reader; the
  list that opens at its end; the message field under the messages.
- `features/chat/exchanges.test.ts` - the exchanges with no page around
  them: the pieces of an answer joined; its end; an event that comes after
  the end, of another request, or after a reset, which changes nothing; a
  question asked again; what the history holds and no longer holds; the
  order on the screen; which answer says that it was stopped, has failed
  or was never given, and which one can be asked for again.
- `features/chat/sending.test.tsx` - Enter, "Send", Shift+Enter and the
  Enter of an input method; spaces and the limit of 2000 characters; the
  answer of the mock, which grows, is announced once and takes no focus;
  "Send" and "Stop" in one button; one answer at a time; the history and
  the exchanges of the page with answers that come before, during and
  after a message; the list that follows an answer and leaves a reader
  alone.
- `features/chat/stop-and-retry.test.tsx` - "Stop", also before the API
  has answered; a failure in seven forms; "Try again" under the last
  question only, after a reload, with an answer that takes the place of
  the part, after a 404 with `message-not-found` and after other
  refusals, after a 409 with `answer-exists` with a history that can and
  cannot be read, with "Stop" while that history is read and a new
  question sent before it has come, and its focus; with the mock, a
  question that is stored once; an answer cancelled by a reset and by the
  end of the session.
- `features/chat/copy.test.tsx` - the button that copies an answer, with
  a stand-in for the clipboard, which the test browser does not have: on
  every message of the assistant that has text, also on the first one the
  chat is given; on no message of the user, on no question without an
  answer and on no answer that is coming; the whole text of a plain
  answer and of a dialogue, with its line breaks; the part of an answer
  that was stopped or has failed; the tick, the name and the tooltip for
  two seconds, counted from the last press; the focus; Tab, Enter and the
  space bar; a copy that the browser refuses and a page with no
  clipboard, which show no tick, keep the focus, say "Couldn't copy. Try
  again." under the line of the button and can be tried again; that
  message anew for each refusal, under the answer pressed last, gone
  after a copy that works and when its answer is asked for again; what is
  said of a copy, also twice in a row and before and after an answer; a
  reset, after which the first message has no tick, no message of a
  refusal and nothing said, also for a copy that ends after it.
- `app/cases/chat.test.tsx` - the chat in the real `CaseWorkspace`: the
  text being typed, an answer that is running, and the parts and marks of
  answers that were stopped or have failed, kept when the panel is closed
  and when the width crosses 1024 px both ways, with one request.
- `app/cases/chat-demo-controls.test.tsx` - the chat with the demo
  controls: a reset during an answer, with and without a mock that cuts
  the stream; no message of before a reset from the moment it is sent, and
  none by an answer for the history that comes late; a reset that could
  not ask for the history again, and one that could not be done; an
  exchange that is started while a reset is still running; slow pieces;
  one failed answer with "Try again"; a failure that is taken back; the
  jokes, which start with the first one again after a reset.
- `features/chat/prompts.test.tsx` - the phrases that an answer names, on
  a stand-in for who names them: controls inside the text; each one put
  into the message field in place of what was typed, with the focus there
  and nothing sent until Enter; Tab, Enter and the space bar; no controls
  with nobody to name them, in a message of the user, and in an answer
  that is running, was stopped or has failed; a first message that the
  chat is given to open with, in place of the words of an empty chat,
  which stays first and is no message of the API; an answer that is a
  dialogue, with the names of its speakers in bold, also while it comes,
  and plain with nobody to name them.
- `features/chat/demo-answers.test.tsx` - the jokes of the mock in the
  chat: a joke that comes through the stream, with its line break; no joke
  used up by "Stop" or by a failure, with "Try again" and one stored
  question; the next joke after a reload.
- `app/cases/chat-prompts.test.tsx` - who names the phrases, with the real
  `ApiProvider`: with the address of an API the words of a demo answer
  stay plain, and a chat with no messages says so; with the mock the chat
  opens with its first message, which is not stored, the phrases of its
  two answers are controls that put their words into the message field,
  and the speakers of its jokes are named in bold.

`features/chat/test-kit.tsx` holds what these tests share, and
`app/cases/screen-test-kit.ts` the stand-in for the width of the screen.
The height of the message field is checked in the browsers only: jsdom
lays nothing out.

The tests of the mock run the real mock over the session storage of jsdom,
with the timers of the test tool in place of waiting:

- `lib/demo-data/storage.test.ts` - the demo data in the session storage:
  a reload; another session; an older version, a wrong form, a time or an
  id that is not valid and text that is not JSON, each answered with the
  starting set; a storage the browser
  refuses to read or to write; a key that a newer session has taken, which
  the older one can neither write, remove nor take back; clearing, which
  leaves the data of a later session.
- `lib/mock-api/mock-api.test.ts` - the eight requests through the
  generated client: the starting set; a decision stored, repeated, replaced
  and undone; a save that fails once; slow requests, the pieces of an
  answer among them; the state of the three switches of the demo controls,
  and the two failures kept apart; the chat with its
  answer stream, a message sent twice, one id in capital and in small
  letters, an answer asked for again, an answer that fails; the jokes in
  their order, asked for in other words and letters, not used up by an
  answer that failed or was stopped, after a reload and after a reset; the
  speakers that each joke names; the phrases of the two answers that name
  some; reset; a reload, also in the
  middle of an answer.
- `lib/mock-api/concurrency.test.ts` - two changes at once; a request
  cancelled before its answer and before it is sent; a reset while a
  change, a read and an answer stream are running; one answer at a time;
  Stop; one message sent twice at the same moment; a page of an old
  session that the browser brings back, whose waiting change is not stored
  over the data of the new session; closing the mock. After a reset and
  after a cancellation no timer and no listener is left, and the next
  answer is free to start.
- `lib/mock-api/contract.test.ts` - the contract test, with no client in
  between: a real `Request` goes to the mock and the real `Response` is
  checked against the spec. Every one of the 26 answers the spec names for
  its eight operations has a scenario: the status, the content type, and
  the body or every event of the stream. The stream is checked as it is
  sent: the lines of each event, their order, one last event, the text of
  `done`. Tables of ids and bodies compare the checks of the mock with the
  schemas of the spec.
- `lib/mock-api/spec-contract.test.ts` - the check itself, on answers
  written by hand: it refuses a status the operation does not have, a wrong
  content type, a body that breaks a schema and a stream out of order.
- `lib/mock-api/session-end.test.ts` - the mock with the real end of a
  session: a sign-out that worked and one that did not; the time of the
  session running out in an open tab, in a tab the user comes back to,
  just before a request, while a change waits for its answer and in the
  middle of an answer stream; the end of an old session, which leaves the
  data of a new one.
- `lib/mock-api/provider.test.tsx` - the provider with the real client,
  mock, storage and end of a session, under Strict Mode: one client across
  renders and a part of the page put back, with nothing removed; a reload,
  which keeps the work, and another session, which starts again; a render
  alone, which touches no storage; a request sent from an effect of the
  page, answered although it comes before the effect of the provider; a
  browser that refuses the session storage in three ways, with the message,
  "Try again" and the way to sign out, and the demo that starts once the
  storage is given, with the focus on the heading and a notice for
  assistive technology; the end of the session, which cancels what is running,
  removes the data and refuses what comes later; a session whose time is
  up, ended at the next request.
- `lib/mock-api/provider.server.test.tsx` - the same provider rendered in
  Node.js, where there is no session storage: it renders, and its client
  sends nothing.
- `lib/auth/session-end.test.ts` and
  `features/sign-in/session-end.test.tsx` - the end of a session in the
  page: every cleanup runs, also when one throws, and at once when it is
  registered after the end; the timer; a number of
  the server that is used again later; a tab shown again; a page brought
  back from the cache of the browser.

Checks that were made once by hand and are not repeated by a test:

- `npm run api:lint` fails on a spec with an error in it, and
  `npm run api:check` fails after a change to the spec or to a generated
  file.
- Twenty-three defects were planted in the mock, in the storage and in
  the end of a session, one at a time, such as a problem sent as
  `application/json`, a reset that cancels nothing, a timer left after
  Stop and a write with no check of who holds the key. Each one failed a
  test.
- The defects of the next three entries were all planted again on
  2026-12-11, on the code of the case page as stage 1.7 leaves it. A later
  change to that code is not covered by them.
- No defect was planted in the code of the review points and of the demo
  controls: that round was left out of stage 2 on purpose.
- No round of planted defects was made for the chat either. Once, when the
  sending was built, eight places of that code were broken one at a time,
  and each break failed a test; the code has changed since.
- On 2026-12-12 a script looked at the chat in Chromium, on the production
  build, and its pictures were read: an answer streamed with slow
  requests, with the list kept at its end and left alone once it was
  scrolled up; an answer that was stopped and one that failed, in the
  column and in the panel; the panel of the demo controls with its four
  controls; a reset during an answer; the phrases of a demo answer as
  labels, one of them with the focus on it, and at 320 px with the text at
  twice its size a list that does not scroll sideways. The three browsers
  of the tests were asked whether they know `field-sizing: content`, and
  all three do.
- The same day a script looked at the jokes and at the copy button in
  Chromium, Firefox and WebKit, on the production build. The names of the
  speakers were bold and their words stood in one column, at 1440 px and
  at 320 px. The copy button never lay over the text of an answer, at
  1440 px, at 320 px and at 320 px with the text at twice its size, and
  nothing scrolled sideways. A press, with the mouse and with Enter,
  showed the tick and "Copied" in all three, and axe found nothing. In
  Chromium the clipboard was read back: it held the text of the answer
  with its line breaks and nothing else. No test of the repository reads
  a real clipboard, so step 13 of the check by hand stays. With a
  clipboard that the script made refuse, the message "Couldn't copy. Try
  again." stood between the line of the button and the answer in all
  three, the focus stayed on the button, nothing scrolled sideways at
  320 px, also with the text at twice its size, and axe found nothing.
- Twelve defects were planted in the provider of the mock, one at a time:
  no `mock.close` at the end of the session, no `sessionHasEnded`, a fixed
  text in place of the mark, a new client at every render, the session
  storage read on the server, the mock started while React renders, a
  request that does not start the mock, no check that the storage took the
  data, a refusal that is not shown, no way back after a refusal, no focus
  on the heading after a late start, and no notice of it. Each one failed
  a test.
- Twelve defects were planted in the header of the case, one at a time: no
  signal given to the client, the repeats of the query library switched
  back on, 404 taken as a failure, any other status taken as the case, a
  key without the id of the case, no focus on the heading, the focus
  taken from another control, the focus moved at every answer, the page
  scrolled to the heading, a button that leaves while the case is asked
  for again, a loading line over a case that is asked for again, and a
  request that waits for the network. Each one failed a test. So did a
  change that waits for the network, planted in the query client.
- Four defects were planted in the layout, one at a time: a panel that
  comes back when the screen is narrow again, the width asked for on the
  server, the chat in the page twice, and a button of the panel that is
  not the trigger of the library. Each one failed a test.
- On 2026-12-11, on the same code, with `API_BASE_URL` set to an address
  where nothing answers, a script opened the production build in Chromium
  as the demo user. The page asked
  that address for the case, with the slash at the end of the setting
  dropped. It showed "The case could not be loaded." with "Try again"; a
  press with the keyboard sent the request once more and left the focus on
  the button. Nothing was put into the session storage, also after a
  reload. This is the error state of the header in a browser, seen by a
  script and not by a person.
- A server given an address of an API that is not allowed did not start,
  and its message showed no part of the value. That was checked on
  2026-12-11 on an earlier build of this stage; the code that reads the
  setting has not changed since.

### End-to-end and accessibility tests

Playwright runs them in Chromium, Firefox and WebKit. Install the three
browsers once, and again after every Playwright update:

```bash
npx playwright install chromium firefox webkit
```

On Linux add `--with-deps`: it also installs the system libraries the
browsers need.

```bash
npm run e2e       # builds the app, serves it on port 3100 and tests it
npm run e2e:ui    # the same tests in the interactive mode of Playwright
```

- The tests are in `e2e/` and end in `.spec.ts`.
- One test signs in, as the demo user: a case page asked for with no
  session, the sign-in, the case page with the client and the financial
  year of the demo case in its header, with its accessibility check, with
  its layout and with
  the demo data opened in the session storage, a case id that does not
  exist answered with 404, the sign-out, which removes that data and the
  chat with it, and the case page refused again. It is the only one: the server lets three sign-ins through
  from one address in ten seconds, and three browsers run.
- The Review flow runs inside that test, in `e2e/case-review.ts`, with the
  keyboard: Accept, with the focus on the next open point; Reject with a
  note that is opened, closed with Escape and then written; the filter
  moved with the arrow keys; the demo controls opened with Enter and
  closed with Escape; a save that fails, is taken back and is saved by
  "Try again"; Undo; a reload, which keeps the decisions; "Reset demo"; a
  filter that shows nothing.
- In that flow the axe check runs on an open note, on the open panel of
  the demo controls, on a save that failed and on a filter that shows
  nothing; the list itself is checked before it. With a note open nothing
  scrolls sideways at 320 px and with the text at twice its size.
- `e2e/case-page.ts` holds what the flows of the case page share. A flow
  is a function that the signed-in test calls.
- The Chat flow runs inside that test as well, in `e2e/case-chat.ts`, as
  the last check before the sign-out, with the keyboard:
  - the first message of the demo with its three phrases; Tab from the
    list to the copy button and on to a phrase; Enter on the phrase, which
    puts it into the message field and sends nothing;
  - the question finished in the field and sent with Enter, and its
    answer;
  - "Slow requests" switched on in the demo controls, a question, the
    first words of its answer, and "Stop", which keeps them;
  - a new question after that, with "Try again" under no earlier one;
  - "Fail next answer": an answer that keeps its first words and says that
    it was not completed, and "Try again", which brings the whole answer
    and stores the question once;
  - a copy that the browser refuses;
  - a reload, which keeps the questions and the whole answers;
  - "Reset demo", which leaves the first message and an empty field;
  - at 390 px the chat panel closed while a joke comes; the joke is whole
    when the panel is opened again.
- The sign-out at the end of the test finds a chat with four messages in
  the demo data and removes it with the rest.
- The Chat flow follows the focus: in the message field after a phrase,
  after a message and after "Try again"; on the button after "Stop" and
  after a refused copy; back on its button when a panel closes. Where a
  key moved it, the test looks for the outline of the focus.
- The Chat flow reads what the chat says to assistive technology, which
  is the text of its status line and of its alerts: a whole answer once,
  "Answer stopped.", "The answer was not completed." and "Couldn't copy.
  Try again." each once, nothing for a history that was loaded or for an
  answer that ended behind a closed panel, and no live region beside
  these. No screen reader runs in a test.
- In the Chat flow the axe check runs on the chat with its first message
  only, with a history, with an answer that was stopped, with one that
  failed, with a copy that was refused, and in the chat panel at 320 px.
- The Chat flow ends with a look at the chat as it then is: the first
  message, a joke, a question with an address of more than 100 characters
  and no space, an answer with phrases, and the message of a refused
  copy. At 1440, 1280, 1024, 960, 768, 390 and 320 px nothing scrolls
  sideways, no part of a message sticks out of the list, no copy button
  lies over a text, every phrase stays inside its text, and the message
  field and its button are in view. The same holds at 1280 and at 320 px
  with the text at twice its size. In a window 400 px high, at 320 and at
  1280 px, the messages scroll and the field and its button can be
  reached.
- The clipboard of that flow is not a real one: a script of the test
  makes it refuse. That a browser takes the text of an answer is not
  tested there.
- The layout is checked inside that test, in `e2e/case-layout.ts`: at
  1440, 1280, 1024, 960, 768, 390 and 320 px the two columns or the one,
  and no sideways scrolling; at 1366 x 768 two columns that scroll each by
  itself under a header that stays; below 1024 px a page that scrolls as
  one; the chat panel opened and closed with the keyboard, with its button
  and with a press beside it, and the focus back on "Open chat"; a panel
  left open when the screen gets wide, which leaves no cover, no scroll
  lock and no hold on the focus, and stays closed when the screen is
  narrow again; the axe check with the panel open; the text at twice its
  size at 1280, 1024 and 320 px.
- The same check looks at the chat, under its first message of the demo,
  with a history of 24 messages that it
  writes into the session storage and removes at its end: sent one by one
  they would take a minute in every browser. The list of messages opens at
  its end and scrolls by itself, the message field stays in view, and a
  message keeps its line breaks. The field grows with its text to six
  lines, scrolls inside after that and gets lower again, in the column and
  in the panel, while the list stays at its end; it keeps the height of a
  text that is put back when the panel opens again, and is one line high
  after a message is sent, which the mock answers. With the text at twice
  its size the list and the field can both be reached.
- The demo data and the end of a session are checked inside that test too,
  in `e2e/case-session.ts`, in tabs and browser contexts that share its
  session:
  - a reload keeps the demo data: the test accepts a point with a press;
  - another tab and another browser context have data of their own;
  - a browser that refuses the session storage gets the message with "Try
    again" and "Sign out", passes the axe check, and the demo starts once
    the storage is allowed, with the focus on the heading of the case and
    the start said to assistive technology. The refusal is made by a
    script of the test, which a browser obeys at once: a permission
    changed in the settings of a real browser can need a reload;
  - the time of the session runs out in an open page: the page removes its
    data and leaves for the sign-in page;
  - the user comes back to a tab whose timers did not run: the same;
  - the time of the session runs out in a page that cannot start the demo:
    the page leaves for the sign-in page all the same;
  - a demo that starts 23 hours late, after "Try again", still ends its
    session at the 24 hours of the sign-in.
- The last four move the clock of the page only, with the clock of
  Playwright. The server still knows the session, so it sends the page from
  the sign-in page back to the case. They check what the page does at the
  end of a session. That the server refuses a session after its 24 hours is
  checked in `lib/auth/server.test.ts`, and the two were never checked
  together on a session that really ran out.
- Two events are made by the test, because Playwright cannot produce them:
  the page is told that it is shown again (`visibilitychange`), and that it
  came out of the back-forward cache (`pageshow`). Its browsers do not keep
  a page in that cache at all, so a real return from it is not checked.
- They test the production build. Playwright starts the server and stops
  it. Port 3100 must be free; a development server on port 3000 can keep
  running.
- After a failure `npx playwright show-report` opens the report, with a
  trace and a screenshot of the failed test.
- The WebKit build of Playwright is close to Safari but is not Safari.
- The accessibility check is axe with its rules for WCAG 2.2, levels A and
  AA. It finds only a part of the accessibility problems and does not
  replace the checks by hand.

### The full check

```bash
npm run check
```

It runs the spec lint, the check of the generated client, the type check,
the lint, the unit and component tests, the build and the end-to-end tests,
and stops at the first failure. CI runs the same
commands on every pull request and on every push to `main`, with `npm audit`
before them.

## Development process

A stage of the plan that has a number, such as 1.7, is built in a branch of
its own and goes into `main` through one pull request. A large stage is
split into small tasks, done one after another in that branch; the checks a
task touches run after it, and the full run and the review come when the
whole stage is finished. The merge waits for a green CI run and for the
owner of the project.
The AI coding assistant does not commit, push or merge on its own. The rules
are in [AGENTS.md](AGENTS.md), under "How the work goes".

## Current status

Done:

- the project scaffold
- strict TypeScript, Tailwind CSS, linting and formatting
- pinned dependencies with a committed lockfile
- the test tools
- the CI workflow for GitHub Actions: it runs on every pull request and on
  every push to `main`
- the server side of sign-in: checked settings, sessions in cookies, the
  demo session, the Microsoft sign-in with the check of its ID token, the
  limit on sign-in requests
- the sign-in page with both entries, the check of the session on the case
  page, the name of the user and the sign-out
- the API contract: the OpenAPI spec with its lint, the generated client
  behind `lib/api/client.ts` with the check that it is current, and the
  TanStack Query provider around the case pages
- the mock of the API: the starting set, the demo data in the session
  storage, all eight requests with the answer stream, reset, slow requests
  and a save that fails, and the contract test that checks every answer
  against the spec
- the end of a session in the page: after a sign-out and when the time of
  the session is up
- the API client of the case page: the mock answers it by default, and one
  setting of the server points it at a real API instead
- the header of the case page: the client and the financial year from the
  API, with its loading, error and not-found states
- the layout of the case page: two columns that scroll by themselves from
  1024 px, one column with the chat as a panel below that
- a message with "Try again" and "Sign out" when the browser refuses the
  session storage
- the review points of the case page: the list with its loading, empty,
  error and not-found states; Accept, Reject with a note and Undo, shown
  at once and taken back on a failure, with "Try again" and "Dismiss"; the
  filter with its counts; the progress count in the header
- the chat of the case page: the history with its loading, empty, error
  and not-found states; a message sent with Enter or "Send" and its answer
  streamed; Stop; a failure with "Try again"; a message field that grows
  with its text; a button that copies an answer; all of it kept when the
  chat panel is closed and when the width crosses 1024 px; in the demo, a
  first message that the chat opens
  with, phrases of an answer that are picked as the next message, and
  three jokes
- the demo controls: a reset, slow requests, one failed save and one
  failed answer, in a panel that is there only when the mock answers
- two commands for the AI coding assistant in `.claude/skills/`:
  `/project-verify` runs the checks, `/project-review` reviews a change
  before it is committed

Checked by hand on a local run:

- a sign-in with a personal Microsoft account, with a work account and with
  an account that has no email address
- the demo user, switched on and switched off
- sign-out, and the case page refused with no session
- a sign-in cancelled at Microsoft, and a return with the Back button of
  the browser
- no email address and no id on the case page
- the header and the layout of the case page, on 2026-12-11 in Chrome,
  before the review points were built, by the steps under
  [Checking the case page by hand](#checking-the-case-page-by-hand), but
  for the two things named there
- the review points and the demo controls, by the owner on 2026-12-11 and
  2026-12-12: what was checked is under
  [Checking the review points by hand](#checking-the-review-points-by-hand)
- the chat, by the owner on 2026-12-12: first its look and its layout,
  then the chat as it was built after that, the copy of an answer among
  it. What was reported is under
  [Checking the chat by hand](#checking-the-chat-by-hand)

Both pages were also checked at a width of 320 px and with the keyboard
alone when the sign-in was built. They look different now: for the case
page the steps above take the place of that check, and for the sign-in
page it was not repeated.

The steps for Microsoft are under
[Checking the Microsoft sign-in by hand](#checking-the-microsoft-sign-in-by-hand).

Not checked yet:

- sign-in on a deployed app
- the sign-in page in its present look at a width of 320 px and with the
  keyboard alone, by hand
- a session that really ran out after its 24 hours, on the server and in
  an open page at once: the tests move the clock of the page only
- a real return of the case page from the back-forward cache of a browser
- the message "The demo cannot start" by hand: the tests make the refusal
  with a script
- a real API: none was ever connected, and with `API_BASE_URL` set a
  request is checked by a test with `fetch` replaced
- the error state of the case header by a person, and its not-found state
  in a browser at all: in the demo the mock does not fail this request, so
  the component tests show them, and a script saw the error state once
- a touch screen and iOS Safari
- the review points and the demo controls with a screen reader
- the review points with the keyboard alone by a person: the end-to-end
  test presses the keys and follows the focus
- the error state of the list of review points by a person: the mock never
  fails that request, so the component tests show it
- the steps under
  [Checking the chat by hand](#checking-the-chat-by-hand) one by one, at
  each width and in each browser: the owner reported that the check of
  the chat had passed, not what it took in
- the chat with a screen reader, and a real input method in the message
  field: the tests read what the page would say and make the events of an
  input method
- the error state of the chat history by a person: the mock never fails
  that request
- a copy that the browser refuses, by a person, and a real clipboard in
  an automated test: the tests give the page a clipboard of their own
- an audit of the pages against WCAG by a person: axe finds a part of the
  problems only

Not built yet, planned in [PLAN.md](PLAN.md):

- an error page and a not-found page of our own: for now Next.js shows its
  own. They come with the final pass
- a deployed version

## License

MIT - see [LICENSE](LICENSE).
