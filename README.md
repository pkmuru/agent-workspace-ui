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
| Anything else | Unknown tools show as JSON until they get a renderer | — |

The app talks to three services, each with its own access token:

```
browser ──(token for the agents)──▶ LangGraph Agent Server   chats, runs                     (:2024 locally)
        ├─(token for our API)─────▶ agent-workspace-api      people, projects, tool catalog  (:8000)
        └─(token for the MCP server)▶ staat-mcp              tool catalog: test, /health     (:8001 locally)
```

| Repo | What |
|---|---|
| `agent-workspace-ui` | this app (:5173) |
| `agent-workspace-api` | our own API: people search, projects and the tool catalog, PostgreSQL (:8000) |
| `agent-workspace-agents` | reference Agent Server for local development (:2024) |
| `staat-assist-mcp-poc` | the MCP server (`staat-mcp`) that serves the catalog's tools to agents; only the Tool catalog pages talk to it |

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

```bash
npm install && npm run dev      # http://localhost:5173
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
| `api.config.ts` | `agentServerUrl`, `apiBaseUrl` (our API), `mcpServerUrl` (the MCP server: `POST /catalog/test`, `GET /health`; empty = the catalog pages work without testing and without the "live" check), `catalog.liveWaitSeconds` (how long to watch the MCP server after a publish, default 30), which assistants to offer (`include` / `exclude` by assistant id or graph id), thread list size, `debugTools` (event inspector) |
| `agents.config.ts` | Logo (optional), colour and starter prompts per graph id or assistant id. Names and descriptions come from the server. |

Look and feel: the UBS colours (red accent, warm greys, near-black primary) are all in
`src/theme.ts`; the fonts ("Frutiger" for text, "Noto Mono" for code) are declared in
`src/brand/brand.css`.
Brand files live in `src/assets/` and are bundled by Vite. The font files in
`src/assets/fonts/` are stand-ins until the licensed files are dropped in under the same
names (see `src/assets/fonts/README.md`). The app logo (`logo.svg`) and the agent logo
(`agent.svg`) are placeholders too: overwrite them with the real SVGs, keeping the file names
(convert any text in the SVG to outlines).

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

## How the client is built

- `src/agent/useAgentChat.ts`: wraps `useStream` from `@langchain/langgraph-sdk/react`
  (streaming, thread state, interrupts) and owns the answer/resume rules. It folds tool results
  into their calls (`agent/transcript.ts`) and classifies interrupts (`agent/interrupts.ts`).
  It uses the classic run endpoints (`/threads/{id}/runs/stream`), which every Agent Server version
  has, including the one in the core team's screenshot.
- `src/agent/client.ts`: the LangGraph SDK `Client` with a per-request MSAL token
  (`onRequest`) and a tap that copies run stream events into the inspector.
- `src/api/`: calls to our own API (`http.ts`, `people.ts`, `projects.ts`), validated with the
  zod schemas in `src/schemas`.
- Server data outside the chat stream (assistants, threads, projects, people search) is loaded
  with TanStack Query (`@tanstack/react-query`; client and retry rules in `api/queryClient.ts`).
  The hooks wrap `useQuery`/`useMutation`, so components never see the cache keys. After a
  change, invalidate the list instead of refetching by hand (`threads.refresh()`). Chat
  streaming stays with `useStream`.
- `src/agents/`: the chooser (`AgentPicker`), assistants and threads hooks.
- `src/sidebar/` and `src/projects/`: the Copilot-style sidebar, full height: the app name (with
  a button that hides the sidebar on wider screens; a narrow rail brings it back), the main places
  (**New chat**, **Tool catalog**, **Skills**), Projects with their newest five chats nested,
  Recent (chats in no project), and at the foot the signed-in user (Sign out), the event
  inspector and the light/dark switch. On phones a top bar with a menu button opens it as a
  drawer. **Skills** (`src/skills/SkillsPage.tsx`, `?skills`) is a placeholder until the API
  has skills. Also here: each chat's "⋯" menu (**Move to
  project ▸**, **Remove from project**, delete), the project page, and the create / rename /
  delete dialogs. `useProjects` updates moves and deletes at once and reloads from the server
  if it refuses. Chats in projects are fetched by id (`/threads/search` with `ids`), since they
  can be older than the Recent page.
- `src/tools/registry.tsx`: **tool name → UI**. To add a renderer for a tool, add an entry
  with `renderResult`. For a tool that asks the user, add `input.render` (calls `respond(result)`).
  To customise an approval, add `renderApproval`. What a tool shows the user is rendered by
  `chat/ToolOutput.tsx`; its step in the "Reasoning and tool calls" group by
  `chat/ActivityGroup.tsx`, whose details (`chat/ToolCallDetails.tsx`) hold the raw call. Tools
  without an entry appear only in the group, named from the tool name (`search_drs` → "Search Drs").
- URL: `?agent=<assistant id>&thread=<thread id>`; `?project=<id>` is a project page and
  `?agent=…&project=<id>` a new chat that is filed in that project once the server creates it;
  `?catalog=…` is the tool catalog and `?skills` the Skills page (`useRoute.ts`).
  Conversations live on the Agent Server (`/threads/search`, newest first); the sidebar shows
  each thread's agent and flags threads waiting for the user. Which chat is in which project
  lives in our API.
- While the agent waits for the user (picker or approval), the composer is locked: the pending
  interrupt has to be answered (or cancelled) before the next message.

What the agents must do for this UI (interrupt payloads, approvals, tool result shapes) is the
"Agent checklist" in `agent-workspace-agents`.

## Tool catalog

Developers who define tools for the agents use the **Tool catalog** entry at the top of the
sidebar. It appears once `GET /api/catalog/access` answers; for users who may not edit, every page
is readable and testable, and the edit controls are disabled with the API's reason. The pages
(`src/catalog/`, loaded only when opened) talk to our API (`src/api/catalog.ts`) and to the MCP
server (`src/api/mcp.ts`), with the zod schemas in `src/schemas/catalog.ts`.

Every page has its own URL (`?catalog=tools|backends`, then `&name=`, `&tab=changes|history`,
`&section=`, `&panel=test`, `&new=<starter>`; see `catalog/catalogRoute.ts`), so a link can be
shared and a reload keeps the place.

- **Header strip**: "MCP server: serving catalog <version>, N tools", whether that is current
  (compared with `GET /api/catalog/published`), and which published tools it does not get and why
  (the API leaves out a tool whose backend is unpublished or turned off), or "not reachable" with
  the URL and the CORS hint.
- **Lists** (Tools, Backends): search, filters (state; for tools backend and group, all in the
  URL), sortable columns, state badge (Draft / Published / Changed), who and when (the name the
  API recorded, else the object id). Row actions: open, test, duplicate. An empty catalog shows
  the three steps (add a backend, add a tool, test and publish) with the first button.
- **New**: always from a complete example (REST GET by id, REST POST with a JSON body, SSE text
  stream, or a copy of an existing tool; for backends one starter per sign-in mode).
- **Tool editor**: sections Basics, Arguments (property list or raw JSON Schema; keywords the list
  does not show are kept), Call (method, path, mode, SSE options, query/body/headers templates;
  argument chips insert `${args.x}` or `{x}` at the cursor), Response (select, error rules) and
  JSON (the whole draft, two-way; invalid JSON never reaches the form). Beside it: **Checks**
  (live, each jumps to its field; the server's publish problems join them), **What the agent sees**
  and the **Test** panel.
- **Test**: a form from `input_schema` (pre-filled from the last values for that tool, kept in
  `localStorage`, else defaults and examples; a pre-filled value follows the schema while you have
  not changed it, each argument's `examples` are offered as chips, and "Reset to examples" brings
  the schema's values back), draft (with unsaved edits) or published, the exact
  **request preview** (`catalog/template.ts`, the MCP server's template rules), Run
  (Ctrl/Cmd+Enter), the result or the error with what to do next, the trace (request, status,
  response or SSE events, request id), "Copy as curl" (secrets stay redacted) and **Try select**
  (JMESPath on the received response, in the browser, with "Use this").
- **Backend editor**: the same pattern; checks for the URL, scopes, and that `api_key_ref` is the
  NAME of a secret on the MCP server, never the key; the tools that use it.
- **Saving and publishing**: Save draft (Ctrl/Cmd+S), an "Unsaved changes" badge and a warning
  before leaving, Publish (saves first), Unpublish, Delete (says what stops working), Duplicate.
  **Changes** diffs the draft against what is published; **History** lists revisions, diffs one
  against the draft and restores it into the draft. After a publish the editor watches the MCP
  server's `/health` until it serves the new version: "Live on the MCP server".

### Rendering long answers and large tool results

A streamed reply is thousands of events. Keep these rules when changing the chat UI, or long
answers will freeze the page again (a 40 KB answer once took 6 minutes to render; it now keeps
pace with the stream):

- `useStream` is throttled (`STREAM_THROTTLE_MS`, 50 ms). The SDK's React hook does not
  throttle by default, which means one full render per token.
- Identity is the memo contract. `useAgentChat` returns actions that never change and reuses
  unchanged transcript items, tool calls, turns (`groupTurns`) and interrupts (`TranscriptCache`),
  so `TurnView`, `AssistantContent`, `ActivityGroup`, `ToolOutput` and `Composer` (all `memo`)
  re-render only for what changed. Don't pass
  inline callbacks or freshly built objects to them.
- Tool results are parsed once per call, not per render.
- Markdown is split into top-level blocks (`marked` lexer), each memoised, so while a reply
  streams only its last block is parsed again. Remote images in model output are shown as links,
  never loaded.
- Raw text (tool call details, JSON fallback, inspector payloads) goes through `CodePreview`, which
  shows the first lines and a "Show all (size)" button instead of putting megabytes in the page.
- The event inspector subscribes only while open, renders the latest 500 rows, gets updates in
  batches, keeps full payloads for only the last 20 state and tool-result events, and builds
  "Copy" JSON on click.

The transcript is not virtualised. Every message stays in the DOM, which is fine for normal
conversation lengths and keeps browser find (Ctrl+F) working.

## Tests

```bash
npm test          # transcript, interrupts, agent client, event log, projects API calls, sidebar grouping, route URLs,
                  # catalog: schemas, API and MCP calls (both 422 shapes), schema <-> property list,
                  # templates / request preview (the MCP server's own cases), live checks, test errors
npm run build     # typecheck + production build (emits index.html and redirect.html)
```

## Versions (Nov 2026)

React 19.3, Vite 8, TypeScript 7, Mantine 9.8, `@langchain/langgraph-sdk` 1.17, `marked` 18.1,
`jmespath` 0.16 (the reference JMESPath for JavaScript; the catalog's Try select and select check),
`@azure/msal-browser` 5.30 / `@azure/msal-react` 5.8.

The newer `@langchain/react` hook uses the v2 streaming endpoints (`/threads/{id}/commands`,
`/threads/{id}/stream/events`). Switch to it once the core team's server lists them under
"Streaming" in its `/docs`; only `useAgentChat.ts` changes.
