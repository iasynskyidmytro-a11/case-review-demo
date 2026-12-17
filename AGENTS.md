# Rules for AI coding agents

The AI coding agent reads this file before it changes anything here. It is
also the short version of how this project is built. The plan is in `PLAN.md`.

This is a portfolio demo: it shows how one screen is built, it is not a
product. Keep the scope of `PLAN.md`; do not add infrastructure a demo does
not need.

## How the work goes

1. The plan comes first. A change that is not in `PLAN.md` is discussed
   before it is written, and the plan is updated with it.
2. The agent says what it doubts, or would do differently, before it starts
   and not after.
3. One stage is one branch and one pull request. A stage is a part of the
   plan that has a number, such as 1.7. The branch is made from the current
   `main` and named after the stage, for example
   `feature/1.7-case-page-skeleton`. A small correction to the stage goes
   into the same branch, not into a pull request of its own.
4. A large stage is split into small tasks, such as 1.7.1 and 1.7.2, which
   are done one after another. `docs/DEVELOPMENT-ARCHIVE.md` lists the
   tasks of every stage with their criteria, those of a stage that is in
   work as well. A task is marked there as done when the checks it touches
   have passed. The tasks of a finished stage stay there as the criteria a
   later change is checked against.
5. A branch can hold several commits. Each commit is one small change with a
   meaning of its own, which can be reviewed in a few minutes.
6. The agent never commits, pushes or merges on its own. The owner reads the
   change and asks for each of these.
7. What was not checked is said plainly. "Done" means the checks below
   passed, not that the code was written.

From a stage to `main`:

1. The agent builds the stage in its branch, task by task. After each task
   it runs the checks that the task touches. Nothing is committed between
   the tasks, so the whole change of the stage is there for the review at
   its end.
2. When the last task is done, the owner runs the two commands described
   below: `/project-verify` for the full run of the checks listed under
   "Done means", then `/project-review` for the review of the whole change.
   The agent makes no full run of its own beside them. What is found is
   discussed and fixed. After a small fix only the checks that the fix
   touches are run again. A full run and a full review are not repeated
   without need: they are made again only after a substantial change.
3. When the owner agrees, the change is committed and pushed, and a pull
   request into `main` is opened. Its title has the form
   `feat: <stage number> <action description>`, for example
   `feat: 1.6 add the mock API`. This form is for a stage of the plan. A
   change to the documents alone, which belongs to no stage, has the prefix
   `docs:` and no stage number, for example
   `docs: restructure the documentation`. The description of a pull request
   says what changed, how it was tested and what was not checked. The agent
   prepares the pull request description. The owner opens and merges the
   pull request through GitHub.
4. CI runs the checks on the pull request.
5. The pull request is merged only when CI is green and the owner approves.
   Pull requests are merged using a merge commit, preserving the individual
   commits. Squash and rebase merges are not used. Every update of `main`
   starts a production deployment on Vercel by itself, as
   `docs/ARCHITECTURE.md`, "Deployment", describes.
6. After the merge the branch is deleted and the local `main` is brought up
   to date.

Two commands in `.claude/skills/` help the owner at step 2. Only the owner
starts them; the agent does not start them by itself. They are run when the
whole stage is finished, not after each task. The usual order is
`/project-verify`, then `/project-review`, and both again after a
substantial change.

- `/project-verify` runs the checks of the project one by one and reports the
  result of each. It changes nothing.
- `/project-review` reads the change that is not committed yet against
  `PLAN.md`, the criteria in `docs/DEVELOPMENT-ARCHIVE.md` and this file,
  and says whether it is ready to commit. It changes nothing.

## Architecture

1. A library before our own code. Before writing infrastructure of our own,
   name the maintained library that does the job and say why it does not fit.
2. Libraries that shape the architecture sit behind one module of ours:
   sign-in in `lib/auth`, the API client in `lib/api`, the demo data storage
   in a module of its own. The reader of the answer stream is part of the
   generated API client, so it sits in `lib/api` as well. Screens import our
   modules, never these libraries and never the generated files. Replacing
   one of them changes that module and its settings, not the screens.
3. Other libraries are not wrapped for the sake of wrapping. Radix is used
   through our own components in `components/ui`. The queries and the
   mutations of TanStack Query are in the hooks of a feature; a component
   may call `useQueryClient` itself to manage the cache, and no hook is
   written only to wrap that call. React and Tailwind are used directly.
4. The OpenAPI spec is the single source for the API. Generated code, all of
   it - the types, the client and its stream reader - is never edited by
   hand; a change to the API starts in the spec, and the code is generated
   again from it.
5. The mock is a function from `Request` to `Response`, written from the
   spec. It is the transport of the typed client in the demo and in the
   tests; the app does not know whether it talks to the mock or to a server.
   The mock applies a change to the newest data in one step and never keeps
   a copy of the data across a wait. Reset cancels what is still running,
   and an answer that comes late does not bring old data back.
6. Code is grouped by feature (`features/review-points`, `features/chat`).
   A feature does not import from another feature; what two features share
   moves to `lib` or `components/ui`.
7. Demo-only parts - the mock, the demo controls, the demo-user entry - live
   in their own folders and are switched by configuration. Removing one
   changes only the places in `app/` that put a page together, the sign-in
   screen among them. No independent feature has to change.
8. Versions are pinned to supported releases that have been out for a while;
   a security fix is taken at once, whatever its age. The lockfile is
   committed and the Node version is fixed. Every direct dependency has one
   line in `docs/DEPENDENCIES.md`: what it is for, its licence, how to update
   it and what could replace it. No dependency is added without that line.
9. Environment settings are read and checked in one place. No secret is in
   the code or in the repository.
10. Files stay small. A component that grows past about 200 lines is a reason
    to look at splitting it, not an order to split.
11. No abstraction for a requirement that does not exist yet.
12. Mock data in the browser is not a security boundary. Who may see a page
    is checked on the server, and so is every protected resource the server
    may get later.

## Comments

- The default is no comment. A comment is written when the reason cannot be
  read from the code: why it is done this way, what breaks without it, a
  limit of a library or of a tool.
- A comment does not repeat the code beside it.
- A comment says what is true now. It does not tell how the code got here:
  no dates, no commit ids, no stage or task numbers, no "was" and no "used
  to". When the history holds the reason for the present design, the reason
  stays, in the present tense.
- No code that is commented out, no TODO or FIXME, no temporary notes. Work
  that is still to be done goes into `PLAN.md`.
- A comment that no longer fits the code is a defect. It is corrected or
  removed in the same change.
- A directive that suppresses a lint or type-check rule must state the
  specific reason beside it. Suppression is allowed only when justified.
- This holds for every file that has comments: code, tests, configuration
  and the CI workflow.

### Code comments

- Comments are exceptional, not a default part of implementation.
- Prefer clear naming, expressive code, and straightforward structure over
  explanatory comments.
- Do not comment on routine implementation decisions, including layout,
  spacing, padding, margins, widths, breakpoints, alignment, styling, JSX
  structure, and ordinary component behaviour.
- Do not explain what can be understood by reading the surrounding code,
  even if the comment describes why a particular implementation was chosen.
- Add comments only when they explain significant, non-obvious constraints,
  such as architectural decisions, security requirements, concurrency, race
  conditions, data consistency, external API limitations, or necessary
  workarounds.
- Keep necessary comments concise and specific.
- Do not add comments merely to document implementation choices or
  demonstrate reasoning.
- When modifying code, remove redundant or outdated comments in the affected
  area.
- Preserve required legal notices, tooling directives, and meaningful public
  API documentation.
- Before completing a task, review newly added comments. If removing a
  comment would not make the code materially harder to understand or safely
  maintain, remove it.

## Documentation

A detailed description has one home. Another document may give a short
overview of it with a link, and does not repeat it.

| Document | What it holds |
|---|---|
| `README.md` | what the project is and how to run it, for a visitor of the repository: the features, the stack, the settings, the commands, the load numbers, the status, and where to read more |
| `PLAN.md` | the scope, the requirements, the decisions with their reasons, and the stages with their status |
| `docs/DEVELOPMENT-ARCHIVE.md` | how each stage is split into tasks, the criteria that say when a task is done, and the state of each task; a later change is checked against these criteria |
| `AGENTS.md` | the rules of the work |
| `docs/ARCHITECTURE.md` | how the app is put together now: the modules and their borders, the way of the data, what must stay true in the code, and how the app is deployed |
| `docs/TESTING.md` | the testing strategy: the kinds of tests and their coverage, how to run them, the checks by hand, and the limits that matter |
| `docs/DEPENDENCIES.md` | every direct dependency, why it was chosen, and the limits of the libraries |

- A document says what cannot be read from the code, the tests or the Git
  history: a requirement, a reason, a constraint, a limit, a step for a
  person. It does not retell the code.
- There is no detailed catalogue of the automated tests: no list of the
  test files and no list of their scenarios. A short overview of the main
  test flows is fine, such as the table of the end-to-end files in
  `docs/TESTING.md`. A check by hand is no such catalogue: its steps are
  written out, because a person has to follow them.
- A document says what is true now. It keeps no record of when something
  was built or checked, and tells no story of a stage.
- `docs/TESTING.md` describes the strategy, the coverage, the steps of a
  check and the limits that matter, not the history of single runs. How a
  change was tested and what was not checked goes into the description of
  its pull request.
- When a fact changes, its description is brought up to date where it
  stands. A second description is not added beside it.
- A new requirement, decision or limit that matters is written down, in the
  document that holds its kind.
- The documents are brought up to date in the task that changes the facts.
  A mismatch that is known is corrected then, not put off.
- `README.md` is for a visitor. A new feature is a line in its list, not a
  section. About 300 lines is what to aim at, not a limit.
- A new document needs the agreement of the owner.

## Failure paths

Every request has its loading, empty and error state designed, not assumed.
A flag is not set when the operation failed. After a failure the user can
always try again or go back: no state is left without a way out. Stored data
that cannot be read, or that comes from an older version, is replaced by the
starting set instead of breaking the page.

## Interface

- Everything works with the keyboard alone. Focus is visible, is never hidden
  under the fixed header, and lands where the user expects after an action;
  closing a panel returns it to the control that opened the panel.
- A state is never shown by colour alone. A change that happens without a
  page load is announced to assistive technology; streamed text is announced
  once, when it is complete.
- Nothing scrolls by force while the user is reading.
- The layout rules are in `PLAN.md`, "Screen sizes".
- Interface text is plain: short sentences, no jargon, a plain hyphen.

## Tests

- Each behaviour in the plan has an automated test, or a manual check that
  `docs/TESTING.md` names.
- Tests go through the real API client and the real mock logic. Our own
  modules are not replaced by hand-made stubs.
- A contract test checks every answer of the mock against the spec: status,
  content type, body and the format of errors; for the chat stream also the
  order and the content of the events.
- Microsoft sign-in cannot be tested automatically; it is checked by hand,
  by the steps in `docs/TESTING.md`.
- Manual testing complements automated coverage rather than duplicating it.
  A check by hand is written only for what needs a person or a real outside
  environment, such as a real Microsoft account, the look, the ease of use
  and the system clipboard. A scenario that a test goes through is not
  listed again as a check by hand, and that nobody ran it by hand is not a
  gap in the coverage.

## Done means

Lint, the format check, the type check, the tests, the spec lint, the check
that the generated API client is current and the accessibility check all
pass.

Lint and the format check pass with no errors and no warnings: a warning
fails the check.

Two tools share the lint, and a rule lives in one of them only. ESLint
checks the code: JavaScript and TypeScript rules with type information,
React Hooks and Next.js. Biome checks accessibility and the JSX rules, the
formatting and the order of imports.

The commands:

- `npm run api:lint` - the spec lint (Redocly CLI on
  `openapi/case-review.yaml`; a warning fails it)
- `npm run api:generate` - writes the API client in `lib/api/generated` from
  the spec (Orval). Run it after every change to the spec
- `npm run api:check` - the check that the generated client is current: it
  compares the files with what the spec gives and writes nothing
- `npm run lint` - ESLint, then Biome with the format check
- `npm run lint:eslint` - ESLint alone
- `npm run lint:biome` - Biome alone
- `npm run format` - fixes the formatting and the order of imports; it does
  not fix what the lint reports
- `npm run typecheck` - the type check
- `npm run build` - the production build
- `npm run test` - the unit and component tests, once (Vitest; the files
  end in `.test.ts` or `.test.tsx` and sit beside the code). A test runs in
  Node.js; a test of a component or of a browser API starts with the line
  `// @vitest-environment jsdom`
- `npm run test:watch` - the same tests, run again on every change
- `npm run test:coverage` - the same tests, with a coverage report
- `npm run e2e` - builds the app, then runs the end-to-end tests and the
  accessibility check in Chromium, Firefox and WebKit (Playwright with axe;
  the files are `e2e/*.spec.ts`)
- `npm run e2e:ui` - the same tests in the interactive mode of Playwright
- `npm run check` - the checks above in one run: the spec lint, the check
  of the generated client, the type check, the lint, the unit and component
  tests, and the end-to-end tests, which build the app first. It runs no
  `npm audit`, and it makes no build apart from the one of the end-to-end
  tests

CI runs the same checks on every pull request and on every push to `main`,
each as a step of its own, and three steps that `npm run check` does not
have:

- a scan of every commit for secrets with gitleaks, first of all; the
  Git hooks make the same scan before a commit and a push (`README.md`,
  "Getting started");
- `npm audit`, before the checks;
- `npm run build` on its own, before the end-to-end tests. Nothing gives
  it a setting, so it shows that the app builds with none. The build
  inside `npm run e2e` does not show that: Playwright gives it the made-up
  settings of the tests, and where a `.env.local` exists Next.js reads it
  too. Outside CI the same build needs a clean copy of the repository and
  no setting in the environment.

A check that passed on one computer says nothing about CI: CI is green only
when the run on GitHub is.

## Never in this repository

Secrets of any kind; data of real people or real companies (everything shown
is invented); notes about the computer the project is developed on.

The Git hooks in `.githooks/` and the secret scan of CI look for these. A
commit or a push they refuse is fixed, never made with `--no-verify`.
