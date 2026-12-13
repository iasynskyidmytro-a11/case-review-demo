# Case Review Demo - development archive

How the stages of [PLAN.md](../PLAN.md) are split into tasks: every task,
the criteria that say when it is done, and its state. The plan itself - the
scope, the requirements and the decisions with their reasons - is in
`PLAN.md`, and nothing of it is repeated here.

Every stage is done, so nothing here is still to build. The criteria stay
in force all the same: what a task decided still holds, and a later change
is checked against it, as [AGENTS.md](../AGENTS.md), "How the work goes",
says. This is no journal of the work: it tells no story of a stage and
keeps no dates.

## Stage 1: the sub-stages

| Sub-stage | State |
|---|---|
| 1.1 The project scaffold, with lint, the type check and the build | done |
| 1.2 The hands-on check of sign-in with a personal and a work Microsoft account | done |
| 1.3 The engineering tooling: the test tools, CI and the commands for the agent | done |
| 1.4 Sign-in: both entries, the session check on the case page and sign-out | done |
| 1.5 The API contract: the spec with its lint, the generated client behind `lib/api` with the check that it is current, and the TanStack Query provider around the case pages | done |
| 1.6 The mock of the API: the starting set, the demo data in the session storage, all eight requests with the answer stream, reset, slow requests and a save that fails, the end of a session in the page, and the contract test | done |
| 1.7 The case page skeleton: the API client of the page, with the mock behind it unless `API_BASE_URL` is set; the header of the case; the layout; a message with "Try again" and "Sign out" for a browser that refuses the session storage | done |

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
- the field of the note has the line of a text field, described in
  `PLAN.md`, "Look".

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

- the Review flow of `PLAN.md` runs in three browsers, inside the one test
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

The look of the chat is described in `PLAN.md`, "Look".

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

- the Chat flow of `PLAN.md` runs in three browsers, inside the one test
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
  "Documentation", and "Look" in `PLAN.md` describes the chat;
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
their parts agree with each other and with "Look" in `PLAN.md`; how a text
reads, how a part goes from one state to the next and how a page scrolls;
the screen sizes of "Screen sizes" there; and accessibility beyond what
the automated checks show - the structure of a page, the names of its
controls, contrast, the focus, what is announced, and text that is made
larger.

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
`README.md`, `PLAN.md`, `AGENTS.md`, `CLAUDE.md` and the three documents in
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
- `/project-review` has read the whole change against `PLAN.md`, this
  document and `AGENTS.md`, and each thing it found is corrected or
  accepted by the owner. The owner starts both commands;
- what is known and stays as it is is named: the limits, and what was not
  checked;
- the change is split into commits, each a small change with a meaning of
  its own, and the owner has agreed to the split.

The pull request, a green run of CI on GitHub and the merge are conditions
of the integration, as `AGENTS.md`, "How the work goes", sets them: the
owner asks for the commits and the push, opens the pull request and merges
it with a merge commit, and the agent commits, pushes and merges nothing on
its own. They are no criteria of the plan of development, and neither
`PLAN.md` nor this document says whether they have happened.
