# Instructions for coding agents

React client for a LangGraph Agent Server. What it does and how to run it: `README.md`. How the
code is organised: `docs/architecture.md`. Read a doc only when the task needs it.

## Keep the work small

- Change only what the task needs. Don't refactor, reformat or rename code you were not asked to touch.
- Read only the files the change needs; don't explore the whole repo.
- Before you add, move or rename a file, or import across folders, read "Project structure" in
  `docs/architecture.md`.
- Before you change the chat UI (`src/features/chat/`), read "Rendering long answers" there.
- Don't add a dependency without asking.
- Don't start the app to check a change: it needs an Entra ID sign-in.

## Checks: match them to the change

- Small change in one file: run only the test next to it, if there is one
  (`npx vitest run <file>.test.ts`). No typecheck or build.
- New, moved or renamed files, imports across folders, or a changed export used elsewhere:
  `npm run typecheck` and `npx vitest run src/test/architecture.test.ts`.
- The full `npm test` and `npm run build` only when asked, or before a pull request.
