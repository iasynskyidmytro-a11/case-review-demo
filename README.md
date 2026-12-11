# Case Review Demo

## Overview

A small demo of one screen from an accounting workflow: an accountant opens
a case, goes through the review points the system raised, accepts or rejects
each suggested next step, and asks questions in a chat beside the list.

The screen itself is not built yet. So far the repository holds the project
scaffold, the sign-in and the API contract with its generated client; see
[Current status](#current-status).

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
  demo will be one, a test gives its own, and with none the requests go to
  the network. The generated code does not know which of them answers.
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

Nothing calls the API yet: the mock and the first requests come with the
next steps. The Next.js server has no routes for these requests.

The answers of the API will be kept by TanStack Query. Its provider is in
`app/cases/layout.tsx`, so only the pages behind the sign-in have it. On the
server every request gets a query client of its own; in the browser one
client lives as long as the page. Signing out loads a new page, which
empties it.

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

So far the tests cover the settings, sign-in, the pages behind it and the
API client. The tests of each screen come with that screen.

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
  sign-out; the demo user switched off; the limit on requests; a request
  from another site.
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
  a query client of its own for every call on the server, and one client
  kept across renders in the browser.

Two checks of the tools were made once by hand and are not repeated by a
test: `npm run api:lint` fails on a spec with an error in it, and
`npm run api:check` fails after a change to the spec or to a generated
file.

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

A task is built in a branch of its own and goes into `main` through a pull
request. The merge waits for a green CI run and for the owner of the project.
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

Not checked yet: sign-in on a deployed app.

Not built yet, planned in [PLAN.md](PLAN.md):

- the case page with the review points and the chat
- the mock of the API
- a deployed version

## License

MIT - see [LICENSE](LICENSE).
