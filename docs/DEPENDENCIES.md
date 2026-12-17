# Dependencies

Every direct dependency has one line here: what it is for, its licence, how
to update it and what could replace it. No dependency is added without its
line (`AGENTS.md`, "Architecture", rule 8).

## How versions are chosen

- A version is taken when it is supported and has been out for a while. A
  security fix is taken at once, whatever its age.
- Versions in `package.json` are exact, with no `^` or `~`. `.npmrc` sets
  `save-exact`, so `npm install <package>` keeps it that way.
- `package-lock.json` is committed. `npm ci` installs exactly what it lists.
- Node.js is fixed to 24.24.0 in `.nvmrc`, and to the 24 line (an LTS line)
  in `engines` of `package.json`. `.npmrc` sets `engine-strict`, so an
  install on another Node.js line stops with an error.
- `npm audit` reports no known vulnerability.
- The dependency tree is clean: `npm install` and `npm ci` print no peer
  warning and `npm ls` ends without an error. No install is forced.
- `allowScripts` in `package.json` says whether a package may run its
  script at install time. So far it holds one decision: `esbuild`, which
  Orval brings, is refused, and works without the script. `esbuild` is not
  the only package that has such a script; it is the only one with a
  decision written down.

To update a package: read its release notes and check the date of the
release, install the exact version (`npm install <package>@<version>`), run
the checks listed in `AGENTS.md` under "Done means", then `npm audit` and
`npm ls`. Packages that are updated together are named in the table.

TypeScript keeps a cache between runs. After a package has moved inside
`node_modules`, the type check or the build can report an error in a path
that no longer exists. Then delete `tsconfig.tsbuildinfo` and
`.next/cache/.tsbuildinfo` and run the check again. A clean checkout, and so
CI, has no such cache.

## Used by the app

| Package | Version | What it is for | Licence | How to update | What could replace it |
|---|---|---|---|---|---|
| `next` | 16.4.6 | the framework: routing, rendering on the server, the build | MIT | together with `@next/eslint-plugin-next`, the same version | React Router in framework mode; Vite if no server is needed |
| `react` | 19.3.1 | the interface library | MIT | together with `react-dom`, the same version; `next` names the React versions it accepts | nothing without rewriting the screens |
| `react-dom` | 19.3.1 | renders React on the server and in the browser | MIT | together with `react` | nothing, it belongs to React |
| `@tanstack/react-query` | 5.108.4 | the cache of API answers in the browser: loading and error states, a change shown at once and rolled back on failure. Its own repeats of a failed query and its wait for the network are switched off; `PLAN.md`, "Decisions", says why | MIT | inside the 5 line as usual; it names the React versions it accepts | SWR; state and effects of React by hand |
| `@radix-ui/react-dialog` | 1.3.2 | the chat panel of a narrow screen and the panel of the demo controls: the focus kept inside the panel, Escape, the focus put back on the button that opened it, the rest of the page out of reach and not scrolling. Used only in `components/ui/side-panel.tsx` | MIT | read the release notes of every version in between, then run the tests in `app/cases` and the end-to-end tests; it brings 23 packages of its own, 16 of them from Radix with exact versions | the `dialog` element of the browser; Ariakit; React Aria |
| `better-auth` | 1.7.30 | sign-in: sessions in signed cookies with no database, the standard sign-in endpoints, the Microsoft sign-in through its built-in provider, the demo session through its `anonymous` plugin, the limit on sign-in requests, the browser client that the buttons call | MIT | this version is the one `PLAN.md` approves; another one is taken only by agreement, and only after the tests in `lib/auth` pass on it. A security fix is still taken at once | Auth.js (`next-auth`); MSAL for Node.js with session code of our own |

## Used in development only

| Package | Version | What it is for | Licence | How to update | What could replace it |
|---|---|---|---|---|---|
| `typescript` | 6.0.3 | the type check (`npm run typecheck`) | Apache-2.0 | stay inside the range `typescript-eslint` accepts (now below 6.1); TypeScript 7 waits for that | nothing, the code is TypeScript |
| `@types/node` | 24.19.2 | types of the Node.js API | MIT | keep the same major as the Node.js line in `.nvmrc` | nothing while code runs on Node.js |
| `@types/react` | 19.3.0 | types of React | MIT | together with `react`, the same major and minor | nothing while React is used |
| `@types/react-dom` | 19.3.0 | types of `react-dom` | MIT | together with `@types/react` | nothing while React is used |
| `tailwindcss` | 4.3.3 | styling with utility classes | MIT | together with `@tailwindcss/postcss`, the same version | CSS Modules, which Next.js supports without a package |
| `@tailwindcss/postcss` | 4.3.3 | runs Tailwind inside the Next.js build (`postcss.config.mjs`) | MIT | together with `tailwindcss` | `@tailwindcss/turbopack`, first released on 2026-07-31 |
| `eslint` | 10.15.0 | the linter for the code rules (`npm run lint:eslint`) | MIT | inside the 10 line as usual; for a new major, update `eslint` first and `@eslint/js` in a second `npm install` | Biome alone, with fewer rules for hooks, Next.js and types |
| `@eslint/js` | 10.0.1 | the recommended JavaScript rules of ESLint | MIT | the same major as `eslint`, installed after it | nothing while ESLint is used |
| `typescript-eslint` | 8.74.0 | the TypeScript parser and rules for ESLint, the rules that use type information among them | MIT | it must accept the installed `eslint` and `typescript` versions | the type rules of Biome, which are still experimental |
| `eslint-plugin-react-hooks` | 7.1.1 | the rules of hooks and of the React Compiler | MIT | together with a React update | the hook rules of Biome, which are fewer |
| `@next/eslint-plugin-next` | 16.4.6 | the Next.js rules | MIT | together with `next`, the same version | the Next.js rules of Biome, which cover 12 of the 22 |
| `@biomejs/biome` | 2.6.9 | the accessibility and JSX rules, the formatting, the order of imports (`npm run lint:biome`, `npm run format`) | MIT OR Apache-2.0 | run `npx biome migrate` after the update; a change in formatting goes into a commit of its own | `eslint-plugin-jsx-a11y` and `eslint-plugin-react` for the rules, Prettier for the formatting |
| `vitest` | 5.1.2 | runs the unit and component tests (`npm run test`) | MIT | together with `@vitest/coverage-v8`, the same version; it names the Vite versions it accepts; a new major also needs a `@testing-library/jest-dom` that accepts it | Jest, which needs more setup for TypeScript and ES modules |
| `@vitest/coverage-v8` | 5.1.2 | the coverage report (`npm run test:coverage`) | MIT | together with `vitest`, the same version | `@vitest/coverage-istanbul` |
| `vite` | 8.3.8 | Vitest runs on it: it loads the test files and reads the `@/*` alias from `tsconfig.json`. The app is not built with it | MIT | inside the range `vitest` accepts | nothing while Vitest is used |
| `jsdom` | 31.0.1 | the browser environment of the tests that ask for it: tests of components and of browser APIs | MIT | check the Node.js version it asks for | `happy-dom`, which is faster and less complete |
| `@testing-library/react` | 16.3.3 | renders React components in a test and finds elements the way a user does, by role and by name | MIT | it must accept the installed React and `@testing-library/dom` | the browser mode of Vitest |
| `@testing-library/dom` | 10.4.2 | the queries behind `@testing-library/react`, which asks for it as a peer | MIT | inside the major that the other Testing Library packages accept | nothing while Testing Library is used |
| `@testing-library/jest-dom` | 8.0.0 | assertions about the page, such as `toBeVisible` | MIT | its major follows Vitest: 8.0.0 asks for Vitest 5 | plain assertions on the properties of an element |
| `@testing-library/user-event` | 14.6.13 | plays what a user does in a component test: typing, clicks, the keyboard | MIT | inside the 14 line as usual | `fireEvent` of Testing Library, which sends one event at a time |
| `@playwright/test` | 1.65.1 | the end-to-end tests in Chromium, Firefox and WebKit (`npm run e2e`) | Apache-2.0 | together with `playwright-core`, the same version; then run `npx playwright install`, because every version has its own browser builds | Cypress; WebdriverIO |
| `playwright-core` | 1.65.1 | `@axe-core/playwright` asks for it as a peer. It is a direct dependency so that the project has one copy of it | Apache-2.0 | together with `@playwright/test`, the same version | nothing, it belongs to Playwright |
| `orval` | 8.52.0 | generates the API client in `lib/api/generated` from the spec (`npm run api:generate`) and checks that it is current (`npm run api:check`). Nothing of it runs in the app: the generated files import no package | MIT | read the release notes, generate again and read the difference in the generated files as a change of its own; then the tests in `lib/api` must pass | `@hey-api/openapi-ts`; `openapi-typescript` with `openapi-fetch`, which get no further updates |
| `@redocly/cli` | 2.84.0 | lints the spec (`npm run api:lint`) with the rules in `redocly.yaml` | MIT | a new version can bring new rules, so the lint can start to fail on the same spec | Spectral (`@stoplight/spectral-cli`) |
| `ajv` | 8.20.0 | checks the answers of the mock against the schemas of the spec in the contract test, through its build for JSON Schema 2020-12 (`ajv/dist/2020`). Nothing of it runs in the app | MIT | inside the 8 line as usual, then run the tests in `lib/mock-api`; `ajv-formats` must accept it | `@hyperjump/json-schema`, which knows the dialect of OpenAPI 3.1 and brings twelve more packages |
| `ajv-formats` | 3.0.1 | the `uuid` and `date-time` formats for Ajv, which knows no format by itself | MIT | it names the Ajv versions it accepts | formats written by hand for Ajv |
| `yaml` | 2.9.1 | reads `openapi/case-review.yaml` in the contract test | ISC | inside the 2 line as usual; Vite and Orval use the same copy | `js-yaml`, which needs a package of types beside it |
| `@axe-core/playwright` | 4.14.1 | the accessibility check inside the end-to-end tests; it brings `axe-core`, which holds the rules | MPL-2.0 | a new version can bring new rules, so the check can start to fail on old code | `axe-core` loaded into the page by hand |

## Used by CI

The workflow in `.github/workflows/ci.yml` runs these actions. Each is
pinned to a commit, and a comment beside it names the release.

| Action | Release | What it is for | Licence | How to update | What could replace it |
|---|---|---|---|---|---|
| `actions/checkout` | v7.0.1 | gets the code of the commit under test | MIT | take the commit of the new release tag and change the comment with it | `git` commands in a step |
| `actions/setup-node` | v7.1.0 | installs the Node.js version from `.nvmrc` and keeps the npm cache | MIT | the same way | the Node.js of the runner image, which is not the version from `.nvmrc` |
| `actions/upload-artifact` | v7.0.2 | keeps the Playwright report of a failed run for 7 days | MIT | the same way | nothing; without it a failed run leaves only its log |

## Outside npm

| Tool | Version | What it is for | Licence | How to update | What could replace it |
|---|---|---|---|---|---|
| gitleaks | 8.30.1 | finds secrets in commits: the scan of CI and the Git hooks in `.githooks/`, with the rules of `.gitleaks.toml` | MIT | change `GITLEAKS_VERSION` and `GITLEAKS_SHA256` in `.github/workflows/ci.yml`, the checksum of the `linux_x64` archive taken from `checksums.txt` of the release, and the version in `README.md`, "Getting started" | TruffleHog; the push protection of GitHub secret scanning, which works on GitHub only and not before a commit |

## Test tools

- A peer that npm would choose by itself is a direct dependency with an
  exact version instead: `vite` for Vitest, `@testing-library/dom` for
  Testing Library, `playwright-core` for `@axe-core/playwright`.
- `playwright-core` and `@playwright/test` have the same version. With two
  versions the project holds two copies of the Playwright types, and the
  type check fails. `npm ls playwright-core` must show one version.
- Playwright downloads its own builds of Chromium, Firefox and WebKit
  (`npx playwright install`). They are kept outside the repository and are
  not part of the app.
- The WebKit build of Playwright is close to Safari but is not Safari.
- The WebKit build that Playwright 1.65.1 brings for Windows (27.2) leaves
  a link out of the order of the Tab key: on a blank page with a plain
  link, a button and a field, Tab goes to the button and to the field and
  passes the link, and Alt with Tab does the same. Chromium and Firefox go
  to the link. So on that build it is the browser and not the app: a link
  of the app is a plain `a` element, and it gets no `tabindex` to change
  what the browser does. This was looked at on that one build. What the
  builds for Linux and for macOS do, and what Safari does, was not checked.
- Forced colours are emulated (`emulateMedia`). Chromium and Firefox then
  take the colours of the page away, as a contrast theme of Windows does.
  WebKit has no such mode: it only makes the styles for it apply.
- No browser of the tests draws a scrollbar that takes room. Chromium still
  keeps the 15 px of `scrollbar-gutter: stable`; Firefox and WebKit have
  scrollbars that lie over the page and keep none. So a list is 15 px
  narrower in Chromium, and a line of text can wrap at another width
  there.
- axe finds only a part of the accessibility problems. A passing check does
  not mean the page meets WCAG; the checks by hand stay.
- In the Firefox that Playwright 1.65.1 brings (159.0) a script that reads
  the property `ariaLabelledByElements` of an element can crash the page.
  It was seen on the two sections of the case page, which are made on the
  server and then taken over by React in the browser; not on the section
  of the sign-in page, and not on an element a script has made. axe 4.14.1
  reads that property for every `aria-labelledby`, so its check ended with
  "Page crashed". The two sections are therefore named with `aria-label`.
  Whether a Firefox that people install does the same was not checked.

## The framework

Next.js gives the app its routes, and its files `not-found.tsx` and
`error.tsx` give the not-found page and the error pages. What was seen of
them in the production build, and what the app does about it:

- The answer that sends a visitor from a page to another address has a
  body, and the title of that page is in it. So the case page sets a title
  that depends on the case only after it has checked the session.
- A page that answers with the not-found page keeps its own title. The
  title of `app/not-found.tsx` is used only for an address that no route
  has, so the case page gives a case id that does not exist that title
  itself.
- An error page gets `retry` from the framework, which asks the server for
  the page again. While that runs the error page stays, and when the
  failure comes back the framework makes the error page anew. So the page
  keeps nothing across a retry, and places the focus each time it appears.
- `error.tsx` does not catch a failure of the layout in its own folder, and
  nothing of ours catches a failure of the root layout: Next.js shows a
  page of its own there. `DEVELOPMENT-ARCHIVE.md`, "4.1", says why no
  `global-error.tsx` is written.

## The sign-in library

- Better Auth is imported in `lib/auth` only. The rest of the app uses what
  that module gives out.
- Two things the library decides by the environment it runs in are named in
  `lib/auth/server.ts`, so they are the same in development, in tests and in
  production: the limit on requests is on, and so is the check of where a
  request comes from. The library would switch the first one off outside
  production and the second one off in tests.
- By default the library sends its cookies again to a session that is close
  to its end, for the browser to keep another 24 hours. That is switched
  off. The session ends 24 hours after the sign-in in both cases.
- The session data in the cookie is encrypted (`strategy: "jwe"`). The
  library chooses that by itself when there is no database; it is named so
  that an update cannot change it unnoticed, and a test checks the form of
  the cookie.
- A request that gives no usable address is still counted by the limit on
  requests: all such requests share one counter.
- The library counts requests in the memory of the process, for all of its
  instances together. Two copies of the app count apart.
- In the Microsoft sign-in the library reads the ID token without checking
  it. `lib/auth/microsoft.ts` therefore calls `verifyProviderIdToken` of the
  library before the token is read. The function is exported but is not in
  the documentation of the library. So after every update of the library
  the tests in `lib/auth/microsoft.test.ts` must show that broken ID tokens
  are still refused.
- Three more defaults of the library are switched off for Microsoft. It
  would ask for `User.Read` and `offline_access` as well and fetch the photo
  from Microsoft Graph. It would take an ID token that a client hands in.
  And with no database it would keep the tokens of Microsoft in a cookie and
  in the record of the account: the cookie is off, and two hooks empty the
  tokens before a record is written.
- The library joins a new account to a user who has the same confirmed
  email. That is off: an email is never marked as confirmed, and linking is
  switched off as well.
- The buttons call the library through its browser client, in
  `lib/auth/client.ts`, and not through server actions: the limit on
  requests counts only requests that reach the endpoints of the library.
- That client keeps the `fetch` it finds when it is made. It is made on the
  first call, so a component test can put its own `fetch` in place before.
- A sign-in that did not work would end on an error page of the library.
  `onAPIError.errorURL` sends it to `/sign-in` instead, with the reason in
  the `error` parameter. The page shows one of its own messages for it and
  never the parameter itself.
- The browser client of the library can keep watch on a session by
  itself: it asks the server for the session again when the window gets
  the focus, when the browser is online again, when another tab says so,
  and every so many seconds when `sessionOptions.refetchInterval` is set.
  It does that for a page that reads the session through the client, which
  no page here does. The end of a session in the page is not built on it,
  for three reasons. Every such check is a request to the server, and the
  one at an interval is polling. A session here lasts a fixed 24 hours and
  is never made longer, so its end is known when the page is made: the
  server says once how long is left, and one timer in
  `lib/auth/session-end.ts` waits for it and sends nothing. And the
  library would only say that the session is gone: cancelling the requests
  and removing the demo data and the cached answers stays our own code
  either way. What the library does and this timer does not: it hears of
  a sign-out in another tab. `PLAN.md` lists that as an accepted limit.
- No `server-only` package is installed: a build of Next.js handles that
  marker by itself. The unit tests give the marker an empty module in
  `vitest.setup.ts`.

## The panel over the page

`@radix-ui/react-dialog` is used through our own component,
`components/ui/side-panel.tsx`, and nowhere else; a screen does not import
it. Two panels are made of it: the chat of a narrow screen and the demo
controls.

- Why a library: keeping the focus inside a panel, Escape, the return of
  the focus and a page that does not scroll behind are behaviour that is
  easy to get almost right. None of it is written by hand here.
- The alternative that was looked at is the `dialog` element of the browser
  with `showModal()`. It needs no package and does the same in a current
  browser. It was not taken because jsdom does not have `showModal()`, so
  the behaviour of the panel could be tested in Playwright only, and
  because `PLAN.md` names Radix for such parts.
- Why 1.3.2, of 2026-12-04: in 1.3.1 a tap beside the panel often does not
  close it on iOS Safari, and 1.3.2 fixes that. It had been out for a week
  when it was taken, which is less than this project usually waits; it was
  taken for that fix. 1.3.3 and 1.3.4 are newer still and change
  dependencies and add source maps only.

Known limits:

- The library puts the focus back only on its own trigger. A panel that is
  opened by another control leaves the focus on the page lost, so the
  button of a panel is always `SidePanelTrigger`.
- A closed panel is not in the page. What is shown in it is made again
  every time it opens, so a part that must keep its state holds that state
  outside the panel.
- The library starts to listen for a press beside the panel one timer after
  the panel opens. A person cannot be that fast; the end-to-end test waits
  for that timer.
- The trigger is not shown from 1024 px. A panel that is open when the
  screen gets that wide closes, and the focus goes to the page itself, not
  to a control.
- The fix for iOS Safari was not checked on a device.

## The query library

The queries and the mutations of TanStack Query are in the hooks of a
feature. A component may call `useQueryClient` itself to manage the cache,
as the list of review points and the demo controls do; no hook is written
only to wrap that call. What the code of the review points relies on, and
what it had to work around:

- A decision that is being saved is not written into the cached list. The
  page lays the pending save over the list when it draws: the hook of a
  card gives its own save, `useMutationState` the saves for the counts.
- `onSuccess` of a save runs while the library still counts the save as
  pending. The cached list is written there, and the focus is moved there,
  before the page is drawn again.
- A request for the list that is running when a save works is cancelled
  with `cancelQueries` before the list is written: its answer was asked for
  before the save. A request that is cancelled this way does not fail when
  the library already holds data: it ends with that old data. So the save
  asks for the list again, or a reset of the demo, which had sent that
  request, would leave the old decisions on the screen.
- A card keeps the state of its save in its own hook, so a card that is
  made anew loses it. That is why the cards start again when a reset is
  sent and not when it is done: see
  [ARCHITECTURE.md](ARCHITECTURE.md#a-reset-of-the-demo).
- A new reader of an answer that the library holds asks for it again, as
  long as the answer counts as old - and here it always does. A part of
  the page that comes when the list is already there therefore reads it
  with `refetchOnMount: false`.
- A part of the page that is drawn again by itself reads the state of the
  saves as it is at that moment, but keeps the list it was handed by the
  part above it. Such a part showed a point as open between its save and
  its answer. So the list of cards reads the list itself and is not handed
  it.
- A save is not repeated by the library, and the page asks for none: a
  failure is shown with "Try again".

What the code of the chat relies on:

- The history has one reader, the provider `ChatSession`. A second
  reader in the chat itself would ask for the history again every time
  the chat panel opens.
- Nothing is written into the cached history. The exchanges of the page
  are laid over it when the list is drawn, and the history is asked for
  again when an exchange ends. So an answer for the history cannot wipe a
  message, and none has to be cancelled.
- After a reset the chat has to tell a history that was read before it
  from one that was read after it. It compares the number of answers the
  library has counted for the query (`dataUpdateCount`), not their
  time: two answers can have the same time.
- A request for the history belongs to the query and to every reader of
  it, not to the answer that waits for it. So "Stop" does not cancel it:
  the chat stops waiting, and the answer of the request is taken when it
  comes.
- A request for the history that fails keeps the old data and sets the
  status of the query to `error`. After a 409 with `answer-exists`
  the chat takes the answer from the history only when that status is
  `success`.

The chat has no dependency of its own. What a library could have done, the
browser does:

- the height of the message field is `field-sizing: content` of CSS. The
  three browsers of the tests know it. A browser that does not shows a
  field of one line that scrolls inside;
- the copy of an answer is `navigator.clipboard.writeText()`. A page has
  it only when it is served over HTTPS or from `localhost`; without it a
  copy fails like one that the browser refuses;
- the tooltip of the copy button is its `title`, which a browser shows to
  the mouse and not to the keyboard;
- the stream of an answer is read by the generated client.

## The API client and its generator

- The spec, `openapi/case-review.yaml`, is the single source. Orval reads
  it by `orval.config.ts` and writes two files into `lib/api/generated`:
  the types and the client. They are committed and never edited by hand.
- Why Orval: it is maintained, it accepts TypeScript 6, and its `fetch`
  client reads an answer stream. `openapi-typescript` 7.13.0 asks for
  TypeScript 5, and its project said on 2026-11-29 that it gets no further
  updates; `openapi-fetch` belongs to the same project.
- Version 8.52.0 is the first that reads a `text/event-stream` answer as a
  stream: an older one waits for the whole answer and gives it as text. It
  came out on 2026-12-05, so it has not been out for a while. It is taken
  because the contract has two stream requests, and the tests in
  `lib/api/client.test.ts` cover what the project relies on.
- The generated code is imported in `lib/api/client.ts` only. That module
  gives the client its transport, a function from `Request` to `Response`,
  and the base address. The rest of the app imports `lib/api/client`.
- `npm run api:check` runs Orval with `--outdated`: it compares the
  committed files with what the spec gives, writes nothing and fails on a
  file that is out of date or missing, and on a file in that folder that
  the spec does not produce.
- Orval formats what it writes with the Biome of the project
  (`formatter: "biome"`), so the files pass the format check.
- The stream reader gives the data of an event and drops its name. So the
  contract repeats the name inside the data, in `type`.
- The reader connects again by itself after a break of a `GET` stream. It
  does not do that for a `POST` stream unless a call asks for it with
  `reconnect: true`. Both stream requests are `POST`, and no call here
  passes that option: connecting again would send the message twice.
- By default the client puts an id into a path as it is, so an id such as
  `demo/chat/messages` would turn a request into one for another path.
  Two things stop that. Orval is told to escape every path parameter
  (`urlEncodeParameters`). Escaping does not help against `.` and `..`,
  which a URL reads as steps in the path, so `lib/api/client.ts` also
  refuses a path that holds anything but letters, digits and hyphens
  between its slashes: what the spec allows in an id. Such a request is
  thrown as a `RangeError` and never reaches the transport. The length of
  an id and the form of a message id are not checked in the browser: by
  the contract a server answers those with 400, and an id of the right
  form that names nothing with 404.

Limits of the generated client, which the code that calls it has to know:

- The type of a result lists the statuses of the spec, but the client
  hands over whatever status arrives. An answer the spec does not name,
  such as a 500 to a `GET` or a 503 of a host, comes back as a result as
  well, with `data` typed as if it were another answer. So success is
  decided by the success status that is expected, 200 or 204, and every
  other status is a failure. Checking only for the error statuses of the
  spec would take such an answer for a success.
- An ordinary request that gets an answer with no body, where the spec
  promises one, gives `{}` as its `data`, also where the type is a list.
- An ordinary request reads every body as JSON, whatever its status and
  content type. A body that is not valid JSON, such as the error page of a
  proxy, makes it throw a `SyntaxError`.
- A stream request does not throw there. With an error status it gives a
  result whose `data` is the parsed body when the answer is JSON, and the
  text of the body when it is not, though the type always calls it a
  problem. With a success status and a content type other than
  `text/event-stream` it gives a stream that ends at once with no event,
  which a caller sees as an end without `done`.
- The client does not check an answer against the spec while the app
  runs: an answer is trusted to have the form its type says.

More about the tools:

- Orval brings `esbuild`, which asks to run a script at install time.
  `allowScripts` in `package.json` refuses it; `esbuild` works without it.
- Redocly CLI lints with its `recommended-strict` rules: the recommended
  ones, each raised to an error. `.redocly.lint-ignore.yaml` holds the one
  place where a rule is passed over, with the reason. The tool reports its
  use to its maker by default; `redocly.yaml` switches that off.

## The contract test of the mock

- The test reads the spec file itself, not the generated client, so it is a
  second reading of the spec that does not go through Orval.
- Ajv, `ajv-formats` and `yaml` were in the dependency tree before, brought
  by Orval and Vite. As direct dependencies they add no package: Ajv 8
  moves to the top of `node_modules`, and the Ajv 6 that ESLint asks for
  moves under `eslint`.
- Ajv runs in strict mode: a keyword it does not know, in a schema of the
  spec, stops the test. To follow a `$ref` Ajv compiles the root of the
  document too, so `lib/mock-api/spec-contract.ts` names the seven members
  of this document and `discriminator` as known words that check nothing.
  A new member at the root of the spec has to be added there.
- `discriminator` adds nothing to the check: `oneOf` with a `const` in each
  branch already accepts exactly one kind of event. With the option of Ajv
  for that keyword, strict mode refuses the schema of the stream event,
  which has no `type` of its own.
- Ajv checks data against a schema. That an operation has a status at all,
  and its content type, is looked up in the spec by the helper. The media
  type is read by `MIMEType` of Node.js: the type must be the one of the
  spec, and of the parameters only `charset=utf-8` is let through.
- The spec forbids no extra field, so neither does the test: an answer with
  a field the spec does not name passes.
- The `uuid` format of `ajv-formats` also accepts the form
  `urn:uuid:...`. The mock does not: it takes the 36 characters only.
- A path that the test reads starts at the root of the project, so the
  tests are started from there, as every command of the project is.

## Lint and format: two tools, one job each

| Tool | What it checks |
|---|---|
| ESLint | JavaScript and TypeScript rules, the strict set with type information; React Hooks; Next.js |
| Biome | accessibility, the whole `a11y` group; five JSX rules - a missing `key` in a list, `target="_blank"` without `rel`, a comment written as text, `children` passed as a prop, `dangerouslySetInnerHTML` together with children; the formatting; the order of imports |

A rule lives in one tool only, so one problem is reported once. In Biome
every other lint rule is off (`preset: none` in `biome.json`). A warning
fails the check in both tools.

Why two tools. ESLint 9 has reached its end of life. The rule set that
Next.js ships, `eslint-config-next`, brings in three plugins whose published
versions do not accept ESLint 10: `eslint-plugin-jsx-a11y` 6.10.2,
`eslint-plugin-react` 7.37.5 and `eslint-plugin-import` 2.32.0. With ESLint
10 that rule set still installs and works, but `npm install` prints three
peer warnings and `npm ls` ends with an error. So ESLint 10 runs with the
plugins that support it, and Biome does the accessibility rules, the JSX
rules and the formatting.

The split was checked with 29 planted problems: the two tools found all 29,
and no problem was reported by both.

### Known limits

- Rules of `eslint-plugin-react` that nothing replaces: a missing display
  name, and quotes that are not escaped in text. The other rules of that
  plugin are covered by the five JSX rules of Biome or by TypeScript, or
  are about class components, which this project does not have.
- `import/no-anonymous-default-export` is gone and nothing replaces it.
- The rules that use type information read the route types that Next.js
  generates. `npm run lint:eslint` generates them first; without them a
  page with typed route props gets false errors.
- Biome does not touch Markdown: the documents are written by hand.
- Files that Next.js and the test tools write for themselves are kept out
  of both tools. The generated API client is not: Biome formats and checks
  it, the type check covers it, and ESLint checks it with five rules off,
  each with its reason in `eslint.config.mjs`.

### When to look again

- A Biome update: the configuration format changes between minor versions,
  and so can the formatting.
- A new major of ESLint: every plugin above must accept it first.
- A change of this split is made for a concrete gain, not because a plugin
  has caught up.
