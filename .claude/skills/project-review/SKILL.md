---
name: project-review
description: Review the uncommitted change against PLAN.md, the task criteria in docs/DEVELOPMENT-ARCHIVE.md and AGENTS.md. Reports only, changes nothing.
disable-model-invocation: true
---

Review the change that is not committed yet. This is a review only: do not
edit, format, stage, commit or push anything, even when a fix is obvious.

1. Read `PLAN.md`, `docs/DEVELOPMENT-ARCHIVE.md` and `AGENTS.md` in full.
   They hold the requirements, the criteria of the tasks and the rules;
   this skill does not repeat them.
2. See the whole change: `git status --short`, `git diff HEAD`, and the
   content of every new file that Git does not track yet. Read the code
   around each change, not the changed lines alone.
3. Check the change and report what you found under these headings. Write
   "nothing found" under a heading that has no finding.
   - Plan and rules: what does not follow `PLAN.md`, a criterion of
     `docs/DEVELOPMENT-ARCHIVE.md` or a rule of `AGENTS.md`. Name the
     section, the task or the rule.
   - Architecture: a library used around the module that should hold it, an
     import from one feature into another, a demo-only part inside a screen,
     an abstraction nothing needs yet.
   - Security: a secret or data of a real person in the change, a check
     that happens only in the browser, input that is trusted without a
     check, a new dependency without its line in `docs/DEPENDENCIES.md`.
   - Failure paths: a request without a loading, empty or error state, a
     flag that is set when the operation failed, a state with no way out.
   - Tests: a behaviour that changed and has no test, a test that cannot
     fail, a test that replaces our own module with a stub, a check that was
     weakened or switched off.
   - Documents, by `AGENTS.md`, "Documentation": a fact described in
     detail in two places, a statement that is no longer true, a catalogue
     of automated tests or a retelling of the code, a requirement, decision
     or limit that the change brings and no document holds.
   - Changes nobody asked for: files or lines that are outside the task.
   - Ready to commit: yes or no, and what stands in the way.

For each finding give the file and the line, what is wrong, why it matters,
and how sure you are. Put the findings that block a commit first. Do not
report matters of taste, and do not report what a linter already checks.

End with what you did not check. This skill does not run the checks of the
project: `/project-verify` does. If they were not run after the last change,
say so.
