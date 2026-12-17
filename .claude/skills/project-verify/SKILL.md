---
name: project-verify
description: Run the checks of this project and report the result of each one. Changes nothing.
disable-model-invocation: true
---

Run the checks of this project and report what passed and what failed.
Change nothing: no fix, no formatting, no staging, no commit, no push.

1. Read "Done means" in `AGENTS.md`. It says what the checks are and what
   counts as passing. Do not work from a list you remember.
2. Open `package.json` and take the steps of the `check` script. Run each
   step as a command of its own, in that order. Go on after a failure, so
   one failed check does not hide the others. Skip a check only when it
   cannot say anything after an earlier failure, and say that you skipped it.
3. Run `npm audit` as well. CI runs it, and a finding there fails CI.
4. Run the secret scan of CI as well:
   `gitleaks git --redact --no-banner --config .gitleaks.toml .`, with the
   gitleaks that `git config guard.gitleaks` names, or else the one on
   `PATH`. If there is none, do not install it: report it and name
   `README.md`, "Getting started".
5. If the end-to-end tests cannot start because the Playwright browsers are
   missing, do not install them on your own. Report it and name the command
   from `README.md`.

Report in this form:

- A table with one row for each check: the command, passed or failed, and
  the numbers the tool printed - tests passed, browsers, files checked.
- For each failure: the file and the line, and the message as the tool
  printed it. Do not guess the cause when the output does not show it.
- What was not run, and why.

Say "all checks pass" only when every check ran and passed. These checks
run on this computer; whether CI is green on GitHub is a separate fact, so
do not claim it from a local run.
