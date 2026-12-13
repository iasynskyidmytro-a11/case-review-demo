# Architecture

How the app is put together today: the modules and their borders, the way a
request takes, what must stay true in the code, and how the app is
deployed. Three other documents hold what this one does not repeat:

- [PLAN.md](../PLAN.md) - what the screen has to do, and each decision with
  its reason.
- [AGENTS.md](../AGENTS.md), "Architecture" - the rules a change has to
  follow.
- [DEPENDENCIES.md](DEPENDENCIES.md) - what each library does, its limits
  and how they are worked around.

## The way of a request

```text
a part of the page            features/*
      |  useApiClient()
the typed client              lib/api/client.ts over lib/api/generated
      |  transport: a function from Request to Response
the mock in the browser       lib/mock-api, with the data of lib/demo-data
   or fetch to a server       when API_BASE_URL is set
```

- The spec, `openapi/case-review.yaml`, is the single source for the API:
  eight requests under `/v1`, errors as `application/problem+json`, the chat
  answer as `text/event-stream`. It is the contract of this demo and not the
  API of a real firm.
- Orval writes the types and the client into `lib/api/generated` from the
  spec. The files are committed and never edited by hand. After a change to
  the spec it is linted, the client is generated again, and the spec and the
  generated files are committed together.
- The Next.js server has no routes for these requests. It serves the pages,
  checks the session and holds the sign-in endpoints under `/api/auth`.

## Modules

| Folder | What it holds |
|---|---|
| `app/` | the routes: `/`, `/sign-in`, `/cases/[caseId]` and `/api/auth`; the not-found page and the error pages. `app/cases` puts the case page together: the providers, `CaseWorkspace`, and the tests that need more than one feature |
| `features/case` | the header of the case |
| `features/review-points` | the list, the decisions, the filter and the progress count |
| `features/chat` | the chat: `ChatSession` holds its state, `Chat` shows it |
| `features/demo-controls` | the panel of the demo controls |
| `features/sign-in` | the sign-in form, the demo-user entry, the name of the user with "Sign out", and the end of a session in the page |
| `lib/api` | the API client: the generated code, the one module that gives it its transport, and the provider that hands the client to a page |
| `lib/auth` | sign-in; the only place that imports Better Auth |
| `lib/mock-api` | the mock of the API and its provider |
| `lib/demo-data` | the starting set of the demo and its storage in the browser |
| `lib/env.ts` | the settings, read and checked in one place |
| `components/ui` | the shared parts of the interface: the button, the side panel over the Dialog of Radix, the pane, the error message, the frame of a page that is one message, the error page |

The borders:

- A feature does not import another feature. The page puts them together:
  `app/cases/[caseId]/page.tsx` gives the progress count of
  `features/review-points` to the header of `features/case`, and puts
  `ChatSession` around both places of the chat.
- A screen imports `lib/api/client` and never the generated files,
  `lib/auth` and never Better Auth, `components/ui/side-panel.tsx` and never
  Radix.
- The demo-only parts are the mock with its data, the demo controls and the
  demo-user entry (`features/sign-in/demo-user`). Configuration switches
  them: `API_BASE_URL` the first two, `DEMO_USER_ENABLED` the third. The
  places in `app/` that put a page together bring them in - `ApiProvider`,
  the case page, the sign-in screen - so removing one changes only those
  places, and no independent feature has to change.

## The API client

`lib/api/client.ts` is the one module that imports the generated code:

```ts
const api = createApiClient({ baseUrl: "/v1", transport });
const result = await api.getCase("demo", { signal });
if (result.status === 200) result.data.clientName;
```

- `transport` is a function from `Request` to `Response`. The mock is one, a
  test gives its own, and with none the requests go to the network. The
  generated code does not know which of them answers.
- `baseUrl` is an absolute address or a path such as `/v1`. A path works in
  a browser only.
- An answer with an error status is not thrown: it is a result with its
  `status`, and the problem in `data`. The client hands over any status,
  also one the spec does not name. So the code that calls it takes the
  success status it expects, 200 or 204, as success, and every other status
  as a failure.
- A request that got no answer is thrown: a failed connection as a
  `TypeError`, a cancelled request as an `AbortError`. An ordinary request
  also throws a `SyntaxError` when the body of the answer is not valid JSON.
- An id goes into a path escaped, and only letters, digits and hyphens are
  let through, as the spec says. A request with any other id, such as `..`
  or `demo/chat/messages`, is not sent: it is thrown as a `RangeError`. So
  an id cannot turn a request into one for another path.
- The two chat requests give `result.stream`, read with `for await`. Each
  item is one event of the spec, told apart by its `type`: `delta`, `done`
  or `error`. A stream that ends without `done` or `error` has failed. The
  `AbortSignal` of the request stops it. The reader never connects again
  after a break: that would send the message of the user a second time.
- A part of a page takes its client from `useApiClient()` in
  `lib/api/provider.tsx`, and never makes one.

The limits of the generated client are listed in
[DEPENDENCIES.md](DEPENDENCIES.md#the-api-client-and-its-generator).

## Who answers

`ApiProvider` in `app/cases/api-provider.tsx` is around the case page and is
the one place that chooses who answers its client:

- With no `API_BASE_URL` the mock in the browser answers. This is the demo,
  and the default. Here the provider also gives the chat what only the demo
  has: its first message, the phrases of an answer that can be picked, and
  the speakers of a joke.
- With `API_BASE_URL` the client is made with that address and no transport
  of its own, so its requests go there with `fetch`. The mock is not opened,
  nothing is put into the session storage, the page has no demo controls,
  and no text of that API becomes a control.

The interface has no switch for this, and no real server is connected. The
client adds nothing of the session to a request, so how such a server would
know the user is not built. A server at another address also has to allow
requests from the address of the app.

## The answers in the browser

TanStack Query keeps the answers of the API.

- Its provider is in `app/cases/layout.tsx`, so only the pages behind the
  sign-in have it. On the server every request gets a query client of its
  own; in the browser one client lives as long as the page.
- The header of the case, the list of review points and the history of the
  chat are queries, and a decision is a mutation. The answer stream of the
  chat is read by a plain function with an `AbortController` of its own.
- A query that failed is not asked again by itself, and a request or a
  change is sent whatever the browser says about the network
  (`retry: false`, `networkMode: "always"`).
- Nothing that is still running is written into the cached answers. A
  decision that is being saved is laid over the list when the page is
  drawn, and the exchanges of the chat are laid over its history. So a
  failure needs no rollback, and an answer that comes late cannot wipe a
  save or a message.
- When the session ends the client is emptied, and what it was fetching is
  cancelled.

## The mock and the demo data

`MockApiProvider` in `lib/mock-api/provider.tsx` opens the demo storage
under the mark of the session, makes the mock over it, and gives the page a
client whose transport is the mock.

How it starts:

- Once for a page, in the browser. The client and the mock are kept outside
  React, so a render that is run again, a part of the page that is taken
  away and put back, and the double run of Strict Mode all get the same
  ones. On the server nothing is opened, and the client the provider gives
  there sends no request.
- Not while React renders. An effect of the provider starts the mock, or
  whoever needs it earlier: the first request, or the demo controls when
  they begin to listen to its switches. The effects of the page run before
  the effect of the provider around it. So a render that React repeats or
  throws away writes nothing and registers nothing, and no request reaches
  a mock that has not started.
- A page belongs to one session, because a sign-in and a sign-out load the
  next page in full. So the provider reads the mark once.
- When the browser refuses the session storage - it throws when the page
  asks for it, it gives none, or it refuses the first write - the demo does
  not start and the page says so. No other storage takes its place.

The data:

- The starting set is one invented case with six review points and prepared
  answers for the chat, in `lib/demo-data/fixtures.ts`. Only what the
  visitor changes is stored: the decisions and the chat, under one key of
  the session storage, with a version and the mark of the session. A
  session storage belongs to one tab, so every tab has data of its own.
- A reload keeps the work. Data of another version or of another session,
  data that cannot be read, and data whose content is damaged - a time that
  is not a time, a message id that is not a UUID - give the starting set.
- A page takes the key when it opens the storage, and at no other time.
  After that it changes the data only while the key still holds its own. So
  a page of an older session that the browser brings back cannot write over
  the data of a newer session, cannot remove it, and cannot take the key
  back. A change that is refused this way gets no answer, and the page does
  not recover by itself: every later change is refused until it is loaded
  again.
- When the browser refuses a write, such as into a full storage, the request
  gets no answer: the error is thrown to the caller, which shows a failure,
  and nothing is half stored.

The requests:

- An answer comes after a delay: 200 ms, or two seconds with "Slow
  requests". It is made in one step with no wait in it: the request is
  checked, the data is read, changed and written. So two changes at once
  both count, and a change never writes over newer data. A request that is
  cancelled before its answer changes nothing.
- The mock checks the ids and the bodies of its requests by hand and answers
  400 with what is wrong. An id is decoded first, as a server reads a path.
  An extra field is not refused: the spec forbids none. A request the spec
  does not have gets no answer: it is thrown as a `TypeError`.
- The id of a message is taken in capital or in small letters and kept in
  small ones, so one UUID is one message: it is not stored twice, and a
  retry finds it.
- A reset works at once, before its own answer. Every other request that is
  running is cancelled, a read too, and an answer that is being streamed is
  cut. No answer with the old data arrives after a reset. It puts back the
  data only: the three switches of the mock stay as they are.
- A chat answer is sent as events, a piece every 60 ms, or every 400 ms
  with "Slow requests". The message of the user is stored when the request
  is accepted, the answer when `done` is sent. One answer runs at a time.
  An answer that is stopped is not stored, and it can be asked for again by
  the id of the message.
- The answers are prepared. A question that names a review point, by one of
  its words, gets the answer about that point; a question with "joke" in it
  gets the next joke; every other question gets the answer that offers a
  joke and two of the topics. Which joke is next is counted from the jokes
  that are stored, so the mock keeps no count beside the data.
- The demo controls read the switches of the mock through
  `useMockSwitches()` in `lib/mock-api/switches.tsx`, which gives nothing
  when no mock answers. That is how the controls know not to show
  themselves.

## A reset of the demo

`lib/api/data-epoch.ts` holds a number that changes when the data behind the
API was replaced as a whole. A part of the page that keeps state of its own
about that data reads the number and starts again, without knowing that a
reset of the demo did it:

- A card of a review point has the number in its key, so the card is made
  anew, without its note and without the state of its save. The list
  around the cards is not, and keeps its filter.
- `ChatSession` is not made anew: a key around it would make the whole page
  anew. It sees the number change and clears what it holds - the exchanges,
  the text being typed, the request that is running - and asks for the
  history again.
- The list of messages has the number as its key, which clears what a
  message shows of a copy.
- `CaseWorkspace` is not made anew.

The number changes when the reset is sent, not when it is done. A save or a
message that is started while the reset still runs is then of the new data
and is kept. The price: a reset that then fails has cleared the notes all
the same.

## Sign-in and the session

`lib/auth` sets the sign-in library up (`server.ts`), checks the ID token of
Microsoft (`microsoft.ts`), holds the browser client that the buttons call
(`client.ts`), gives a page its session (`session.ts`) and ends a session in
the page (`session-end.ts`).

- Who may see a page is checked on the server. The case page asks for the
  session on every request and sends a visitor without one to `/sign-in`.
  A case page that the browser brings back from its cache is loaded again,
  so the server checks its session then as well.
- A session lives in two cookies that scripts cannot read, and the session
  data in them is encrypted. No database holds it.
- An account is known by its id at Microsoft, never by its email. A client
  cannot hand in an ID token of its own.
- The settings are read and checked in `lib/env.ts`. A server that starts
  with a setting missing or not valid stops at once and lists every such
  setting, by its name and never with its value. A build needs no setting.

What sign-in has to do and its accepted limits are in
[PLAN.md](../PLAN.md), "Sign-in". The defaults of the library that are
switched off are in [DEPENDENCIES.md](DEPENDENCIES.md#the-sign-in-library).

### The end of a session in the page

The server gives a page two things about its session: how long it still
lasts, and a mark, under which the demo data is kept.

- `SessionEnd` of `features/sign-in` stands in the layout of the case
  pages, `app/cases/layout.tsx`, above the page and above its error page.
  So the session also ends on a page that cannot start the demo and on an
  error page, and a demo that starts late, after "Try again", gets no more
  time for its session. The layout only hands over the time that is left:
  who may see a page is checked by the page.
- One timer waits for the end. A timer can be late in a tab that was in the
  background and does not run while the computer sleeps, so the time is
  checked again when the tab is shown, when the window gets the focus, and
  when the mock gets a request. Nothing asks the server in between.
- At the end - after a sign-out that worked, or when the time is up - every
  cleanup that was registered runs: the query client is emptied, the mock
  is closed, and the page goes to `/sign-in`. A mock that is closed cancels
  what is running, removes the data of its session and refuses every later
  request.
- The mock also asks whether the session has ended, when a request arrives
  and before anything is stored.
- Nothing else removes the demo data: not a render, not a part of the page
  that goes away, not a reload. Data of another session, or of a version
  the page does not know, is left alone.

## The case page

`CaseWorkspace` in `app/cases/case-workspace.tsx` puts the two parts of the
page under the header, "Review points" and "Chat", each a named region with
its heading. What is inside comes from the features.

- The server does not know the width. It sends both columns and the "Open
  chat" button, and the styles show what fits, so nothing jumps when the
  page starts. The two columns start at 64rem, the `lg` of Tailwind.
- The chat is in the page once at a time: in the column, or in the panel of
  a narrow screen. What is shown of it is made again when it moves between
  them. Its state is not lost: `ChatSession` holds it above both places,
  and is the one reader of the history, so opening the panel sends nothing.
- The panel is `components/ui/side-panel.tsx`, our component over the Dialog
  of Radix. No code of ours keeps the focus, listens for Escape or stops
  the scrolling.
- A part can put a control into the row of its heading, with `InPaneHeader`
  of `components/ui/pane-header.tsx`. The filter of the review points
  stands there, and its state stays in the list.
- The colours are design tokens in `app/globals.css`: the values once, in
  `:root`, and a name for each role given to Tailwind. A component writes
  the name of a role, never a colour value and never a colour of the stock
  Tailwind palette.
- The two lists that scroll keep room for their scrollbar
  (`scrollbar-gutter: stable`): the body of the review points and the list
  of messages. The body of the chat pane around that list does not, or the
  room would be kept twice.
- A control that is told by its background alone has a style for forced
  colours as well: the main button, the chosen filter and the switches of
  the demo controls. The chosen filter sets its own colours there
  (`forced-color-adjust: none`), because Chromium draws a plate in the
  colour of the page behind a text whose colour it forces.
- A phrase of an answer and the mark right after it are one piece that
  does not wrap. `partsOf` of `features/chat/answer-prompts.tsx` keeps the
  mark with its phrase.

## The not-found page and the error pages

Three files of the App Router give the app pages of its own in place of
those of Next.js. They share one frame, `components/ui/message-page.tsx`,
with "The demo cannot start".

- `app/not-found.tsx` is shown for an address that no route has, and for a
  case id that does not exist. It reads no session and is the same for
  every visitor: its link leads to the demo case, and the server sends a
  visitor with no session on from there.
- `app/error.tsx` and `app/cases/error.tsx` are shown in place of a page
  that fails while it is drawn, on the server or in the browser. Both show
  `components/ui/error-page.tsx`. The one of the case pages adds "Sign
  out", and it stands inside the layout of those pages, so the cached
  answers are still there for a sign-out to clear. That layout watches the
  end of the session as well:
  [The end of a session in the page](#the-end-of-a-session-in-the-page)
  says what happens then.
- A request that fails does not come here. The API client hands an error
  status over as a result, and a query keeps its failure for the part of
  the page that asked. No part throws it while it is drawn.
- The case page decides its title after its session, as it decides what it
  shows. The answer that sends a visitor to the sign-in page carries that
  title, so it is the same for a case that exists and for one that does
  not.
- An error page shows nothing of the error it stands for, and keeps no
  state of its own across "Try again": Next.js makes the page anew when
  the failure comes back.
- The error page takes the focus to its heading. When "Try again" works,
  it gives the focus to the main heading of the page that comes back, so
  the main heading of every page can take the focus.
- A session that ended elsewhere, by a sign-out in another tab, is noticed
  at "Try again": the server sends the visitor to the sign-in page. That is
  a change of route and no page that comes back, so the error page places
  no focus there: it starts at the top of the sign-in page, as after a page
  load. This tab keeps its demo data until the next sign-in, as
  [PLAN.md](../PLAN.md), "Sign-in", says of other tabs.

What Next.js does around these pages, and its limits, are in
[DEPENDENCIES.md](DEPENDENCIES.md#the-framework).

## Deployment

The app runs at <https://case-review-demo.vercel.app>: a project of the
Hobby plan of Vercel, connected to the repository on GitHub. The repository
holds no file of the host, so what follows is set in the project on Vercel.

- The production branch is `main`. Every update of `main` automatically
  triggers a production deployment on Vercel.
- The project is a Next.js project, with the root of the repository as its
  root directory and with the build command and the output directory that
  Vercel takes for Next.js. The install command is `npm ci`, and Node.js is
  24.x, the line that `package.json` fixes.
- The settings are set for the production environment.
  [README.md](../README.md#configuration) stays the one place that says
  what each of them is. `BETTER_AUTH_SECRET` and `MICROSOFT_CLIENT_SECRET`
  are stored as sensitive values, which Vercel does not show again.
- `TRUSTED_IP_HEADER` is `x-vercel-forwarded-for`, the header in which
  Vercel gives the address of the visitor: the limit on sign-in requests
  counts by it.
- `DEMO_USER_ENABLED` is `true`, and `API_BASE_URL` is not set, so the mock
  in the browser answers there as it does in a local run.
- The Microsoft sign-in uses the one app registration in Microsoft Entra.
  It holds two redirect addresses, the local one and the one of production,
  and production has a client secret of its own.

A client secret of Microsoft Entra ends on a date, and the Microsoft
sign-in of production stops with it. To put a new one in:

1. In Microsoft Entra, open the app registration, "Certificates & secrets",
   and add a client secret. Copy its value at once: it is shown only then.
2. In the project on Vercel, under the environment variables, give
   `MICROSOFT_CLIENT_SECRET` of production the new value, as a sensitive
   one.
3. Deploy production again: a deployment keeps the values it was built
   with.
4. Sign in with a Microsoft account at the production address, then delete
   the old secret in Microsoft Entra.

What the deployed app is checked for by hand is in
[TESTING.md](TESTING.md#the-deployed-app). The limits that hold on a host
as well - the records that the sign-in library keeps in the memory of a
server process, and the limit on sign-in requests that counts on each copy
of the app apart - are in [PLAN.md](../PLAN.md), "Sign-in".

## Where the limits are written

- What is left out or accepted for a demo: [PLAN.md](../PLAN.md), "Left out
  on purpose" and "Sign-in".
- What a library cannot do, and how that is worked around:
  [DEPENDENCIES.md](DEPENDENCIES.md).
- Where the coverage of the tests ends:
  [TESTING.md](TESTING.md#testing-scope-and-limitations).
