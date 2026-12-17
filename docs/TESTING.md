# Testing

The testing strategy of the project: the kinds of tests and what each of
them shows, how to run them, what a person checks by hand, and where the
coverage ends. The rules for writing a test are in
[AGENTS.md](../AGENTS.md), "Tests". The test tools, their versions and
their limits are in [DEPENDENCIES.md](DEPENDENCIES.md#test-tools).

## The kinds of tests

| Kind | Tools | What it shows |
|---|---|---|
| Unit and component tests | Vitest, Testing Library, jsdom | the behaviour of a module or of a part of a page, with the real API client, the real query client and the real mock behind it |
| The contract test | Vitest, Ajv | every answer of the mock has the status, the content type and the body that the spec names; for the chat stream also the order and the content of the events |
| End-to-end tests | Playwright | the production build, used with the keyboard: the sign-in, the Review flow, the Chat flow, the layout at every width, the end of a session, the not-found page and the error page |
| The accessibility check | axe, inside the end-to-end tests | the rules for WCAG 2.2, levels A and AA, on the pages and on their states |
| Static checks | Redocly CLI, Orval, TypeScript, ESLint, Biome | the spec, the generated client that is current, the types, the lint and the formatting |

How the tests are written:

- A test file sits beside the code it tests and ends in `.test.ts` or
  `.test.tsx`. It runs in Node.js. A test of a component or of a browser
  API starts with the line `// @vitest-environment jsdom`.
- Our own modules are not replaced by stubs. A test of a feature runs the
  real query client, the real API client and the real mock over the session
  storage of jsdom, with the timers of the test tool in place of waiting.
- A small transport stands in for a server only where the mock never gives
  the answer that is needed: a status the spec does not name, a lost
  connection, an answer stream that the test feeds event by event.
- The tests of sign-in run the real library through its HTTP handler. The
  Microsoft sign-in runs against a stand-in for Microsoft that signs ID
  tokens with a test key. The component tests of the sign-in pages run the
  real browser client of the library; only `fetch` is replaced.
- The contract test has no client in between: a real `Request` goes to the
  mock, and the real `Response` is checked against the spec file, which the
  test reads itself. Every one of the 26 answers the spec names for its
  eight operations has a scenario. Tables of ids and bodies compare the
  checks the mock makes by hand with the schemas of the spec, and a test of
  its own shows that the check refuses a wrong answer.
- The test of the API client ends with calls that the spec does not allow:
  the type check fails if one of them compiles.
- A test that needs more than one feature sits in `app/cases`, because a
  feature does not import another.
- What several tests share is in a test kit beside them:
  `lib/mock-api/component-test-kit.ts`, `features/review-points/test-kit.tsx`,
  `features/chat/test-kit.tsx`, and `app/cases/screen-test-kit.ts` with the
  stand-in for the width of the screen.

## Running the tests

```bash
npm run test            # the unit and component tests, once
npm run test:watch      # again on every change
npm run test:coverage   # once, with a coverage report
npm run e2e             # builds the app, serves it on port 3100 and tests it
npm run e2e:ui          # the same tests in the interactive mode of Playwright
npm run check           # the checks of the project in one run
```

- Before the first end-to-end run, and again after every Playwright update,
  install the three browsers: `npx playwright install chromium firefox
  webkit`. On Linux add `--with-deps`: it also installs the system
  libraries the browsers need.
- The end-to-end tests run the production build. Playwright starts the
  server and stops it. Port 3100 must be free; a development server on port
  3000 can keep running.
- After a failure `npx playwright show-report` opens the report, with a
  trace and a screenshot of the failed test.
- The coverage report is printed, and written to `coverage/index.html`. No
  minimum is set.
- The tests need no `.env.local`: they bring made-up settings of their own.
- CI runs the same checks on every pull request and on every push to
  `main`, each as a step of its own. It adds a scan of every commit for
  secrets, `npm audit` and a production build with no settings, which
  `npm run check` does not run:
  [AGENTS.md](../AGENTS.md), "Done means", says how they differ. When the
  end-to-end tests fail there, the report of Playwright is kept with the
  run for seven days. A run on one computer says nothing about CI.

## What the end-to-end run goes through

Cross-browser testing is automated with Playwright across Chromium, Firefox
and WebKit.

One test signs in, as the demo user, and every flow of the case page runs
inside it as a function. It is the only one that signs in: the server lets
three sign-ins through from one address in ten seconds, and three browsers
run.

| File | What it goes through |
|---|---|
| `e2e/sign-in.spec.ts` | a visitor with no session led to the sign-in page; the not-found page at an address with no page; the answers that send a visitor with no session away from a case, the same for a case that exists and for one that does not; the sign-in; the flows below; the sign-out, which removes the demo data; the case page refused again |
| `e2e/case-review.ts` | the Review flow of `PLAN.md`, with the keyboard, and the focus after each step |
| `e2e/case-chat.ts` | the Chat flow of `PLAN.md`, with the keyboard: the focus after each step, and what the chat says to assistive technology; then the chat with real messages at every width, at the widths at which a phrase ends a line, with the text at twice its size and in a low window |
| `e2e/case-layout.ts` | the two columns or the one at 1440, 1280, 1024, 960, 768, 390 and 320 px, with no sideways scrolling; at 1366 x 768 two columns that scroll by themselves under a header that stays; the chat panel; the text at twice its size; the room kept for a scrollbar; forced colours; the message field that grows with its text |
| `e2e/case-session.ts` | the demo data across a reload, in another tab and in another browser context; a browser that refuses the session storage; the end of a session in an open page, also while it shows the error page |
| `e2e/case-errors.ts` | the not-found page for a case id that does not exist; the error page in place of a case page that fails while it is drawn: "Try again" while it waits, a failure that comes back, the case that comes back, and a session that has ended |
| `e2e/auth-route.spec.ts` | the sign-in route answers a `GET` and a `POST` request |

The axe check runs on the sign-in page, on the case page, on the list of
review points, and on the states that a flow passes: an open note, the open
panel of the demo controls, a save that failed, a filter that shows nothing,
the chat with its first message only, with a history, with an answer that
was stopped, with one that failed and with a copy that was refused, the open
chat panel, also at 320 px, the message of a demo that cannot start, the
not-found page, with no session and with one, and the error page of the
case pages.

## Checks by hand

A check by hand is for what the automated tests cannot reach: a real
outside service, a real part of the browser or of the system, and the
judgement of a person. It repeats no scenario that a test goes through.

### Microsoft sign-in

After a change to sign-in and after an update of the sign-in library:

1. The app registration in Microsoft Entra has the redirect address
   `http://localhost:3000/api/auth/callback/microsoft`. Its client id and a
   client secret are in `.env.local`, and `BETTER_AUTH_URL` there is
   `http://localhost:3000`. Run `npm run dev` and open
   <http://localhost:3000>.
2. Sign in with a personal Microsoft account, then with a work or school
   account, if possible one that has no email address. Expected each time:
   the case page shows the name of the account, and no email address and no
   id. Sign out.
3. Start a sign-in and refuse it at Microsoft. Expected: the sign-in page
   says that the sign-in was cancelled, and the next attempt works.
4. Start a sign-in and go back in the browser from the page of Microsoft.
   Expected: the buttons can be used again.

### The look of the interface

At a wide window and at a narrow one, against "Look" in
[PLAN.md](../PLAN.md):

- the bar, the cards and the messages are aligned, with even space between
  them, and no text is cut off or lies over another;
- the states of a review point and the message of a failure are easy to
  tell apart at a glance;
- the focus ring is easy to see on the navy bar and on a white surface;
- the not-found page, at any address the app does not have, keeps that
  look;
- nothing jumps or flickers while an answer is streamed or a decision is
  saved.

### The ease of use

Go through one case as an accountant would: decide the points, reject one
with a note, ask the chat about a point. Judge whether the next step is
clear without an explanation, whether the focus lands where the hand
expects it after each action, whether the message of a failure is plain and
its way out obvious, and whether anything distracts or moves while reading.

### A scrollbar that takes room

In Chrome or Edge on Windows, at a window of 1280 px or wider:

1. Accept one review point, then choose "Decided" and "All" in turn.
   Expected: the cards keep their width.
2. Ask the chat questions until its messages scroll. Expected: the
   messages that are there do not wrap anew when the scrollbar comes.

### A contrast theme of Windows

Turn a contrast theme on in the settings of Windows, under Accessibility,
and open the app in Edge or Chrome.

- "Sign in with Microsoft", "Accept" and "Send" have an outline, and "Send"
  with an empty message field is in the grey of the theme.
- The chosen filter has a tick and the colours of a selection, and its
  words can be read.
- In the demo controls a switch shows its track and its knob, and the knob
  is at the other side when the switch is on.

### The system clipboard

Copy an answer with its button, and the part of an answer that was stopped,
and paste each into another application. Expected: the text of the answer
with its line breaks, and nothing else.

### The real browser

- Block the site data of the app in the settings of the browser while the
  case page is open, and reload. Expected: the sign-in page, when the
  browser drops the cookies of the session too, or "The demo cannot start"
  with "Try again" and "Sign out". Allow the site data again and press "Try
  again": the case page, or the same message until the page is loaded
  again.
- From the case page go to another site in the same tab and come back with
  the Back button of the browser. Expected: the case page, with the work
  that was done.

### The deployed app

After a change of the deployment or of its settings, at the address of
production:

1. Sign in as the demo user, and then with a Microsoft account. Expected
   each time: the case page. Sign out. Expected: the sign-in page, and the
   address of the case leads there as well.
2. Decide a review point, ask the chat a question and use the demo
   controls. Sign out and sign in again. Expected: the starting data.
3. Look at the answers of the server in the tools of the browser. Expected:
   the page comes over HTTPS only, and the session cookies are sent over
   HTTPS only and cannot be read by a script.
4. Start a sign-in more than three times in ten seconds. Expected: the
   message of too many attempts.
5. Read the log of the project on the host. Expected: no error of the
   server.

### The Git hooks

After a change in `.githooks/` or `.gitleaks.toml`, in a clone of the
repository with the hooks on (`README.md`, "Getting started") and a bare
repository of its own as the remote. Every token, address and string is
made up.

1. Commit and push an ordinary change. Expected: both go through.
2. Stage a file with a made-up token: `ghp_` and 36 letters and digits.
   Expected: the commit is refused, and the line is shown without the token.
3. Commit with a `user.email` that is not a GitHub noreply address, and
   then commit a file under `internal/`. Expected: both are refused.
4. Commit the token with `--no-verify` and push. Expected: the push is
   refused. Point the remote-tracking branch at that commit with
   `git update-ref` and push again. Expected: refused again.
5. Set `guard.gitleaks` to a program that does not exist, and in another
   attempt move `.gitleaks.toml` away. Expected: every commit is refused.
6. Set `guard.private` to a folder of made-up rules: a `gitleaks.toml`
   with one rule of its own, and a `private-strings.txt`. Expected: a staged
   line that matches either is refused, before a commit and, after
   `--no-verify`, before a push; with the folder gone every commit is
   refused.

## Testing scope and limitations

How the automated tests reach what a browser or a service does not offer to
a test:

- jsdom lays nothing out, so sizes, scrolling, the height of the message
  field and the arrow keys of the filter are tested in the browsers.
- The mock never fails the three reads - the case, the list of review
  points, the history of the chat. Their error states are covered by
  component tests with a small transport, not by an end-to-end test.
- The end of a session is tested in two parts. The end-to-end tests move
  the clock of the page, and the unit tests of `lib/auth` show that the
  server refuses a session after its 24 hours. The two are not run together
  on a session that really ran out.
- Some events are made by the test, because Playwright cannot produce them:
  a tab that is shown again, a page that comes out of the back-forward
  cache, a browser that refuses the session storage, the keys of an input
  method, and a page that fails while it is drawn - the test makes the
  formatting of an amount fail in the browser.
- The error page of the pages before the sign-in, `app/error.tsx`, is not
  reached by an end-to-end test: nothing a test can do makes those pages
  fail. Component tests cover it, and it shows the same component as the
  error page of the case pages. The focus on the heading of the sign-in
  page after "Try again" is among them, with a component of the test in the
  place that Next.js has. No test makes a page fail on the server either:
  the failure of the end-to-end test is in the browser.
- The Tab key to the link of the not-found page is checked in Chromium and
  Firefox only. The WebKit build that Playwright brings for Windows leaves
  a link out of the order of the Tab key, as
  [DEPENDENCIES.md](DEPENDENCIES.md#test-tools) describes; its builds for
  other systems were not looked at. In WebKit, on every system, the test
  puts the focus on the link itself, only to press Enter on it, and that is
  no check of the keyboard.
- Stand-ins take the place of what a test cannot use: a clipboard of the
  test, a stand-in for Microsoft, and a replaced `fetch` for the address of
  a real API. The real clipboard and real Microsoft accounts are checked by
  hand.
- No screen reader runs in a test. The tests read what the page would say:
  the text of its status lines and of its alerts.
- Forced colours are emulated, and no scrollbar of the test browsers takes
  room: [DEPENDENCIES.md](DEPENDENCIES.md#test-tools) says what each
  browser does. So the tests show that the styles for forced colours are
  there and that the room for a scrollbar is kept. How it looks in a real
  contrast theme, and that no width jumps, are checks by hand.
- The text alone at twice its size is set by the test on the page itself.
  The text-only zoom of a browser is not driven by a test.
- The Git hooks have no automated test: they need gitleaks and a remote,
  and the check by hand covers them. A hook can be skipped with
  `--no-verify` or left off in a clone; the secret scan of CI cannot, and
  it runs whatever the hooks did.

What is outside the tests and the checks by hand:

- A real API. None has been connected.
- Accessibility beyond what axe and the keyboard tests show. axe finds only
  a part of the problems. No audit with a screen reader and no audit
  against WCAG by a person has been made, and no conformance is claimed.
- Real mobile devices and Safari. The WebKit build of Playwright is close
  to Safari but is not Safari.
- A real input method in the message field.
