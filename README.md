# Case Review Demo

## Overview

A small demo of one screen from an accounting workflow: an accountant opens
a case, goes through the review points the system raised, accepts or rejects
each suggested next step, and asks questions in a chat beside the list.

The screen itself is not built yet. The repository holds the project
scaffold; see [Current status](#current-status).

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

Open <http://localhost:3000>. The page shows the project name.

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

Built so far is the server side, with no page:

- Microsoft: `POST /api/auth/sign-in/social` gives the address at Microsoft
  where a work, school or personal account signs in, and Microsoft sends the
  visitor back to `/api/auth/callback/microsoft`. Only the name and the
  email are asked for.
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
- The sign-in endpoints of the library answer under `/api/auth`.
- When `DEMO_USER_ENABLED` is `true`, `POST /api/auth/sign-in/anonymous`
  makes a session for a demo user, with no name and no password. When it
  is `false`, that address does not exist.
- Sign-in requests are limited: three from one address in ten seconds.

Not built yet: the sign-in page and the pages that need a session.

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

## Available commands

| Command | What it does |
|---|---|
| `npm run dev` | starts the development server |
| `npm run build` | builds the app for production |
| `npm run start` | serves the production build; run `npm run build` first |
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
| `npm run check` | runs every check: the types, the lint, the unit and component tests, the build, the end-to-end tests |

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

So far the tests cover the start page, the settings and the server side of
sign-in. The tests of each screen come with that screen.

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
  handed in by a client; the tokens of Microsoft not kept; two accounts
  that share an email.
- `instrumentation.test.ts` - a server that stops when a setting is wrong.

No automated test calls Microsoft. A sign-in with real accounts, a personal
one and a work one, is checked by hand when the sign-in page is built.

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

It runs the type check, the lint, the unit and component tests, the build
and the end-to-end tests, and stops at the first failure. CI runs the same
commands on every pull request and on every push to `main`, with `npm audit`
before them.

## Development process

A task is built in a branch of its own and goes into `main` through a pull
request. The merge waits for a green CI run and for the owner of the project.
The AI coding assistant does not commit, push or merge on its own. The rules
are in [AGENTS.md](AGENTS.md), under "How the work goes".

## Current status

Done:

- the project scaffold with one start page
- strict TypeScript, Tailwind CSS, linting and formatting
- pinned dependencies with a committed lockfile
- the test tools, with smoke tests of the start page
- the CI workflow for GitHub Actions: it runs on every pull request and on
  every push to `main`
- the server side of sign-in: checked settings, sessions in cookies, the
  demo session, the Microsoft sign-in with the check of its ID token, the
  limit on sign-in requests
- two commands for the AI coding assistant in `.claude/skills/`:
  `/project-verify` runs the checks, `/project-review` reviews a change
  before it is committed

Not built yet, planned in [PLAN.md](PLAN.md):

- the sign-in page
- the case page with the review points and the chat
- the typed API client and its mock
- a deployed version

## License

MIT - see [LICENSE](LICENSE).
