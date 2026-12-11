# STAAT apps

A pnpm + Nx monorepo: the chat app, the MCP apps, and the code they share.

```
apps/
  staat-command-center-app/   the chat app: React client for a LangGraph Agent Server (README, docs/)
  staat-mcp-apps/             every MCP app (a UI an MCP server hands to a chat), one page each (README)
libs/
  brand/        UBS theme, fonts, brand CSS variables, PostCSS settings      (both apps)
  auth/         Entra ID sign-in with MSAL: sign-in gate, silent tokens   (standalone apps)
  api-client/   apiFetch with a bearer token, ApiError, the retry rule    (standalone apps)
  logging/      createLogger(app): one place to add a sink                (both apps)
scripts/        build_zip.py and deploy_azure.py (--app <name>): Azure App Service zip deploy
```

## Run

Node and pnpm as in `package.json`'s `engines` (`.nvmrc`).

```bash
pnpm install
pnpm dev                                  # the chat app, http://localhost:5173 (needs its config: see its README)
pnpm nx dev staat-mcp-apps                # the MCP apps with sample data, http://localhost:5174/<page>/
```

## Build and test

Nx runs a task in every project that has it, in dependency order, and caches the results.

```bash
pnpm nx run-many -t typecheck test build  # everything
pnpm nx affected -t typecheck test        # only what a change touches (compared with main)
pnpm nx build staat-mcp-apps              # one project's task: pnpm nx <task> <project>
pnpm nx show projects                     # the projects; their tasks are their package.json scripts
```

Each app builds to its own `dist/`. Deploy one with
`python scripts/deploy_azure.py --app <name> -g <resource-group> -n <app-service> --build`.

## Dependencies

Versions used by more than one project are pinned once, in the `catalog:` of
`pnpm-workspace.yaml`; a project names them as `"catalog:"`. pnpm installs no version younger than
15 days and runs no install script it was not allowed to (see the comments there).
