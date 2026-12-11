# Instructions for coding agents

A pnpm + Nx monorepo. What it holds and how to run it: `README.md`. Read a doc only when the task
needs it.

| Project | Folder | What | Docs |
|---|---|---|---|
| `staat-command-center-app` | `apps/staat-command-center-app` | the chat app: React client for a LangGraph Agent Server | its `README.md`; how its code is organised: its `docs/architecture.md` |
| `staat-mcp-apps` | `apps/staat-mcp-apps` | every MCP app: one Vite multi-page app, one page per app | its `README.md` |
| `brand`, `auth`, `api-client`, `logging` | `libs/<name>` | code the apps share | the description in its `package.json` |

## Keep the work small

- Change only what the task needs. Don't refactor, reformat or rename code you were not asked to touch.
- Read only the files the change needs; don't explore the whole repo.
- In the chat app: before you add, move or rename a file, or import across folders, read "Project
  structure" in its `docs/architecture.md`. Before you change the chat UI (`src/features/chat/`),
  read "Rendering long answers" there.
- Libraries: import one by package name and file (`@staat-app/brand/theme`), never by path. A
  library never imports an app and takes its settings as arguments, not from an app's config.
  Code moves into a library when a second app needs it, not before.
- Don't add a dependency without asking. Versions that more than one project uses are pinned once,
  in the `catalog:` of `pnpm-workspace.yaml` (exact versions, at least 15 days old).
- Don't start the chat app to check a change: it needs an Entra ID sign-in. An MCP app can be
  opened without a host: `pnpm nx dev staat-mcp-apps`, then `http://localhost:5174/<page>/`.

## Checks: match them to the change

Run them from the repository root.

- Small change in one file: run only the test next to it, if there is one
  (`pnpm --filter @staat-app/<project> exec vitest run <path in the project>`). No typecheck or build.
- New, moved or renamed files, imports across folders, or a changed export used elsewhere:
  `pnpm nx typecheck <project>`, and in the chat app
  `pnpm --filter @staat-app/staat-command-center-app exec vitest run src/test/architecture.test.ts`.
- A change in a library: `pnpm nx affected -t typecheck test` (every project that uses it).
- `pnpm nx run-many -t typecheck test build` only when asked, or before a pull request.
