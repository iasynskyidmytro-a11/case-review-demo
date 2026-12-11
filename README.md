# Case Review Demo

## Overview

A small demo of one screen from an accounting workflow: an accountant opens
a case, goes through the review points the system raised, accepts or rejects
each suggested next step, and asks questions in a chat beside the list.

The screen itself is not built yet. So far the repository holds the project
scaffold, the sign-in, the API contract with its generated client and the
mock of the API; see [Current status](#current-status).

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
- TanStack Query for the answers of the API in the browser; so far only its
  provider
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

To make a secret:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

- The settings are checked when a server starts: `npm run dev` and
  `npm run start` stop at once and list every setting that is missing or
  not valid. The list names the settings and never shows a value.
- `npm run build` needs no setting.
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

Not built yet: the case page itself. For now it shows only that the visitor
is signed in.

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

No page calls the API yet: the first requests come with the next step. The
Next.js server has no routes for these requests.

The answers of the API will be kept by TanStack Query. Its provider is in
`app/cases/layout.tsx`, so only the pages behind the sign-in have it. On the
server every request gets a query client of its own; in the browser one
client lives as long as the page. When the session ends the client is
emptied, and what it was fetching is cancelled.

## Mock API

In the demo no server answers the requests of the API: a mock in the browser
does. It is written from the spec and lives in `lib/mock-api`; its data
lives in `lib/demo-data`. No page uses the mock yet, so today only the
tests run it.

```ts
const storage = openDemoStorage(window.sessionStorage, session.mark);
const mock = createMockApi({ storage, sessionHasEnded });
const api = createApiClient({
  baseUrl: MOCK_BASE_PATH,
  transport: mock.transport,
});
```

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
- A chat answer is sent as events, a piece every 60 ms. The message of the
  user is stored when the request is accepted, the answer when `done` is
  sent. One answer runs at a time. An answer that is stopped - the request
  is cancelled, or the reader lets go of the stream - is not stored, and it
  can be asked for again by the id of the message.
- `mock.failNextSave()` makes the next save or undo of a decision answer
  500 and store nothing. `mock.failNextAnswer()` ends the next chat answer
  with an `error` event after its first piece. The demo has no control for
  the second one; the tests use it.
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

So far the tests cover the settings, sign-in, the pages behind it, the API
client and the mock of the API. The tests of each screen come with that
screen.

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
  wrong address, a short secret, a wrong `true` or `false`, and an error
  message that never repeats a value.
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
  across renders in the browser, and a client that is emptied, with its
  requests cancelled, when the session ends.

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
  and undone; a save that fails once; slow requests; the chat with its
  answer stream, a message sent twice, one id in capital and in small
  letters, an answer asked for again, an answer that fails; reset; a
  reload, also in the middle of an answer.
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
  session, the sign-in, the case page with its accessibility check, a case
  id that does not exist answered with 404, the sign-out, and the case page
  refused again. It is the only one: the server lets three sign-ins through
  from one address in ten seconds, and three browsers run.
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
- both pages at a width of 320 px and with the keyboard alone
- no email address and no id on the case page

The steps for Microsoft are under
[Checking the Microsoft sign-in by hand](#checking-the-microsoft-sign-in-by-hand).

Not checked yet: sign-in on a deployed app. The end of a session in the
page was checked by tests only, not by hand in a browser: its timer, a tab
that comes back and a page from the cache of the browser.

Not built yet, planned in [PLAN.md](PLAN.md):

- the case page with the review points and the chat; until it exists no
  page uses the mock
- a deployed version

## License

MIT - see [LICENSE](LICENSE).
