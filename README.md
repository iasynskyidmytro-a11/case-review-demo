# Case Review Demo

**Live demo: <https://case-review-demo.vercel.app>** - "Continue as demo
user" opens it with no account.

Case Review Demo is an independent portfolio project. It demonstrates a
modern approach to software development - architecture, engineering
practices, automation and the use of AI tools - on one screen from an
accounting workflow: an accountant opens a case, goes through the review
points the system raised, accepts or rejects each suggested next step, and
asks questions in a chat beside the list.

It is not a client project and not a product. The firm, the client and the
figures are invented, and the wording of the review points is illustrative,
not tax advice. No server holds its data: a mock of the API runs in the
browser, so every visitor works on a copy of their own.

The scope, the requirements and the reason behind each decision are in
[PLAN.md](PLAN.md). How the work is organised, and how AI tools take part
in it, is under [Development process](#development-process).

## What it does

- **Sign-in** - with a Microsoft account, of work, of school or a personal
  one, or as a demo user with no account. A session lives in encrypted
  cookies for 24 hours; there is no database.
- **Review points** - six points of one invented case, each with what was
  found, the figure and the document it comes from, and the suggested next
  step. Accept, Reject with an optional note, and Undo. A decision is shown
  at once and taken back when the save fails, with "Try again".
- **Filter and progress** - all, open or decided points, each with its
  count, and "2 of 6 decided" in the header of the case.
- **Chat** - the history, an answer that is streamed, Stop, "Try again"
  after a failure, after Stop and after a reload, and a button that copies
  an answer. The answers are prepared: ask about a review point, or for a
  joke.
- **Every state of a request** - loading, empty, not found and error, each
  said in words and each with a way out.
- **Not-found and error pages** - of the app's own: an address that leads
  nowhere and a page that fails each say so in plain words and offer a way
  out.
- **Demo controls** - put the data back, make the requests slow, make the
  next save or the next chat answer fail, so that those states can be seen.
- **Keyboard and assistive technology** - everything works with the
  keyboard alone, the focus lands where the user expects, and a change that
  happens without a page load is announced. The controls keep their shape
  in a contrast theme of Windows. WCAG 2.2 AA is the target.
- **Screen sizes** - two columns from 1024 px; below that one column with
  the chat as a panel, down to 320 px and with the text at twice its size.

## Screenshots

The sign-in page, with the Microsoft entry and the demo-user entry:

![The sign-in page: the name of the app, the buttons "Sign in with Microsoft" and "Continue as demo user", and a note on what is kept about a visitor](docs/screenshots/sign-in.png)

The case page on a wide screen, with the review points on the left and the
chat on the right:

![The case page at 1440 px: the header of the case with "2 of 6 decided"; review points that are accepted, rejected with a note and still open; the chat with its first message, a question and a streamed answer](docs/screenshots/case-workspace.png)

On a phone the chat opens as a panel over the review points:

<img src="docs/screenshots/responsive-chat.png" width="375" alt="The chat panel at 375 px: the first message with phrases that can be picked, a question about motor vehicle expenses, its answer, and the message field">

## How it is built

- **The contract comes first.** `openapi/case-review.yaml` is the single
  source for the API. The typed client is generated from it, and CI fails
  when the committed client is out of date.
- **The mock is the transport of that client**: a function from `Request`
  to `Response`, written from the same spec. A contract test checks every
  answer of it against the spec. One setting, `API_BASE_URL`, points the
  client at a real server instead, and no screen changes.
- **A library that shapes the architecture sits behind one module of
  ours**: sign-in in `lib/auth`, the API client in `lib/api`. A screen
  imports our modules, never these libraries and never the generated code.
- **The code is grouped by feature**, and a feature does not import another
  feature. The demo-only parts - the mock, the demo controls, the demo-user
  entry - live in folders of their own and are switched by configuration.
- **The tests go through the real API client and the real mock**, so the
  demo and the tests cannot drift apart.

The modules, the way a request takes and what must stay true in the code
are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). The decisions and
their reasons are in [PLAN.md](PLAN.md), "Decisions".

## Technology stack

- Next.js 16 with the App Router, React 19, TypeScript 6 in strict mode
- Tailwind CSS 4, and Radix Dialog behind a component of our own
- TanStack Query for the answers of the API in the browser
- Better Auth for sessions in cookies with no database, and Microsoft Entra
  ID for the Microsoft sign-in
- An OpenAPI 3.1 spec, linted with Redocly CLI, and a typed `fetch` client
  that Orval generates from it
- Vitest and Testing Library; Playwright in Chromium, Firefox and WebKit,
  with axe for the accessibility check; Ajv for the contract test
- ESLint 10 and Biome for linting and formatting; GitHub Actions for CI
- Vercel for hosting: it builds and publishes `main`

The exact versions, the licences and the reason for each choice are in
[docs/DEPENDENCIES.md](docs/DEPENDENCIES.md).

## Getting started

You need Node.js 24, version 24.24.0 or a later 24.x release, with the npm
11 that comes with it. `.nvmrc` holds the exact version the project is
developed on, and the install stops with an error on another major line.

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

Before the first commit, turn on the Git hooks:

```bash
git config core.hooksPath .githooks
```

They need [gitleaks](https://github.com/gitleaks/gitleaks/releases/tag/v8.30.1)
8.30.1, the version CI uses, on `PATH`, or named with
`git config guard.gitleaks <program>`. Before a commit, and before a push
for every commit the remote does not have yet, they refuse a secret, an
author address that is not a GitHub noreply one, and a file under
`internal/`. A check that cannot run refuses too: without gitleaks or
`.gitleaks.toml` no commit goes through. `git config guard.private <folder>`
adds rules kept outside the repository: the `gitleaks.toml` of that folder,
and an optional `private-strings.txt` with one forbidden string per line.
Once it is set, a missing folder refuses every commit; without it the hooks
say that only the public rules run.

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

To try the demo with no app registration in Microsoft Entra, this
`.env.local` is enough:

```dotenv
BETTER_AUTH_SECRET=<the secret made by the command above>
BETTER_AUTH_URL=http://localhost:3000
MICROSOFT_CLIENT_ID=placeholder
MICROSOFT_CLIENT_SECRET=placeholder
DEMO_USER_ENABLED=true
```

`API_BASE_URL` is left out, so the mock in the browser answers. The server
only checks that the two Microsoft settings are set: "Continue as demo
user" works, and "Sign in with Microsoft" cannot work with made-up values.

- The settings are checked when a server starts: `npm run dev` and
  `npm run start` stop at once and list every setting that is missing or
  not valid. The list names the settings and never shows a value.
  `npm run build` and the tests need no setting.
- The app registration in Microsoft Entra accepts accounts of any
  organisation and personal Microsoft accounts. Its redirect address, of
  the "Web" kind, is the address of the app followed by
  `/api/auth/callback/microsoft`.
- The limit on sign-in requests counts by the address of the visitor. On a
  host it works as meant only when `TRUSTED_IP_HEADER` names the header
  that the host really sets.
- `API_BASE_URL` is not a secret: the server gives it to the page. It
  starts with `https://` or `http://` and has no user name, password,
  query or fragment. No real server was ever connected.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | starts the development server |
| `npm run build` | builds the app for production |
| `npm run start` | serves the production build; run `npm run build` first |
| `npm run check` | runs the checks in one go: the spec lint, the generated client, the types, the lint, the unit and component tests, and the end-to-end tests, which build the app first. It runs no `npm audit` and no build with no settings: CI adds those |
| `npm run api:lint` | lints the OpenAPI spec |
| `npm run api:generate` | writes the API client in `lib/api/generated` from the spec |
| `npm run api:check` | checks that the generated client is current; writes nothing |
| `npm run typecheck` | generates the route types, then runs the TypeScript check |
| `npm run lint` | runs ESLint, then Biome with the format check |
| `npm run lint:eslint` | runs ESLint alone |
| `npm run lint:biome` | runs Biome alone |
| `npm run format` | fixes the formatting and the order of imports |
| `npm run test` | runs the unit and component tests once |
| `npm run test:watch` | runs them again on every change |
| `npm run test:coverage` | runs them once and writes a coverage report |
| `npm run e2e` | builds the app, then runs the end-to-end and accessibility tests in three browsers |
| `npm run e2e:ui` | opens the same tests in the interactive mode of Playwright |

## Testing and quality

- Unit and component tests run in Vitest, with the real API client, the
  real query client and the real mock behind a component.
- A contract test checks every answer of the mock against the spec.
- End-to-end tests run the production build in Chromium, Firefox and
  WebKit, with the keyboard, and with the axe check on the pages and on
  their states.
- Static checks cover what the tests do not: the lint of the spec, the
  check that the generated client is current, the type check in strict
  mode, and ESLint with Biome, where a warning fails the check.
- CI runs all of them on every pull request and on every push to `main`,
  and three steps that `npm run check` does not have: a scan of every
  commit for secrets, `npm audit`, and a production build with none of the
  settings. [AGENTS.md](AGENTS.md), "Done means", describes the difference.

Before the first end-to-end run install the three browsers:

```bash
npx playwright install chromium firefox webkit
```

On Linux add `--with-deps`. The testing strategy, the checks a person makes
by hand and the limits of the coverage are in
[docs/TESTING.md](docs/TESTING.md).

## Performance

Lighthouse on the production build, with its desktop and its mobile
profile:

| Page | Profile | Performance | FCP | LCP | CLS | TBT |
|---|---|---|---|---|---|---|
| Sign-in | Desktop | 100 | 0.2 s | 0.2 s | 0 | 0 ms |
| Sign-in | Mobile | 99 | 0.8 s | 0.8 s | 0 | 100 ms |
| Case | Desktop | 100 | 0.2 s | 0.6 s | 0.003 | 0 ms |
| Case | Mobile | 94 | 0.6 s | 2.7 s | 0.08 | 90 ms |

FCP is First Contentful Paint, LCP Largest Contentful Paint, CLS Cumulative
Layout Shift and TBT Total Blocking Time. Each number is the median of five
runs of Lighthouse 13.6.0 in Chromium 159, on `localhost`, with the
throttling that Lighthouse simulates for its profiles: a 10 Mbit/s
connection and no slowdown of the processor for the desktop, a slow 4G
connection and a processor slowed four times for the mobile. The case page
was measured after a sign-in as the demo user.

These are laboratory numbers of a local production build, with the mock of
the API answering in the browser. They are no measurements of real users,
and say nothing about a real server or a host.

## Status and limits

Development is complete: every stage of [PLAN.md](PLAN.md) has passed.
Built: sign-in, the case page with its review points and its chat, the demo
controls, a not-found page and an error page of our own, the mock of the API
with its contract test, and CI.

The app is public at <https://case-review-demo.vercel.app>. Vercel builds
and publishes it from `main`; how it is hosted is in
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#deployment).

What a visitor should know:

- No real API was ever connected, and no real AI is behind the chat: the
  mock answers. The demo data lives in the session storage of one tab, so
  another tab has data of its own.
- The sign-in library keeps its records in the memory of the server
  process. The limit on sign-in requests counts on each copy of the app
  apart, a copy of the session cookies stays valid until its 24 hours are
  over, and a sign-out in one tab is not told to the other tabs.
- Accessibility is tested with axe and with the keyboard. No audit with a
  screen reader or against WCAG by a person has been made, and real mobile
  devices and Safari are not covered.

The accepted limits are in [PLAN.md](PLAN.md), "Left out on purpose" and
"Sign-in". Where the coverage of the tests ends is in
[docs/TESTING.md](docs/TESTING.md#testing-scope-and-limitations).

## Development process

The project is developed in small, planned steps, and every change passes
the same checks before it reaches `main`.

- **Planning and decomposition.** The plan comes first. [PLAN.md](PLAN.md)
  holds the scope, the requirements, each decision with its reason, and
  the stages. A stage is split into small tasks, each with the criteria
  that say when it is done; they are kept in
  [docs/DEVELOPMENT-ARCHIVE.md](docs/DEVELOPMENT-ARCHIVE.md).
- **Iterative development.** A task is built, checked and corrected before
  the next one starts. A change that is not in the plan is discussed
  first, and the plan is updated with it.
- **Quality control.** Every change is reviewed against the plan and the
  rules, and passes the automated checks listed under
  [Testing and quality](#testing-and-quality).
- **Branches, commits and CI.** A stage is built in a feature branch, in
  small commits, and goes into `main` through a pull request that is
  merged only when CI is green.
- **Documentation.** The documents are brought up to date in the task that
  changes the facts they describe.
- **AI-assisted development.** AI coding assistants take part in the work
  under the control of the developer. Their use is governed by the project
  rules in [AGENTS.md](AGENTS.md), by the architectural constraints, by
  the acceptance criteria of each task and by the mandatory checks. Two
  repeatable commands in [.claude/skills/](.claude/skills/) run those
  checks and review a change before it is committed.

## Documentation

| Document | What it holds |
|---|---|
| [PLAN.md](PLAN.md) | the scope, the requirements, the decisions with their reasons, and the stages with their status |
| [docs/DEVELOPMENT-ARCHIVE.md](docs/DEVELOPMENT-ARCHIVE.md) | how each stage is split into tasks, and the criteria that say when a task is done; a later change is checked against them |
| [AGENTS.md](AGENTS.md) | the rules the AI coding assistant works by |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | how the app is put together: the modules, the way of a request, what must stay true in the code, and how the app is deployed |
| [docs/TESTING.md](docs/TESTING.md) | the testing strategy: the kinds of tests, how to run them, the checks by hand, and the limits of the coverage |
| [docs/DEPENDENCIES.md](docs/DEPENDENCIES.md) | every direct dependency, why it was chosen, and the limits of the libraries |

## License

MIT - see [LICENSE](LICENSE).
