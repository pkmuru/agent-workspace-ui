# Agent Workspace UI: React client for a LangGraph Agent Server

A React (Vite, Mantine) app for agents served through the **LangGraph Agent Server API**
(the API behind the core team's `/docs` page: Assistants, Threads, Thread Runs, Stateless
Runs; also known as the LangGraph Platform / LangSmith Deployment API), protected with
Microsoft Entra ID (MSAL).

The user first **chooses an agent** (an assistant on the server), then chats with it. Results
render as interactive components, not markdown:

| What the agent does | What the user sees | Agent Server mechanism |
|---|---|---|
| Lists its assistants | Agent chooser (cards with name, description, graph) | `POST /assistants/search` |
| Calls `get_recent_emails` / `get_email` | Outlook-style inbox with reading pane; "Summarise" and "Draft reply" talk back to the agent | Tool calls and tool messages in the thread state, rendered by tool name |
| Needs a person (`select_person`) | People picker searching **our** `/api/people` API | The tool calls `interrupt({type: "user_input", ...})`; the browser resumes with the pick |
| Wants to `send_email` | Compose-style approval card: Send / Edit / Don't send | `HumanInTheLoopMiddleware` interrupt, resumed with `command.resume` |
| Searches the IT knowledge base (helpdesk agent) | Article cards with the best match highlighted | Tool result rendered by tool name |
| Makes a PowerPoint deck or an Excel workbook (catalog tools `documents_create_presentation`, `documents_create_workbook`) | A file card: Download, then open it in PowerPoint or Excel from the browser's downloads | Our API builds and keeps the file (`POST /api/files/presentations` or `/workbooks`) and returns `{"ui": {"type": "file", "id", ...}}`; the card downloads it with our API's token |
| Anything else | Unknown tools show as JSON until they get a renderer | — |

The app talks to three services, each with its own access token:

```
browser ──(token for the agents)──▶ LangGraph Agent Server   chats, runs                     (:2024 locally)
        ├─(token for our API)─────▶ agent-workspace-api      people, projects, tool catalog  (:8000)
        └─(token for the MCP server)▶ staat-mcp              tool catalog: test, /health     (:8001 locally)
```

| Repo | What |
|---|---|
| `agent-workspace-ui` | this app (`apps/staat-command-center-app`, :5173), in a monorepo with the MCP apps and the shared libraries; see the [repository README](../../README.md) |
| `agent-workspace-api` | our own API: people search, projects and the tool catalog, PostgreSQL (:8000) |
| `agent-workspace-agents` | reference Agent Server for local development (:2024) |
| `staat-assist-mcp-poc` | the MCP server (`staat-mcp`) that serves the catalog's tools to agents; only the Tool catalog pages talk to it |

How the code is organised and built: [docs/architecture.md](docs/architecture.md).
Instructions for coding agents: [AGENTS.md](../../AGENTS.md).

## Run locally

There is one auth path: the browser signs in with Microsoft Entra ID (MSAL) and every request
carries an access token; the services validate it. Before the first run:

1. `src/config/auth.config.ts`: fill in `clientId`, `tenantId`, `agentScopes`, `apiScopes` and
   (for testing catalog tools) `mcpScopes`,
   and register `http://localhost:5173/redirect.html` as a SPA redirect URI (see below). Until
   then the app shows a configuration error.
2. Start the Agent Server (`agent-workspace-agents`, :2024) and our API (`agent-workspace-api`,
   :8000); see their READMEs. Without our API the app still runs: the sidebar says projects are
   unavailable and the people picker shows an error.
3. For the Tool catalog's Test panel and its "live on the MCP server" line, start the MCP server
   (`staat-assist-mcp-poc`) with `catalog.enabled: true`. Its default port is 8000 like our API's,
   so run it on 8001 locally (`STAAT_MCP__SERVER__PORT=8001`), which is `mcpServerUrl`'s default.

From the repository root (pnpm and Node as in `package.json`'s `engines`):

```bash
pnpm install && pnpm dev        # http://localhost:5173
```

The app sends you to Microsoft sign-in by itself (there is no sign-in button; a failed or
cancelled sign-in shows the error and **Try again**). Pick **Workspace assistant** or
**IT helpdesk** and try the suggestions.

Debugging:

- **Reasoning and tool calls.** Each answer starts with one collapsed line: "Working on your
  request…" while the agent runs, then "Reasoning and tool calls · 8s" (the time is known only
  for runs watched in the page). Expanding it lists the steps: the model's reasoning, when the
  model sends any, and each tool call with its status. A tool step opens the raw call like
  LangChain's Agent Chat UI: tool name, call id, arguments as a table, the result (long text
  collapsed, with the HITL edit note if any) and, while the agent waits, the interrupt id and
  payload, each with a copy button. What is meant for the user (approval and input widgets, the
  tool's own view such as the inbox, errors) is never in the group: it is always shown in the
  conversation. A tool without its own view appears only in the group.
- **Event inspector** (activity icon at the foot of the sidebar, enabled by `debugTools` in `api.config.ts`):
  raw run stream events and requests, filterable, copyable.

## Configuration (no environment variables)

All settings are TypeScript files in `src/config/`:

| File | What it holds |
|---|---|
| `auth.config.ts` | MSAL `clientId`, `tenantId`, `agentScopes` (Agent Server), `apiScopes` (our API), `mcpScopes` (the MCP server, for catalog tests; empty = no token, only for an MCP server without auth), `redirectUri` |
| `api.config.ts` | `agentServerUrl`, `apiBaseUrl` (our API), `mcpServerUrl` (the MCP server: `POST /catalog/test`, `GET /health`, and `/mcp` for the chat's MCP apps; empty = the catalog pages work without testing and without the "live" check, and the chat shows no apps), `mcpServerKey` (the agent's name for the MCP server, default `staat`: the agent calls its tool `hello_greet` `staat_hello_greet`; see "MCP apps in the chat"), `catalog.liveWaitSeconds` (how long to watch the MCP server after a publish, default 30), which assistants to offer (`include` / `exclude` by assistant id or graph id), `m365Agents` (`enabled`, and `relayAssistant`: the assistant that relays chats to Microsoft 365 agents; see My Agents), thread list size, `debugTools` (event inspector) |
| `agents.config.ts` | Logo (optional), colour and starter prompts per graph id or assistant id. Names and descriptions come from the server. |

Look and feel is shared with the MCP apps, in the `brand` library (`libs/brand/src/`): the UBS
colours (red accent, warm greys, near-black primary) are all in `theme.ts`; the fonts
("Frutiger" for text, "Noto Mono" for code) are declared in `brand.css`. The font files in
`libs/brand/src/fonts/` are stand-ins until the licensed files are dropped in under the same
names (see its `README.md`). This app's own brand files live in `src/assets/` and are bundled by
Vite: the app logo (`logo.svg`) and the agent logo (`agent.svg`) are placeholders too: overwrite
them with the real SVGs, keeping the file names (convert any text in the SVG to outlines).

To use the real services, set `agentServerUrl` to the core team's server and `apiBaseUrl` to
the deployed API. A wrong or missing value shows a configuration error screen instead of the app.

### Entra ID

App registration of this app (SPA):

- **Redirect URI** must be the **redirect bridge page**, platform *Single-page application*:
  `http://localhost:5173/redirect.html` (and the deployed equivalent). MSAL v5 requires this
  page (`redirect.html`, which calls `broadcastResponseToMainFrame()`); every flow, including
  silent token renewal, returns through it. Don't serve it with a `Cross-Origin-Opener-Policy` header.
- **API permissions**: the delegated scope of the Agent Server's API, of our API **and** of the
  MCP server (`api://<mcp-client-id>/access_as_user`, the scope its `auth.required_scopes`
  names), with consent. Without the MCP permission everything works except the Test panel, which
  says so.

**A token per service.** An Entra access token is issued for one API (its audience), and our
API refuses a token meant for the Agent Server. So:

- `agentScopes` is the Agent Server's scope, `apiScopes` our API's and `mcpScopes` the MCP
  server's. Leave `apiScopes` empty only if our API is configured to accept the Agent Server's
  audience.
- Sign-in asks for the agent token and, in the same step, consent for our API and the MCP
  server (`extraScopesToConsent`). Tokens are then fetched silently per request
  (`acquireTokenSilent`), so long sessions survive token expiry.
- If the agent token needs interaction (consent, MFA), the app redirects to Entra ID. If our
  API's token does, the app does **not** redirect: projects and people search show an error and
  the chat keeps working. The same for the MCP server's token: the Test panel explains it.
  Signing out and in again asks for the consent.

**Who may edit and test the catalog** is decided by lists of GPNs, one in each service
(the user's GPN is a token claim, `user_gpn` by default).

- Our API: everyone signed in can read the catalog; editing, publishing and deleting need the
  user's GPN in the API's `catalog.admin_users`. `GET /api/catalog/access` answers
  `{canEdit, reason}`; without edit rights the pages are read-only and say why in the API's
  words. A refused change shows the API's 403 text as it is.
- The MCP server: `POST /catalog/test` needs the GPN in the MCP server's own
  `catalog.admin_users`, a list configured on the MCP server separately from the API's. The Test
  panel shows its 403 message as it is.

### What the services must allow

All three must allow our origin in **CORS** with the `Authorization` and `Content-Type` headers
(the MCP server: `server.cors_origins`; without it the catalog pages say the MCP server is not
reachable).
The Agent Server must also allow `Accept` and `Last-Event-ID`, and must **expose
`Content-Location`** (the SDK reads the run id from it). Streams must not be buffered by a proxy
(e.g. `X-Accel-Buffering: no` behind nginx). See `langgraph.json` → `http.cors` in
`agent-workspace-agents` and `CORS_ORIGINS` in `agent-workspace-api`.

## Using the app

- **Sidebar** (Copilot-style, full height): the app name, with a button that hides the sidebar on
  wider screens (a narrow rail brings it back); the main places (**New chat**, **My Agents**,
  **Tool catalog**, **App catalog**, **Skills**, **Agent prompts**); Projects with their newest five chats nested; Recent (chats in no project); and at
  the foot the signed-in user (Sign out), the event inspector and the light/dark switch. Each chat
  shows its agent and is flagged when it waits for the user. On phones a top bar with a menu
  button opens the sidebar as a drawer.
- **Chat window**: a chat stays open until it is closed. It covers the page, or sits beside it:
  going to another place in the sidebar docks it at the side, and the buttons at its top right
  minimise it, expand it and close it (on phones a docked chat is a bar under the page). The
  answer keeps streaming all the while, also when another chat is opened or the window is closed:
  the chat's row says "answering" until it is done. A reload or closing the tab stops it.
- **HTML documents**: when an agent writes a whole HTML page, the answer shows a card with its
  title and first lines ("Writing…" while it streams). The card opens the page beside the chat
  (over it on a narrow screen; a docked chat expands for it), with **Preview** / **Code**, copy,
  download as `.html`, and a button that gives it the whole width. Drag the line between the
  chat and the page to share the width differently; it is kept, and a double-click resets it. The page shows as written but
  runs no script and loads nothing from the web (images must be `data:` URLs); its web links
  open in a new tab.
- **Projects**: each chat's "⋯" menu (**Move to project ▸**, **Remove from project**, delete), the
  project page, and the create / rename / delete dialogs.
- **Skills**: see [Skills](#skills) below.
- While the agent waits for the user (picker or approval), the composer is locked: the pending
  interrupt has to be answered (or cancelled) before the next message.
- **"/" menu**: typing `/` at the start of the message or after a space (or the `/` button in the
  composer) opens a menu above the message box, with tabs:
  - **Skills** (only for agents with a `skillsAgentId`): the agent's published skills. A skill
    belongs to the conversation: its chip stays for every following message, and the change is
    sent once, with the next message, as `skill_selection`. A new chat shows the agent's defaults
    as faint chips; after an answer the chips show the revisions the agent pinned, with a dot and
    **Update to vN** when a newer one is published. Choosing a skill makes it available; the
    model still decides whether to use it.
  - **Contacts** (every agent): people from the directory. The person's name goes into the text
    and the message carries a reference to them (`additional_kwargs.references`), shown as a chip
    under the message in the transcript.

  ↑ ↓ choose, Enter adds (or removes an added skill), Tab switches tabs, Esc closes.
- **"@" chooser**: typing `@` at the start of the message or after a space (or the `@` button)
  opens a dialog with the user's Microsoft 365 agents (only when the relay assistant is set; see
  [My Agents](#my-agents)): a search box, and for each agent its icon, name, maker and
  description, with two buttons:
  - **Ask here** (Enter, or a click on the row): only the message being written goes to that
    agent, in this chat. A "To «agent»" chip shows it in the message box, and a "To «agent»" label
    above the message in the transcript; its answer comes back in this chat. The next message
    without `@` goes to the chat's own agent again. Possible only in a chat with the relay
    assistant (it has `ask`), and with **one Microsoft 365 agent per chat**: once a chat has one
    (it was opened with it, or asked it here), only that one can be asked here. The first such
    message adds the `m365-agent` skill to the conversation's skills.
  - **New chat** (Shift+Enter): a new chat with that agent, as its card on My Agents opens, with
    the text typed so far (without the `@`) in its message box, ready to send. It is the only
    choice for any other agent.

  Esc closes the dialog and leaves the `@` in the text.

## My Agents

**My Agents** in the sidebar lists the STAAT agents (ours) and the user's Microsoft 365 (Copilot)
agents, with tabs All / STAAT Agents / Microsoft 365 and a search. Each card shows the agent's logo,
name, who built it and description. **Ask a question** on the card starts a new chat with that
agent; the rest of the card isn't a button.

- **Microsoft 365 agents** come from our API (`GET /api/m365-agents`, through Work IQ). Work IQ can
  take a minute, so the app asks once at start, keeps the list for 10 minutes and never retries on
  its own: the section shows its own loading note, **Try again** after an error, and **Refresh**.
  Work IQ gives no icons: Microsoft 365 Copilot shows its logo (`src/assets/microsoft-copilot.svg`),
  the others the outline Copilot logo (`src/assets/copilot-bw.svg`).
- **A chat with one** runs on the relay assistant (`m365Agents.relayAssistant` in `api.config.ts`):
  a ReAct agent with Work IQ's `ask` tool, which passes every message word for word to the chosen
  agent. No agent code is needed; what it does is in `docs/skills/m365-agent/`:
  - `SKILL.md`: publish it on the Skills page as `m365-agent`, with the tool `ask` (the name the
    relay's model sees). The chat pins it with its first message (`skill_selection`).
  - `system-prompt.md`: add it to the relay's prompt, at the end of its template on the Prompts
    page or in its own fixed prompt. It is plain text, and it applies only to messages that start
    with the line below, so it can go in every conversation's prompt.

  The app puts a line first in every message, which the model reads and the transcript hides:
  `<m365_agent id="<Work IQ agent id>" name="…" time_zone="Europe/Zurich"/>` (`name` is left out
  while it isn't known yet). The model passes `id` as `agentId` and the `conversationId` of its
  last `ask` result, so the agent remembers the conversation. A new thread's metadata gets
  `m365_agent_id` and `m365_agent_name` (the sidebar shows that name), and the run goes on when the
  user leaves (`onDisconnect: "continue"`). The chat has no "/" menu and no skill chips; while it
  waits it says "Asking «agent»…" with the time so far. The URL is
  `?agent=<relay>&m365=<Work IQ agent id>`.
- **One message to an agent**, from any chat with the relay assistant: the "@" chooser (see [Using
  the app](#using-the-app)), one agent per chat. That message alone gets the line; the thread's
  metadata doesn't change.
- Until `relayAssistant` is set, the cards say "Chat coming soon". When the relay only relays, add it
  to `assistants.exclude`: the agent choosers stop offering it, and Microsoft 365 chats still use it.
  `m365Agents.enabled: false` hides Microsoft 365 from the page.

## Tool catalog

Developers who define tools for the agents use the **Tool catalog** entry at the top of the
sidebar. It appears once `GET /api/catalog/access` answers; for users who may not edit, every page
is readable and testable, and the edit controls are disabled with the API's reason.

Every page has its own URL (`?catalog=tools|backends`, then `&name=`, `&tab=changes|history`,
`&section=`, `&panel=test`, `&new=<starter>`), so a link can be shared and a reload keeps the
place.

- **Header strip**: "MCP server: serving catalog <version>, N tools", whether that is current
  (compared with `GET /api/catalog/published`), and which published tools it does not get and why
  (the API leaves out a tool whose backend is unpublished or turned off), or "not reachable" with
  the URL and the CORS hint.
- **Lists** (Tools, Backends): search, filters (state; for tools backend and group, all in the
  URL), sortable columns, state badge (Draft / Published / Changed), who and when (the name the
  API recorded, else the object id). A click on a row opens the **preview drawer** beside the
  list (`preview=<name>` in the URL): state, who and when, checks, what the agent sees and the
  test (for a backend: its tools and the request it gets), with Edit, Test, Duplicate and
  History. It does not block the list: another row replaces it, Escape closes it. Row actions:
  edit, test (in the preview), duplicate. An empty catalog shows the three steps (add a backend,
  add a tool, test and publish) with the first button.
- **New**: always from a complete example (REST GET by id, REST POST with a JSON body, SSE text
  stream, or a copy of an existing tool; for backends one starter per sign-in mode). **Open an
  app** starts a tool without a backend that opens the chosen app (see "App catalog").
- **Import from OpenAPI** (New tool): paste or upload an OpenAPI 3 spec (JSON or YAML). The page
  lists all its endpoints by tag, with a search; choosing one shows the tool it becomes (our API
  reads and converts the spec, and stores nothing). Create draft saves that one tool. Its backend
  can be any name and set later in the editor; the spec's server and sign-in are shown as hints.
- **Tool editor**: sections Basics, Arguments (property list or raw JSON Schema; keywords the list
  does not show are kept), Call (method, path, mode, SSE options, query/body/headers templates;
  argument chips insert `${args.x}` or `{x}` at the cursor), Response (the App that shows the
  result, select, error rules) and
  JSON (the whole draft, two-way; invalid JSON never reaches the form). Beside it: **Checks**
  (live, each jumps to its field; the server's publish problems join them), **What the agent sees**
  and the **Test** panel.
- **Sections** (Basics, under Description): **Use when**, **Not for**, **Prerequisites** and
  **Returns**, each optional, one case per line ("Insert a tool name…" puts another tool's name at
  the cursor in Not for and Prerequisites). Our API joins them to the description under fixed
  headings; that text is what the MCP server lists and the agent reads, and it may have at most
  1,024 characters. "What the agent sees" shows the API's text and its length for the draft as you
  type, and what the API would refuse on publish joins the Checks.
- **Classification** (Basics): **Action type**, needed to publish: READ (only reads), PREPARE
  (makes something that has no effect until a person acts, such as a draft) or ACT (has an effect
  outside the conversation). It decides the Read-only hint. **Sensitivity** is one of the labels
  our API is configured with (`catalog.sensitivity_levels`). Neither is shown to the agent in the
  tool's description; the agents' prompt and the register use them. The tools list shows the
  action type, and **Register** (next to New tool) downloads every published tool and skill with
  these fields as YAML or JSON, for review.
- **A tool without a backend** (Backend: **None**) calls nothing: the MCP server answers it with
  its arguments, and the host shows them in its **App**, which it needs. Choosing None empties the
  Call and Response fields. The agent calls such a tool when the user should see the app; the app
  fetches what it shows itself (see "App catalog").
- **Test**: a form from `input_schema` (pre-filled from the last values for that tool, kept in
  `localStorage`, else defaults and examples; a pre-filled value follows the schema while you have
  not changed it, each argument's `examples` are offered as chips, and "Reset to examples" brings
  the schema's values back), draft (with unsaved edits) or published (our API prepares the tool
  for the MCP server at each run, so the test runs what an agent would get), the exact
  **request preview** (the MCP server's template rules), Run
  (Ctrl/Cmd+Enter), the result or the error with what to do next, the trace (request, status,
  response or SSE events, request id), "Copy as curl" (secrets stay redacted) and **Try select**
  (JMESPath on the received response, in the browser, with "Use this"). A tool that names an app
  offers **Show in the app** after a run: the published app opens below with the run's arguments
  and result, as in the chat. A tool without a backend makes no request: **Open the app** opens it
  with the arguments at once.
- **Backend editor**: the same pattern; checks for the URL, scopes, and that `api_key_ref` is the
  NAME of a secret on the MCP server, never the key; the tools that use it.
- **Saving and publishing**: Save draft (Ctrl/Cmd+S), an "Unsaved changes" badge and a warning
  before leaving, Publish (saves first), Unpublish, Delete (says what stops working), Duplicate.
  **Changes** diffs the draft against what is published; **History** lists revisions, diffs one
  against the draft and restores it into the draft. After a publish the editor watches the MCP
  server's `/health` until it serves the new version: "Live on the MCP server".

## App catalog

The **App catalog** entry (under Tool catalog, with the same rights) lists the MCP apps: pages of
`apps/staat-mcp-apps` that hosts showing MCP apps (Microsoft 365 Copilot, Claude, …) open with a
tool's result. It is the same list, preview, editor, history and publish as the Tool catalog
(`?catalog=apps`). An app has a name (the MCP server offers it as `ui://staat/<name>`), a title,
an optional description, the URL of the deployed page (its host must be in the API's
`catalog.allowed_hosts`), **Shown** (where the chat shows it at first: inline, or in the drawer)
**Tools the page may call** (the tools it fetches its data with, through the chat; see below) and
Enabled. Beside the editor: its checks, the tools that use it (with **Add a tool that opens this
app**), the **Test** and **How a host sees it** (the resource and its content security policy). A
tool names its app in its Response section; our API refuses to publish a tool whose app is not
published, an app that lists a tool that is not, and to unpublish or delete an app a tool uses.

An app is opened only by a tool that names it. Two kinds:

- **A data tool with an app**: a tool with a backend whose result the app shows.
- **A tool that opens the app** (no backend): it calls nothing, and the app gets its arguments,
  such as a contact's email, and fetches what it shows by calling the tools it may call. The data
  tools stay as they are, for the agent's own lookups and for other apps, so adding an app changes
  no existing tool. `show_contacts` and the contacts app are the sample
  (agent-workspace-api's `sql/seed_catalog_contacts_app.sql`).

**Test** opens the published app with arguments typed as JSON (pre-filled from the examples of the
first tool that opens it), as a tool without a backend would, in the chat's own sandbox and without
the agent: inline or as in the side panel, with the page's tool calls listed (allowed, refused or
failed, and how long they took). An unpublished app cannot be tested: the MCP server offers only
published apps, and a draft differs from what the test shows.

## MCP apps in the chat

When a tool the agent called has an app, the chat shows the result in it, as hosts such as Claude
do (`src/features/mcp-apps/`):

- **Where.** Inline, in the tool call's box in the conversation; or in the drawer: the side panel
  that HTML previews use, beside the conversation (over it on a narrow screen). The app's
  **Shown** setting decides where it goes first. A drawer app opens there by itself when its call
  finishes while the chat is open; in a conversation opened later it waits for a click. People
  move it either way ("Open in the side panel", "Show it here"), and the page can ask too (the
  MCP Apps display modes: inline or fullscreen).
- **How.** The chat lists the MCP server's tools once, as the user (the MCP token, `mcpServerUrl`),
  to know which have an app. The agent names each tool with its name for the MCP server first
  (langchain-mcp-adapters' `tool_name_prefix`): it calls `hello_greet` `staat_hello_greet`.
  `mcpServerKey` is that name, so a call matches exactly one MCP tool. The chat reads
  the app's page from the MCP server and runs it in a sandboxed iframe with an origin of its own
  (no access to the chat, its storage or the sign-in), under the CSP the resource asks for. It
  hands the page the call's arguments and result as the agent streamed them.
- **The page's tool calls** go to the MCP server as the user, not through the agent, so the agent
  never asks for approval. A page may therefore call only the tools its app lists (**Tools the
  page may call**, which the MCP server sends with the page as `_meta["staat/tools"]`) and the
  tools that open it; the chat refuses any other.
- **Needs.** `mcpServerUrl` and `mcpScopes` set, `mcpServerKey` matching the agent, and the
  chat's origin in the MCP server's `server.cors_origins`. Without them, or when the MCP server
  cannot be reached, tool calls show as before. The MCP client loads with the first tool call of a
  chat (to list the tools), not with the chat's first page.

## Skills

A skill is a set of instructions an agent loads when it needs them: a name, a description of when
to use it, the instructions (SKILL.md, in markdown) and optional supporting text files. Admins
write a draft in **Skills** (sidebar) and publish it as a numbered revision; agents fetch
published revisions from our API (`/api/skills`). Edit rights are the tool catalog's: without
them every page is readable and the edit controls show the API's reason.

Every page has its own URL (`?skills`, `?skills=agents`, then `&name=`, `&file=`,
`&tab=edit|changes|history`, `&refs=`, `&rev=`), so a link can be shared and a reload keeps the
place.

- **List**: search (name and description), state and **Uses tool** filters, sortable Name and
  Updated columns, the published revision, the linked tools and the agents that have the skill as
  a default. A row opens the skill to read. **Deleted (n)** lists deleted skills that were
  published once; a row opens the skill's History, to restore a revision.
- **New skill**: a name (checked as you type; it cannot change later), from the template or a
  copy of an existing skill. It never overwrites a skill that exists, and opens in the editor.
  The template has the headings When to use, Prerequisites, Steps, Rules, Tools and Output. A
  skill's description is the only text an agent chooses it by, so Checks hints when it does not
  say when to use the skill.
- **Overview** (a skill's page, to read): the description, the linked tools, the agents that have
  it as a default and the instructions rendered; beside them the files (a click shows one) and
  **What the agent sees** and the **Classification** (a skill has none of its own: it is the
  highest action type and sensitivity of its linked tools, as our API works it out). When the
  draft differs from what is published it shows the draft, with
  a **Draft | Published vN** switch. **Edit** opens the editor; **Publish…** is there when the
  draft is not published, **Save draft** when edits are not saved. Without edit rights there are
  no actions.
- **Editor** (**Edit**; **Done** goes back to the Overview and keeps unsaved edits): the files
  column (SKILL.md, then the supporting files by folder; add, upload text files, rename, delete;
  a dot marks unsaved ones), SKILL.md (description with its counter,
  instructions in a markdown editor with Write / Split / Preview) and beside it **Checks** (what
  blocks publishing, plus hints such as a linked file that is missing; each jumps to its place)
  and **What the agent sees** (the catalogue line, the linked tools, the assembled SKILL.md, and
  their sizes in tokens, counted with OpenAI's tokenizer: the catalogue line is in every
  conversation, SKILL.md and the files only when the agent loads them).
- **References** (the button under Description, or Ctrl/Cmd+K): a drawer with the tool catalog's
  tools, the other skills and this skill's files. **Insert** puts one at the cursor (a tool is
  linked too); the editor stays usable while it is open. Typing `/` at the start of a line or
  after a space offers the same lists at the cursor.
- **Saving and publishing**: Save draft (Ctrl/Cmd+S), a warning before leaving with unsaved
  changes, Publish (saves first; says what changes, which agents have it by default and which
  revision new conversations get), Duplicate, Unpublish, Delete (revisions stay, so running
  conversations keep working). **Changes** diffs the draft against what is published;
  **History** lists revisions (Live on the published one), diffs one against the draft or the
  previous revision, renders it, and restores it into the draft, also for a deleted skill.
- **Agent defaults**: per agent id, the skills new conversations start with, in order (← / →).
  Rows come from the API plus every `skillsAgentId` in `src/config/agents.config.ts`; **Add agent
  ID** adds one by hand. A skill that is not published is marked and left out until it is.

A skill lists the tools it uses (**Tools**, under Description), by the names the agent sees: a
catalog tool (`contacts_search`) or one of the MCP server's own tools (**Add a tool by name**).
The list is informational: the API checks only the names' format, not the tool catalog, and the
agent still gets its tools as before. Checks hint at a linked tool that is not published or is
disabled, and at a catalog tool the instructions mention but don't link. The link shows both
ways: the skills list has a Tools column and filter, and a tool in the catalog shows **Used by
skills**, also in the warning before it is unpublished or deleted.

In a chat, the **Skills** tab of the "/" menu (see [Using the app](#using-the-app)) lets the user
choose the conversation's skills. It needs an agent whose server has the skills middleware, with
its id set as `skillsAgentId` in `src/config/agents.config.ts`.

## Agent prompts

The part of an agent's system prompt that is about its tools and skills is not written by hand.
The agent asks our API for it (`GET /api/prompts/published?agentId=…`), and the API writes it at
that moment from a template and from what is published: so a tool or skill that is published is
in every agent's prompt at once, and the wording can change without a release. An agent's own
published template writes its prompt; without one the template named `default` does; without
that, the API's built-in one. Edit rights are the tool catalog's.

Every page has its own URL (`?prompts`, then `&name=<agent id>`, `&tab=changes|history`,
`&rev=`).

- **List** (**Agent prompts** in the sidebar): `default` and every agent (by the id it sends to
  our API, `skillsAgentId`), which template writes its prompt now, and its own template's state.
  **Another agent ID** opens the template of an agent that is not deployed here.
- **Template**: the template (Jinja) beside **What the agent gets**, the text our API writes from
  it on the tools and skills as they are published now, with its length; for `default` you choose
  the agent it is written for. A name the template misspells is an error shown there, not an
  empty place in a prompt, and such a template cannot be published. **What a template may use**
  lists the fields; a click inserts one at the cursor. An agent without a template opens on the
  one that writes its prompt now; Save draft gives it its own.
- **Saving and publishing**: Save draft (Ctrl/Cmd+S), a warning before leaving with unsaved
  changes, Publish (saves first; the agent gets the new text from its next request), Unpublish and
  Delete (the next template in the order takes over). **Changes** diffs the draft against what is
  published; **History** lists revisions, diffs one against the draft and restores it.
