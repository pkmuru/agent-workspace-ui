# MCP apps

Every MCP app is a page of this one Vite app. An MCP app is a UI an MCP server hands to a chat
(our own chat app, Microsoft 365 Copilot, Claude, VS Code): a tool names it
(`_meta.ui.resourceUri = "ui://staat/<page>"`), and the chat shows it in a sandboxed iframe with
the tool's input and result. The page can call the server's tools through the chat (our chat: only
the tools its app lists and the tools that open it). It never signs in and holds no token.

```
pages/<page>/        one folder = one MCP app = one endpoint, /<page>/
  index.html         its <title> and <meta name="description"> become the resource's name and description
  main.tsx           mountMcpApp({ name, version, Page, loadMock })
  <Page>.tsx         the UI: useAppHost() gives toolInput, toolResult, cancelled, callTool, openLink,
                     displayMode, availableDisplayModes, requestDisplayMode
  <page>Mock.ts      sample data for the page opened on its own (never loaded in a chat)
  <Page>.test.tsx
src/                 what every page shares: mountMcpApp, HostedApp (the connection to the chat),
                     PreviewApp (sample data), AppHostContext (useAppHost, resultText), PageShell (theme)
dev/mcp-server.ts    a local MCP server that offers the pages, for trying them in a real host
apps.config.ts       where the pages are served (publicOrigin), the dev port, the ui:// prefix
mcpAppsManifest.ts   writes dist/mcp-apps.json, the list of pages (dev/mcp-server.ts reads it)
```

Two samples, both opened by a tool without a backend (it calls nothing and hands the page its
arguments):

- `pages/hello`: greets the name `hello_greet` was given, inline. A page that only shows what it
  is opened with, and calls nothing.
- `pages/contacts`: opened by `show_contacts` with what to search for, it fetches the clients
  itself with `contacts_search` (a data tool its app lists), and shows them in the drawer: a short
  list in the conversation, the list beside one client's details in the side panel, with a search
  and "Load more".

Its own data is the page's to fetch: the agent opens the app with a few arguments (an id, an email,
a search), and the page calls the data tools it needs. Those tools stay as they are for the
agent's own lookups, so an app never changes them.

## Add an MCP app

1. Copy `pages/hello` to `pages/<page>` and rename the files. The folder name is the endpoint and
   the URI: `ui://staat/<page>`.
2. Write the page with `useAppHost()`. Opened by a tool without a backend, it reads its
   arguments from `toolInput` and fetches its data with `callTool` (`pages/contacts`); opened by a
   data tool, it parses `toolResult.structuredContent` with a zod schema. Show
   `resultText(result)` for a result with `isError`, and the message of a call that throws (the
   chat refuses a tool the app does not list).
   - `displayMode` is where the host shows the page: `inline` in the conversation, or
     `fullscreen` (our chat: its side panel). Lay the page out for it, and offer a switch with
     `requestDisplayMode` only to a mode in `availableDisplayModes` (`pages/contacts`).
   - No `<form>` submit: a host's sandbox blocks form submission. Act on a button's click or on
     Enter.
3. Put realistic data in the mock, and look at it: `pnpm nx dev staat-mcp-apps`, then
   `http://localhost:5174/<page>/`.
4. The pages build together: `pnpm nx build staat-mcp-apps`. Once deployed, publish the page in
   the App catalog with the tools it calls, give it a tool that opens it, and test it there (see
   "Publish a page").

## How the pages load fast

- **The HTML is about 1 KB.** The MCP server hands the chat only the page's `index.html`. It names
  the scripts, styles and fonts with absolute URLs under `publicOrigin`, and the browser loads
  them from there.
- **What every page needs is shared and cached.** React, Mantine and the MCP Apps runtime are
  chunks of their own (`codeSplitting` in `vite.config.ts`), whose file names don't change when a
  page does. After the first MCP app, the next one downloads only its own code.
- **Nothing runs on a server per request**: the pages are static files.

## How they are served

1. `pnpm nx build staat-mcp-apps` writes `dist/`: `<page>/index.html`, `assets/` (hashed files)
   and `mcp-apps.json`. Build with the origin the files will be served from:
   `MCP_APPS_ORIGIN=https://<apps-host> pnpm nx build staat-mcp-apps`, or
   `python scripts/deploy_azure.py --app staat-mcp-apps -g <rg> -n <app-service> --build`, which
   builds for that App Service's URL.
2. Host `dist/` as static files. The chat shows the HTML in its own sandbox, so the files can be
   served from anywhere the resource's CSP allows; their own origin (for example an App Service of
   their own) keeps their releases and headers independent of the chat app.
3. The endpoint must send:
   - `/assets/*`: `Access-Control-Allow-Origin: *` (a sandboxed page has the origin `null`, and
     module scripts and fonts are loaded with CORS), `Cache-Control: public, max-age=31536000,
     immutable` (the names change with the content), and brotli or gzip.
   - `/<page>/index.html` and `/mcp-apps.json`: `Cache-Control: no-cache`.
   How to set these depends on the App Service's stack (Windows/IIS: a `web.config`; Linux: the
   server that serves the files). That configuration is not in this repo yet.
4. A deploy keeps the files of earlier deploys (`deploy_azure.py` deploys this app without
   `--clean`): an MCP server may still hand out a page's previous HTML for a while.

## What the MCP server does

An MCP server offers each page as a resource and names it on a tool. `dev/mcp-server.ts` does
this for every page of `mcp-apps.json`, in TypeScript:

```jsonc
// GET https://<apps-host>/mcp-apps.json
{ "origin": "https://<apps-host>",
  "pages": [{ "name": "hello", "uri": "ui://staat/hello", "html": "/hello/index.html",
              "title": "Hello", "description": "…" }] }
```

- **Resource** `uri`: `resources/read` answers with the page's HTML, read from
  `origin + html` (and kept, refreshed now and then), as
  `{ uri, mimeType: "text/html;profile=mcp-app", text, _meta: { ui: { csp: { resourceDomains: [origin] } } } }`.
  The CSP goes on the content, in the `resources/read` answer.
- **Tool**: `_meta: { ui: { resourceUri: "ui://staat/hello" } }`, and a result with
  `structuredContent` the page parses. A tool only the page may call (not the model) adds
  `visibility: ["app"]`.

## Publish a page

`staat-mcp` serves the pages of the **App catalog**, which the chat app edits and our API stores,
next to the tool catalog:

1. Deploy this app (see "How they are served").
2. In the chat app's App catalog, add an app: its name (usually the page's folder: the URI is
   `ui://staat/<name>`), a title, the page URL `https://<apps-host>/<page>/index.html` (its host
   must be in the API's `catalog.allowed_hosts`), **Shown**: inline, or drawer for a page that
   needs room, and **Tools the page may call**: the data tools it calls itself. Publish it.
3. Give agents a tool that opens it. Either
   - **Add a tool that opens this app** (beside the app, or "Open an app" on the New tool page): a
     tool without a backend that hands the page its arguments. Add the arguments the page needs
     and say when the agent should use it. Or
   - choose it as the **App** of a data tool whose result it shows (the tool's Response section).

   Publish the tool.
4. **Test** it beside the app: it opens the published page with the arguments you type, in the
   chat's sandbox, and lists the tool calls the page makes. A refused call means the tool is
   missing from step 2's list.

`staat-mcp` then offers the app as a resource, fetching its HTML from the page URL (the CSP allows
that URL's origin), with the tools it may call, and names it on those tools as above. A redeploy of
the pages needs no new publish.

## Test locally

1. **The page alone**, with its sample data and hot reload: `pnpm nx dev staat-mcp-apps`, then
   `http://localhost:5174/<page>/`.
2. **Its tests**: `pnpm nx test staat-mcp-apps`.
3. **In a real host.** Three terminals, from the repository root:

   ```bash
   pnpm nx build staat-mcp-apps && pnpm nx preview staat-mcp-apps   # the built pages, on :5174
   pnpm --filter @staat-app/staat-mcp-apps mcp-server                # the MCP server, on :3001/mcp
   ```

   and the reference host of the MCP Apps project, outside this repo (it needs
   [bun](https://bun.sh), which runs its server):

   ```bash
   git clone https://github.com/modelcontextprotocol/ext-apps.git
   cd ext-apps/examples/basic-host
   npm install
   npm run start                    # http://localhost:8080, connects to http://localhost:3001/mcp
   ```

   Call `hello_greet` or `show_contacts` there (this server answers them as staat-mcp answers a
   tool without a backend, and `contacts_search` from the contacts page's sample clients): the
   page opens in the host's sandbox, and the contacts page searches through the host. After
   changing a page, build again (the MCP server reads the new HTML at the next request).
4. **In our chat**, the whole path: publish the samples with agent-workspace-api's
   `sql/seed_catalog_hello_app.sql` and `sql/seed_catalog_contacts_app.sql` (after
   `seed_catalog_staat.sql`), run staat-mcp with its catalog on and its mock backend
   (`uv run dev/mock_backend.py`), serve the built pages as in 3, and ask the chat to greet someone
   or to search contacts. See the chat app's README, "MCP apps in the chat".
