# STAAT Agent Workspace: platform architecture

How the whole platform fits together: the agent, the MCP server, the API, the UI and the
database. What each layer does, how a request flows across them, where the data lives, the
contracts between the layers, and why each framework was chosen.

| | |
|---|---|
| Date | December 2026 |
| Audience | React developers (UI), Python developers (agent, MCP server, API), reviewers of the design |
| Scope | The four parts we build and the core team's parts we build on |
| Not here | Each repository's own detail. Its README stays the reference; this document links to it (see [Documentation map](#14-documentation-map)) |

Other repositories' files are named as `<repo>: <path>`, for example
`agent-workspace-api: README.md`. Hosting URLs differ per environment, so they are not links.

## How to read this document

| You are | Read |
|---|---|
| Anyone new to the platform | Sections 1 to 9 |
| A React developer | Sections 1 to 9, then [10. For React developers](#10-for-react-developers) |
| A Python developer | Sections 1 to 9, then [11. For Python developers](#11-for-python-developers) |
| Looking for one detail | [14. Documentation map](#14-documentation-map): which README covers it |

## Contents

1. [What the platform is](#1-what-the-platform-is)
2. [System context](#2-system-context)
3. [The layers](#3-the-layers): [UI](#31-ui-layer), [agent](#32-agent-layer),
   [MCP server](#33-mcp-layer-staat-mcp), [API](#34-api-layer-agent-workspace-api),
   [data](#35-data-layer)
4. [Key flows](#4-key-flows)
5. [Data architecture](#5-data-architecture)
6. [Contracts between the layers](#6-contracts-between-the-layers)
7. [Security](#7-security)
8. [Deployment and environments](#8-deployment-and-environments)
9. [Technology choices and why](#9-technology-choices-and-why)
10. [For React developers](#10-for-react-developers)
11. [For Python developers](#11-for-python-developers)
12. [Cross-cutting concerns](#12-cross-cutting-concerns)
13. [Known gaps and open items](#13-known-gaps-and-open-items)
14. [Documentation map](#14-documentation-map)
15. [Glossary](#15-glossary)

---

## 1. What the platform is

The Agent Workspace is a chat application in which UBS staff work with AI agents. The agents act
as the signed-in user: every data call carries a token issued for that user, so the user sees only
what they may see.

What the user does:

- **Chooses an agent** (My Agents: our STAAT agents and the user's Microsoft 365 Copilot agents),
  then chats with it.
- **Sees rich answers**: tables, charts, diagrams, HTML documents and follow-up buttons. A tool
  with a view of its own shows it (an inbox, a people picker, an approval card).
- **Sees MCP apps**: small web pages that a tool's result opens, inline in the conversation or
  in a side panel.
- **Answers the agent** when it asks: picks a person, approves or edits an action before it
  runs.
- **Groups chats into projects**, and picks the conversation's **skills** and **contacts** with
  the "/" menu.

What admins do (users whose GPN is on the admin list), in the same app:

- **Tool catalog**: define tools as data (one backend call each), test them against the MCP
  server and publish them. Agents get them within seconds, without a release.
- **App catalog**: publish MCP app pages and say which tools open them.
- **Skills**: write instructions that agents load on demand, publish them as numbered revisions.
- **Agent prompts**: the template that writes the part of each agent's system prompt about its
  tools and skills.

### Who owns what

| Part | Owner | Where |
|---|---|---|
| Chat app, MCP app pages, shared UI libraries | Us | `agent-workspace-ui` (this repository) |
| API and its PostgreSQL schema (`staat`) | Us | `agent-workspace-api` |
| MCP server (`staat-mcp`) | Us | `staat-assist-mcp-poc` |
| Our agents: a LangGraph ReAct agent built on the harness, with our tools, skills and prompt | Us, on the core team's library | Not in our repositories; run by the core team's Agent Server |
| The **harness** library: the LangGraph ReAct loop and its middlewares (skills, approvals, …) | Core team | Not in our repositories |
| The central **LangGraph Agent Server** and its PostgreSQL (threads, runs, checkpoints) | Core team | Not in our repositories |
| A reference Agent Server for local development | Us | `agent-workspace-agents` |
| Microsoft Entra ID, Microsoft Work IQ, the STAAT backend services | Microsoft, other teams | – |

---

## 2. System context

```mermaid
flowchart LR
    user(["User in a browser"])

    subgraph uiRepo["agent-workspace-ui"]
        chat["Chat app<br/>staat-command-center-app<br/>React SPA"]
        pages["MCP app pages<br/>staat-mcp-apps<br/>static pages"]
    end

    subgraph core["Core team"]
        agent["LangGraph Agent Server<br/>our agent on the harness<br/>ReAct loop + middleware"]
        cpdb[("PostgreSQL<br/>assistants, threads,<br/>runs, checkpoints")]
    end

    subgraph ours["Our services"]
        mcp["staat-mcp<br/>MCP server, FastMCP"]
        api["agent-workspace-api<br/>FastAPI"]
        db[("PostgreSQL<br/>schema staat")]
    end

    entra["Microsoft Entra ID"]
    llm["Model API"]
    backends["STAAT backends<br/>contacts, insights, assistant"]
    workiq["workiq-proxy, then<br/>Microsoft Work IQ"]

    user --> chat
    chat -->|"agent token: assistants, threads, runs"| agent
    chat -->|"API token: projects, people, catalog, skills, prompts"| api
    chat -->|"MCP token: app pages, page tool calls, catalog test"| mcp
    chat -.->|"sandboxed iframe loads scripts"| pages
    chat -.->|"sign-in, tokens"| entra
    agent --> cpdb
    agent --> llm
    agent -->|"user token for staat-mcp: tools/list, tools/call"| mcp
    agent -->|"app token: prompt and skills feeds"| api
    mcp -->|"app token: poll the published catalog"| api
    mcp -->|"OBO token per backend"| backends
    mcp -->|"fetch page HTML"| pages
    mcp -.->|"token exchange"| entra
    api --> db
    api -->|"user token or OBO"| workiq
```

Three rules hold across the diagram:

1. **Every call carries an Entra ID access token** issued for the service it goes to. A service
   refuses a token issued for another one. So the chat app holds three tokens, one per service.
2. **The user's identity travels to the backends.** The MCP server exchanges the user's token for
   one per backend (On-Behalf-Of). Who the user is never comes from the model.
3. **Services poll; nobody pushes.** The MCP server polls the API for the published catalog and
   the agent polls it for skills and its prompt. The API never calls them and the MCP server
   never reads the database.

| Component | Repository | Technology | Local port | Deployed as | Read first |
|---|---|---|---|---|---|
| Chat app | `agent-workspace-ui: apps/staat-command-center-app` | React 19, Vite 8, TypeScript 7, Mantine 9, LangGraph SDK, MSAL | 5173 | Static files, Azure App Service | [its README](../apps/staat-command-center-app/README.md), [architecture.md](../apps/staat-command-center-app/docs/architecture.md) |
| MCP app pages | `agent-workspace-ui: apps/staat-mcp-apps` | React, Mantine, MCP Apps SDK (`@modelcontextprotocol/ext-apps`) | 5174 | Static files on an origin of their own, Azure App Service | [its README](../apps/staat-mcp-apps/README.md) |
| Agent Server and our agent | Core team (reference: `agent-workspace-agents`) | LangGraph 1.2, LangChain 1.5, the harness | 2024 (reference server) | The core team's central Agent Server | `agent-workspace-agents: README.md` ("Agent checklist") |
| MCP server `staat-mcp` | `staat-assist-mcp-poc` | Python 3.13, FastMCP 4.2, MSAL, httpx2, structlog | 8001 (its default 8000 clashes with the API) | Azure App Service, zip deploy | `staat-assist-mcp-poc: README.md`, `ARCHITECTURE.md` |
| API | `agent-workspace-api` | Python 3.12, FastAPI, Pydantic 2, SQLAlchemy 2 (async), psycopg 3, MSAL | 8000 | Azure App Service, zip deploy | `agent-workspace-api: README.md` |
| Database | `agent-workspace-api: sql/` | PostgreSQL 13 or newer, schema `staat` | 5432 | Azure Database for PostgreSQL | `agent-workspace-api: README.md`, "Database tables" |
| Mock backends | `staat-assist-mcp-poc: dev/mock_backend.py` | Python | 9000 | Local only | `staat-assist-mcp-poc: README.md`, "Quick start" |

---

## 3. The layers

### 3.1 UI layer

`agent-workspace-ui` is a pnpm + Nx monorepo with two apps and four shared libraries:

| Project | What |
|---|---|
| `apps/staat-command-center-app` | The chat app: a React SPA, the client of the Agent Server, our API and the MCP server |
| `apps/staat-mcp-apps` | Every MCP app: one Vite multi-page app, one page per app (`pages/<page>/`) |
| `libs/brand` | UBS theme, fonts, brand CSS variables, PostCSS settings (both apps) |
| `libs/auth` | Entra ID sign-in with MSAL: the sign-in gate, silent tokens |
| `libs/api-client` | `apiFetch` with a bearer token, `ApiError`, the retry rule |
| `libs/logging` | `createLogger(app)`: one place to add a log sink |

#### The chat app

```mermaid
flowchart TB
    subgraph shell["src/app: shell, URL, sidebar, chats kept mounted"]
        app["App.tsx, useRoute.ts, liveChats.ts"]
    end
    subgraph feats["src/features: one folder per feature"]
        chatF["chat<br/>useAgentChat, transcript,<br/>composer, slash menu"]
        toolui["tool-ui<br/>tool name to UI registry"]
        rich["rich-content<br/>table, chart, diagram,<br/>image, document blocks"]
        mcpapps["mcp-apps<br/>sandboxed frame,<br/>MCP client"]
        admin["catalog, skills, prompts<br/>admin pages"]
        other["agents, threads, projects,<br/>event-inspector"]
    end
    subgraph common["Common folders: api, auth, config, ui, lib"]
        sdk["lib/agent-server<br/>LangGraph SDK client"]
        http["api/http.ts<br/>apiFetch + TanStack Query"]
    end
    app --> feats
    chatF --> toolui
    chatF --> rich
    chatF --> mcpapps
    feats --> common
    sdk -->|"agent token"| AS["Agent Server"]
    http -->|"API token"| API["agent-workspace-api"]
    mcpapps -->|"MCP token"| MCP["staat-mcp"]
    admin -->|"catalog test, health"| MCP
```

What a new developer needs to know:

- **Three tokens.** MSAL signs the user in once and fetches a token per service silently on each
  request: `agentScopes`, `apiScopes` and `mcpScopes` in `src/config/auth.config.ts`. If the
  API's or the MCP server's token needs interaction, only those features show an error; the chat
  keeps working.
- **Two ways to load data.** The chat stream uses `useStream` from `@langchain/langgraph-sdk/react`
  (wrapped by `features/chat/useAgentChat.ts`, on the classic `/threads/{id}/runs/stream`
  endpoints, throttled to 50 ms). Everything else (assistants, threads, projects, people, the
  admin pages) uses TanStack Query, with a zod schema for every response.
- **How results render.** A tool with a view of its own has an entry in
  `features/tool-ui/registry.tsx`, keyed by the tool's name. Any other tool can return generic
  blocks (`{"ui": …}`: table, chart, diagram, image, file), and the model can write them in its
  answer (a markdown table, a ` ```mermaid ` or ` ```chart ` fence, ` ```followups `, a whole
  ` ```html ` page). A tool whose MCP tool has an app shows its result in that app.
- **Interrupts.** When the agent waits for the user (a person to pick, an action to approve), the
  composer is locked until the interrupt is answered.
- **Settings are TypeScript files** in `src/config/` (no environment variables): service URLs,
  scopes, which assistants to offer, the agents' look and `skillsAgentId`.
- **The folder rules are tested.** `src/test/architecture.test.ts` checks that imports go
  `app/` → `features/` → common folders and that features import each other only along
  `FEATURE_DEPS`.
- **Long answers stay fast** because of the rules in "Rendering long answers and large tool
  results" in [architecture.md](../apps/staat-command-center-app/docs/architecture.md). Read
  them before changing `src/features/chat/`.

Detail: [chat app README](../apps/staat-command-center-app/README.md) (what each page does,
configuration, Entra ID) and [architecture.md](../apps/staat-command-center-app/docs/architecture.md)
(code organisation, how the client is built, rendering, tests).

#### The MCP app pages

An MCP app is a page that an MCP host (our chat, Microsoft 365 Copilot, Claude, VS Code) shows a
tool's result in, in a sandboxed iframe. Each page:

- is a folder `pages/<page>/` with `index.html`, `main.tsx` (`mountMcpApp(...)`), the page
  component and sample data for opening it on its own;
- uses `useAppHost()` for the tool's input and result, `callTool` (call a tool through the host),
  `openLink` and the display mode (`inline` or `fullscreen`);
- never signs in and holds no token. Its tool calls go through the host, as the user;
- loads fast: the MCP server hands the host only the ~1 KB `index.html`, and the scripts, styles
  and fonts come from the pages' own origin, with shared chunks cached across apps.

Detail: [MCP apps README](../apps/staat-mcp-apps/README.md) (add a page, how they are served,
publish, test in a real host).

### 3.2 Agent layer

> The **harness** belongs to the core team and is not in our repositories. This section describes
> it as our agent uses it: a **LangGraph ReAct loop**, **skills loaded by middleware**, and
> **checkpoints in PostgreSQL**. Its internals are the core team's to document. What our UI, API
> and MCP server need from the agent is the [contract](#the-agents-contract) below.

Our agent is a LangGraph graph built with the harness and deployed on the core team's Agent
Server. The Agent Server serves it through the LangGraph Agent Server REST API (assistants,
threads, thread runs, streaming), which the chat app calls with the official SDK.

#### The ReAct loop and its middleware

```mermaid
flowchart TD
    start(["Run starts: POST /threads/{id}/runs/stream<br/>input: messages, skill_selection"]) --> load["Agent Server loads the thread's<br/>latest checkpoint from PostgreSQL"]
    load --> before["Middleware before the model<br/>prompt: GET /api/prompts/published<br/>skills: feed, pins, revision bundles<br/>tools: the MCP server's tool list"]
    before --> model["Model call<br/>fixed prompt + generated prompt,<br/>messages, tool schemas"]
    model --> calls{"Tool calls<br/>in the answer?"}
    calls -->|"no"| final["Final answer, streamed to the UI"]
    calls -->|"yes"| hitl{"Needs the user?<br/>approval or input"}
    hitl -->|"yes"| pause["interrupt: the run pauses,<br/>state is checkpointed,<br/>the UI shows the widget"]
    pause -->|"resume with command.resume"| exec
    hitl -->|"no"| exec["Run the tools<br/>MCP tools on staat-mcp, as the user"]
    exec --> save["Checkpoint: messages and tool results"]
    save --> model
    final --> done["Checkpoint the final state"]
```

| Concern | How the agent does it | Our part |
|---|---|---|
| **Loop** | A LangGraph ReAct agent: model, tools, model, … until the answer has no tool call. The reference server builds it with LangChain 1.x `create_agent` | Our agent's configuration |
| **Tools** | The MCP server's tools, through langchain-mcp-adapters. Each tool's name is prefixed with the MCP server's key: `contacts_search` is `staat_contacts_search` to the model | `staat-mcp` serves them; the chat matches the prefix (`mcpServerKey: "staat"`) |
| **Tokens for tools** | The agent calls `staat-mcp` with a token for the user issued for `staat-mcp`'s scope (`api://<staat-mcp client id>/access_as_user`). How the harness gets it from the user's Agent Server token is the core team's mechanism | `staat-mcp` validates it and exchanges it per backend |
| **Prompt** | The agent's own fixed prompt first (keeps the model's prompt cache warm), then the text from `GET /api/prompts/published?agentId=…&skills=…`, polled with `If-None-Match` | The API writes it from a template; admins edit it on the Agent prompts page |
| **Skills** | Middleware polls `GET /api/skills/published?agentId=…`, pins a revision of each of the conversation's skills, fetches each pinned revision once, offers the skills' names and descriptions to the model and loads a skill's instructions when the model uses it | The API stores them; admins edit them on the Skills page; the user picks them in the "/" menu |
| **Approvals** | `HumanInTheLoopMiddleware(interrupt_on={…})` on the tools that act. The prompt can ask the model to wait for a yes; only this middleware can make it | The UI's approval cards |
| **User input** | A tool calls `interrupt({"type": "user_input", …})`; the UI answers with the tool's result | The UI's input widgets |
| **Memory** | The Agent Server persists every thread with LangGraph's PostgreSQL checkpointer. The graph has no checkpointer of its own | Projects reference threads by id only |
| **Who sees what** | The Agent Server validates the Entra token on every request; a thread belongs to its creator and `/threads/search` returns only the caller's threads | The UI's thread list and projects rely on it |

Two kinds of skills exist. **API skills**, stored by our API and loaded by the harness middleware,
are the normal kind: they change without a release. **MCP skills** are folders with a `SKILL.md`
inside `staat-mcp` (`src/staat_mcp/skills/`, for example `client-insights`), served as MCP
resources (`skill://<name>/SKILL.md`) to clients that support the MCP Skills extension. They ship
with the MCP server, so a change is a release. Write new skills in the API.

#### The agent's contract

What our UI, API and MCP server expect from an agent. The reference implementation is
`agent-workspace-agents` ("Agent checklist" in its README).

| Topic | Contract | Relied on by |
|---|---|---|
| One graph per agent | A graph in `langgraph.json` with a `description`; the assistant's name comes from `create_agent(name=…)` | The UI's agent chooser |
| Agent id | The id the agent sends to our API as `agentId` (for example `workspace`). The UI knows it as `skillsAgentId` in `src/config/agents.config.ts` | The API's prompt and skill defaults |
| Run input `skill_selection` | `{"mode": "defaults"}`, `{"mode": "custom", "names": [...]}`, `{"mode": "none"}`, or with `"update": true` to move to the newest revisions. Sent only when the user changed it; without it the conversation keeps its selection | The "/" menu |
| Streamed state | `skill_mode`, `skill_pins` (`{"<name>": <revision>}`), `skill_status` (opaque) | The skill chips, "Update to vN" |
| Message references | Contacts picked in the "/" menu arrive as `additional_kwargs.references` on the user message | The transcript chips |
| User input interrupt | `{"type": "user_input", "tool_call_id", "name", "args"}`; the UI resumes with the tool result. Several pending at once are resumed together, keyed by interrupt id | `features/tool-ui/registry.tsx` (`input.render`) |
| Approval interrupt | `HumanInTheLoopMiddleware`, `interrupt_mode="per_call"`; the UI also understands the batched shape (`action_requests`) | Approval cards |
| Tool results | JSON with a stable shape (mirrored by zod schemas in the UI). For generic views: `response_format="content_and_artifact"` and `{"ui": [blocks]}` in the artifact, or `"ui"` in the JSON result | `features/rich-content/` |
| Answer formats | Markdown tables, ` ```mermaid `, ` ```chart `, a closing ` ```followups ` fence, whole ` ```html ` pages. The `rich-answers` skill tells the model how | `RichMarkdown` |
| Microsoft 365 relay | A message starting with the `<m365_agent id=… name=… time_zone=…/>` line goes to Work IQ's `ask`; the `m365-agent` skill and system prompt text are in `apps/staat-command-center-app/docs/skills/m365-agent/` | The "@" chooser, My Agents |
| CORS | Allow the UI's origin and the `Authorization`, `Content-Type`, `Accept`, `Last-Event-ID` headers; expose `Content-Location`; no proxy buffering of streams | The SDK's streaming |

#### Checkpoints

LangGraph's PostgreSQL checkpointer (`langgraph-checkpoint-postgres`) stores a thread's state
after every step: `checkpoints`, `checkpoint_blobs`, `checkpoint_writes` and
`checkpoint_migrations`. It is what lets a run pause on an interrupt and resume later, from
another request or another replica, and what makes a thread's history available to the UI. The
Agent Server owns these tables and its own tables for assistants, threads and runs, in the core
team's database. Our code never reads or writes them, and nobody deletes rows by hand: related
rows across the three state tables must stay consistent, so pruning goes through the
checkpointer's API.

### 3.3 MCP layer (staat-mcp)

`staat-mcp` is an MCP server built with FastMCP 4, served over Streamable HTTP, stateless. It
offers tools to agents and to the chat app, and turns each tool call into a call to a backend, as
the user.

```mermaid
flowchart LR
    agent["Agent<br/>MCP client"] -->|"POST /mcp, user token"| verify
    chat["Chat app<br/>MCP client"] -->|"POST /mcp, user token"| verify
    subgraph server["staat-mcp: FastMCP 4, stateless"]
        verify["EntraJWTVerifier<br/>signature, audience, scope"] --> ctx["RequestContextMiddleware<br/>request_id, tool, user, timing"]
        ctx --> code["Code tools<br/>features/{domain}.py"]
        ctx --> cat["CatalogProvider<br/>DeclarativeTool per record"]
        ctx --> appsP["CatalogAppsProvider<br/>ui://staat/{name}"]
        ctx --> skillsP["SkillsDirectoryProvider<br/>skill://{name}/SKILL.md"]
        code --> client["BackendClient<br/>auth, timeouts, errors, SSE"]
        cat --> client
        client --> broker["TokenBroker, MSAL<br/>OBO and client credentials"]
        snap["Catalog snapshot<br/>refresh with ETag"] -.-> cat
        snap -.-> appsP
    end
    snap -->|"GET /api/catalog/published"| api["agent-workspace-api"]
    client --> be["Backends"]
    appsP -->|"fetch page HTML"| pages["MCP app pages"]
```

| Topic | How it works |
|---|---|
| **Two kinds of tools** | **Code tools**: Python in `src/staat_mcp/features/<domain>.py`, named `<domain>_<function>`, changed with a release; for tools with logic (several calls, reshaping). **Catalog tools**: records published in the API, named `<group>_<name>`, live within `catalog.refresh_seconds` (10 s); for a tool that is one backend call. A code tool wins a name clash |
| **The catalog** | Polled from `GET /api/catalog/published` with `If-None-Match`; a 304 costs nothing. A 200 builds a new immutable snapshot, swapped in with one assignment, so a call sees the old catalog or the new one, never a mix. On failure the last good snapshot stays. A record it cannot read is skipped and logged |
| **Backend auth** | Per backend: `obo` (a token for the user, exchanged On-Behalf-Of), `app` (the server's own token), `passthrough` (the user's token unchanged), `api_key` (a secret named by `api_key_ref`, held by the MCP server), `none` |
| **Context variables** | `${context.user_gpn}` and the like in a tool's query, body or headers are filled from the caller's validated token on every call. The agent neither sees nor sets them |
| **Tools without a backend** | They call nothing: the result is their arguments, which their MCP app gets. The app then fetches its data with the tools it may call |
| **MCP apps** | Each published app is the resource `ui://staat/<name>`, with the HTML fetched from its `html_url` (cached, last good copy kept), a CSP allowing the pages' origin, and `_meta["staat/tools"]`, `_meta["staat/display"]`. A tool that names it carries `_meta.ui.resourceUri` |
| **Streaming** | A tool reads a backend's SSE stream and forwards each piece as an MCP progress notification, then returns the complete answer for the model |
| **Errors** | A `ToolError` message reaches the agent, written for the model (what happened, what to do, a reference). Any other exception is masked |
| **Stateless** | No MCP session, so any replica serves any request. It cannot push `tools/list_changed`: an agent sees new tools the next time it lists them |

Detail: `staat-assist-mcp-poc: ARCHITECTURE.md` covers all of this in full and is short; read it.
`staat-assist-mcp-poc: README.md` covers running, configuration and the how-tos.

### 3.4 API layer (agent-workspace-api)

Our own API: FastAPI on PostgreSQL. It stores and serves everything the platform configures: the
tool catalog, the apps, the skills, the prompt templates and the users' projects. It never runs a
tool.

| Area | Routes | Called by | Who may |
|---|---|---|---|
| Probes and docs | `GET /healthz`, `GET /readyz`, `GET /docs` | App Service, people | No sign-in |
| Me, people | `GET /api/me`, `GET /api/people` | Chat app; `/api/me` is also the catalog tool `user_profile` | A signed-in user |
| Projects | `/api/projects`, `PUT /api/threads/{thread_id}/project` | Chat app | The owner only (every query filters on the caller's `oid`) |
| Tool catalog | `/api/catalog/{backends,tools,apps}`, `/check`, `/publish`, `/unpublish`, `/revisions`, `/register`, `/openapi/...`, `/options`, `/access`, `/classification` | Chat app, admin pages | Read: any signed-in user. Change: GPN in `catalog.admin_users` |
| Catalog feed | `GET /api/catalog/published` (ETag) | `staat-mcp` | Any valid token for this API, also app-only |
| Skills | `/api/skills`, `/api/skills/agents`, `/api/skills/deleted`, publish, revisions | Chat app, admin pages | As the catalog |
| Skills feed | `GET /api/skills/published?agentId=` (ETag), `GET /api/skills/{name}/revisions/{version}` | The agent | Any valid token, also app-only |
| Prompts | `/api/prompts`, `/api/prompts/preview`, publish, revisions | Chat app, admin pages | As the catalog |
| Prompt feed | `GET /api/prompts/published?agentId=&skills=` (ETag) | The agent | Any valid token, also app-only |
| Microsoft 365 agents | `GET /api/m365-agents` | Chat app | A signed-in user; the API calls workiq-proxy as an MCP client |

Patterns that run through the API:

- **Draft, publish, revision.** Backends, tools, apps, skills and prompt templates share one life
  cycle ([D6](#d6-the-life-of-a-catalog-entry-skill-or-prompt)). `PUT` saves a draft and checks
  single fields only, so half-finished work can be saved. Publishing checks everything and
  answers 422 with every problem at once, then stores the spec as the next numbered revision.
  Rolling back is restoring a revision into the draft and publishing it.
- **What is stored and what is served.** An author writes a `ToolSpec`: a description plus
  sections (Use when, Not for, Prerequisites, Returns) and a classification (`action_type` READ /
  PREPARE / ACT, `sensitivity`). The MCP server gets a `ServedTool` (`ToolSpec.served()`): the
  sections joined into the description under fixed headings, the classification left out, the
  read-only hint set from the action type. `served()` is the only place that builds a
  description. Publishing refuses a served description over 1,024 characters, because OpenAI and
  Azure OpenAI refuse a whole request with a longer one.
- **Feeds polled with ETag.** The three feeds (`/published` of the catalog, skills and prompts)
  answer with a content hash as `version` and `ETag`; a matching `If-None-Match` gets 304. So a
  poll every few seconds costs almost nothing.
- **Admin by GPN.** The GPN comes from a token claim (`user_claims.gpn`, `user_gpn` by default)
  and is compared with `catalog.admin_users` as an exact string. `GET /api/catalog/access` tells
  the UI whether to show the edit controls.
- **Generated, never hand-written:** the register (`GET /api/catalog/register`, every published
  tool and skill in the governance template's shape) and the agents' prompt text (a Jinja template
  rendered in Jinja's sandbox on what is published now).
- **OpenAPI import.** The admin pastes an OpenAPI 3 spec; the API lists its endpoints and turns
  one into a tool draft (with FastMCP's OpenAPI parser). Nothing else is stored.

```
app/main.py              the app: CORS, routers, API docs
app/core/                config.py (YAML settings), db.py (engine, session per request), security.py (Entra tokens, OBO)
app/api/deps.py          SessionDep, CurrentUserDep, CatalogAdminDep
app/api/routes/          health, me, people, projects, catalog, skills, prompts, m365_agents
app/models.py            the tables' columns (SQLAlchemy), matching sql/schema.sql
app/schemas.py           request and response bodies, BackendSpec, ToolSpec, ServedTool, AppSpec, SkillSpec
app/register.py, app/prompt_render.py, app/prompt_default.j2, app/catalog_openapi.py
sql/schema.sql           the tables; sql/seed_*.sql the sample records
```

Detail: `agent-workspace-api: README.md`: every route, the catalog's checks, context variables,
apps, the register, the agents' prompt, skills, Microsoft 365 agents, on-behalf-of, database
tables, deploy. It is long and complete; this section only maps it.

### 3.5 Data layer

The API's PostgreSQL schema `staat` and the Agent Server's database are described in
[5. Data architecture](#5-data-architecture).

---

## 4. Key flows

### D3. Sign-in and tokens

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant UI as Chat app (MSAL)
    participant E as Entra ID
    participant AS as Agent Server
    participant API as agent-workspace-api
    participant MCP as staat-mcp
    participant BE as Backend
    U->>UI: open the app
    UI->>E: redirect sign-in for agentScopes, consent for apiScopes and mcpScopes
    E-->>UI: tokens, back through redirect.html
    UI->>E: acquireTokenSilent per service, on each request
    E-->>UI: one access token per audience
    UI->>AS: threads and runs, with the Agent Server token
    UI->>API: projects, catalog, skills, with the API token
    UI->>MCP: app pages and page tool calls, with the MCP token
    AS->>MCP: tools/call with the user's token for staat-mcp
    MCP->>MCP: validate signature, audience, issuer, scope
    MCP->>E: On-Behalf-Of, the user's token for the backend's scopes
    E-->>MCP: backend token, cached by MSAL per user and scope
    MCP->>BE: call with the backend token
    MCP->>E: client credentials for catalog.scopes
    E-->>MCP: app-only token for the API
    MCP->>API: GET /api/catalog/published with the app-only token
```

### D4. One chat turn, end to end

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant UI as Chat app
    participant AS as Agent Server and harness
    participant CP as PostgreSQL checkpoints
    participant API as agent-workspace-api
    participant LLM as Model API
    participant MCP as staat-mcp
    participant BE as Backend
    U->>UI: types a message, may pick skills and contacts with /
    UI->>AS: POST /threads/{id}/runs/stream with messages and skill_selection
    AS->>CP: load the thread's latest checkpoint
    AS->>API: GET /api/prompts/published with If-None-Match
    API-->>AS: 304, or 200 with the prompt text
    AS->>API: GET /api/skills/published with If-None-Match
    API-->>AS: 304, or the skills feed
    opt when the harness lists the tools
        AS->>MCP: tools/list with the user's token
        MCP-->>AS: catalog tools and code tools
    end
    AS->>LLM: system prompt, messages, tool schemas
    LLM-->>AS: tool call staat_contacts_search
    AS->>MCP: tools/call contacts_search with the user's token
    MCP->>BE: request with an OBO token, context variables filled in
    BE-->>MCP: JSON
    MCP-->>AS: result, reduced by the tool's select
    AS->>CP: checkpoint
    AS-->>UI: stream the tool call and its result
    AS->>LLM: messages with the tool result
    LLM-->>AS: final answer
    AS-->>UI: stream the answer
    AS->>CP: checkpoint the final state
    UI->>U: transcript, tool views, rich blocks, MCP apps, follow-ups
```

### D5. Publishing a catalog tool

```mermaid
sequenceDiagram
    autonumber
    actor A as Admin
    participant UI as Tool catalog page
    participant API as agent-workspace-api
    participant DB as PostgreSQL staat
    participant MCP as staat-mcp
    A->>UI: edit the tool
    UI->>API: POST /api/catalog/tools/check while the draft changes
    API-->>UI: the served description, its length, publish problems
    A->>UI: Save draft
    UI->>API: PUT /api/catalog/tools/{name}
    API->>DB: write catalog_tools.draft
    A->>UI: Test
    UI->>MCP: POST /catalog/test with the served tool
    MCP-->>UI: result and trace
    A->>UI: Publish
    UI->>API: POST /api/catalog/tools/{name}/publish
    API->>API: check backend, app, schema, templates, select, classification, length
    alt problems
        API-->>UI: 422 with every problem
    else no problems
        API->>DB: published = draft, add a catalog_revisions row
        API-->>UI: 200
    end
    loop every catalog.refresh_seconds
        MCP->>API: GET /api/catalog/published with If-None-Match
        alt unchanged
            API-->>MCP: 304
        else changed
            API-->>MCP: 200 with a new ETag
            MCP->>MCP: build a new snapshot and swap it in
        end
    end
    loop until live, at most catalog.liveWaitSeconds
        UI->>MCP: GET /health
        MCP-->>UI: the catalog version it serves
    end
    Note over UI: Live on the MCP server
```

The Test step needs the admin's GPN in the MCP server's own `catalog.admin_users`. Production keeps
that list empty (a draft can call any path of a backend with the server's credentials), so tools
are tried on a test instance.

### D6. The life of a catalog entry, skill or prompt

The same states for backends, tools, apps, skills and prompt templates. The API reports them as
`state`: `draft`, `published` or `changed`.

```mermaid
stateDiagram-v2
    [*] --> Draft : PUT saves a draft
    Draft --> Draft : PUT
    Draft --> Published : publish, checks pass, revision n
    Published --> Changed : PUT a new draft
    Changed --> Changed : PUT
    Changed --> Published : publish, revision n+1
    Published --> Draft : unpublish, the draft stays
    Changed --> Draft : unpublish
    Published --> Changed : restore revision k into the draft
    Draft --> Deleted : DELETE
    Published --> Deleted : DELETE
    Changed --> Deleted : DELETE
    Deleted --> Draft : restore a revision
    note right of Deleted
        The revisions stay.
        A backend or app that a tool uses
        cannot be unpublished or deleted (409).
    end note
```

### D7. Skills: selection, pinning and loading

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant UI as Chat app
    participant AS as Agent, skills middleware
    participant API as agent-workspace-api
    loop poll with If-None-Match
        AS->>API: GET /api/skills/published?agentId=workspace
        API-->>AS: 304, or items with name, description, revision, and defaultSkills
    end
    U->>UI: picks client-insights in the slash menu
    UI->>AS: run input skill_selection, mode custom, names client-insights
    AS->>AS: pin the published revision, for example client-insights 3
    AS->>API: GET /api/skills/client-insights/revisions/3, once
    API-->>AS: the bundle: instructions, files, tools
    AS-->>UI: state skill_mode, skill_pins, skill_status
    Note over AS: The model sees the skills' names and descriptions and loads a skill's instructions when it uses it.
    Note over UI,AS: Later messages keep the pins. When revision 4 is published the UI offers Update to v4, which sends update true.
```

- A revision never changes, so the agent fetches it once and keeps it. The revision route
  answers for unpublished and deleted skills too, so a pin never breaks.
- Publishing a new revision does not change a running conversation; new conversations get it.
- An agent with no defaults row gets no default skills. Every published skill is available to
  every agent; only the defaults are per agent.

### D8. How the agent's prompt is written

```mermaid
flowchart TD
    req["GET /api/prompts/published<br/>agentId = A, skills = s1,s2"] --> own{"Template named A<br/>published and renders?"}
    own -->|"yes"| render["Render in Jinja's sandbox on what is published now:<br/>tools, groups, by_action_type, by_sensitivity, skills"]
    own -->|"no"| def{"Template named default<br/>published and renders?"}
    def -->|"yes"| render
    def -->|"no"| builtin["Built-in template<br/>app/prompt_default.j2"]
    builtin --> render
    render --> text["text, at most 30,000 characters<br/>version = hash of the text = ETag"]
    text --> agent["The agent puts it after its fixed prompt"]
```

The text says what no single tool description can: which tools there are, the rules for tools
that prepare or act, the tools that return sensitive data, and the conversation's skills. It does
not repeat the tools' descriptions, which the model already gets with every request.

### D9. Asking the user: approvals and input

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant UI as Chat app
    participant AS as Agent Server and harness
    participant CP as PostgreSQL checkpoints
    alt the tool needs approval
        AS->>AS: the model calls send_email, which is in interrupt_on
    else the tool needs the user's input
        AS->>AS: select_person calls interrupt with type user_input
    end
    AS->>CP: checkpoint, the run pauses
    AS-->>UI: the stream ends with the interrupt payload
    UI->>U: approval card or input widget, composer locked
    U->>UI: approve, edit, reject, or pick a person
    UI->>AS: new run with command.resume, keyed by interrupt id
    AS->>CP: load the checkpoint
    AS->>AS: run the tool, run it with edited arguments, or tell the model it was rejected
    AS-->>UI: the run continues streaming
```

### D10. An MCP app in the chat

```mermaid
sequenceDiagram
    autonumber
    participant AS as Agent
    participant UI as Chat app
    participant MCP as staat-mcp
    participant F as App page in a sandboxed iframe
    participant P as MCP app pages host
    UI->>MCP: tools/list with the MCP token, once per chat
    MCP-->>UI: tools, some with _meta.ui.resourceUri
    AS-->>UI: stream the tool call staat_show_contacts and its result
    UI->>UI: drop the staat_ prefix, find the MCP tool and its app
    UI->>MCP: resources/read ui://staat/contacts
    MCP-->>UI: HTML, CSP resource domains, staat/tools, staat/display
    UI->>F: open the page with an origin of its own, under the CSP
    F->>P: load scripts, styles and fonts
    UI->>F: the tool's input and result
    F->>UI: callTool contacts_search
    UI->>UI: allowed only if the app lists it or it opens the app
    UI->>MCP: tools/call contacts_search, as the user
    MCP-->>UI: result
    UI-->>F: result
```

`staat-mcp` fetched the page's HTML from its `html_url` and keeps it for `catalog.refresh_seconds`,
so a redeploy of the pages needs no new publish. The page's tool calls go to the MCP server as the
user, not through the agent, which is why the chat allows only the tools the app lists.

### D11. A streaming (SSE) tool

```mermaid
sequenceDiagram
    autonumber
    participant AS as Agent
    participant MCP as staat-mcp
    participant BE as Assistant backend
    AS->>MCP: tools/call assistant_ask
    MCP->>BE: POST /chat with an OBO token, Accept text/event-stream
    loop each backend event
        BE-->>MCP: SSE event
        MCP-->>AS: notifications/progress with the decoded text or the raw event
    end
    MCP-->>AS: result, the complete answer in structuredContent
    Note over AS,MCP: The HTTP answer is itself text/event-stream: one event per notification, then the result.
```

Two timeouts bound a stream: the longest silence between events and the whole stream.

### Microsoft 365 agents

My Agents also lists the user's Microsoft 365 Copilot agents. The API gets them from Work IQ's
`list_agents` tool through workiq-proxy (`GET /api/m365-agents`, cached per user). A chat with
one runs on the **relay assistant**: a ReAct agent with Work IQ's `ask` tool, which passes every
message word for word to the chosen agent. No agent code is needed. The `m365-agent` skill and a
few lines of system prompt (`apps/staat-command-center-app/docs/skills/m365-agent/`) tell the
relay what to do. Detail: chat app README, "My Agents", and `agent-workspace-api: README.md`,
"Microsoft 365 agents".

---

## 5. Data architecture

### The API's database: schema `staat`

Eleven tables in PostgreSQL 13 or newer, in their own schema. `sql/schema.sql` creates them; the app
never creates or changes a table.

#### Projects

```mermaid
erDiagram
    projects {
        uuid id PK
        varchar owner "Entra object id of the user"
        varchar name "1 to 80 characters, unique per owner ignoring case"
        timestamptz created_at
        timestamptz updated_at
    }
    project_threads {
        varchar owner PK "Entra object id"
        text thread_id PK "the Agent Server's thread id"
        uuid project_id FK
        timestamptz added_at
    }
    AGENT_SERVER_THREAD {
        text thread_id "in the Agent Server's database"
    }
    projects ||--o{ project_threads : "holds chats"
    project_threads }o..|| AGENT_SERVER_THREAD : "thread_id, no foreign key"
```

A chat belongs to at most one project (the primary key is `owner, thread_id`). Deleting a project
removes its links (`ON DELETE CASCADE`); the chats themselves stay on the Agent Server, which also
decides who may read them.

#### Tool catalog

```mermaid
erDiagram
    catalog_backends {
        varchar name PK "lowercase, digits, underscore"
        jsonb draft "BackendSpec"
        jsonb published "BackendSpec, NULL when not published"
        varchar updated_by "admin's Entra object id"
        varchar updated_by_name
        timestamptz updated_at
        varchar published_by
        varchar published_by_name
        timestamptz published_at
    }
    catalog_tools {
        varchar name PK "group_name, as the agent sees it"
        jsonb draft "ToolSpec"
        jsonb published "ToolSpec, NULL when not published"
        varchar updated_by
        varchar updated_by_name
        timestamptz updated_at
        varchar published_by
        varchar published_by_name
        timestamptz published_at
    }
    catalog_apps {
        varchar name PK "served as ui://staat/name"
        jsonb draft "AppSpec"
        jsonb published "AppSpec, NULL when not published"
        varchar updated_by
        varchar updated_by_name
        timestamptz updated_at
        varchar published_by
        varchar published_by_name
        timestamptz published_at
    }
    catalog_revisions {
        varchar kind PK "backend, tool or app"
        varchar name PK
        integer version PK "1, 2, ... per kind and name"
        jsonb spec "the spec as published"
        varchar published_by
        varchar published_by_name
        timestamptz published_at
    }
    catalog_backends ||..o{ catalog_tools : "ToolSpec.backend"
    catalog_apps |o..o{ catalog_tools : "ToolSpec.app"
    catalog_apps }o..o{ catalog_tools : "AppSpec.tools the page may call"
    catalog_backends ||..o{ catalog_revisions : "kind backend"
    catalog_tools ||..o{ catalog_revisions : "kind tool"
    catalog_apps ||..o{ catalog_revisions : "kind app"
```

#### Skills and prompts

```mermaid
erDiagram
    skills {
        varchar name PK, FK "lowercase words joined by hyphens"
        jsonb draft "SkillSpec"
        integer published_revision FK "NULL when not published"
        varchar updated_by
        varchar updated_by_name
        timestamptz updated_at
        varchar published_by
        varchar published_by_name
        timestamptz published_at
    }
    skill_revisions {
        varchar name PK
        integer version PK "never changes once written"
        jsonb bundle "SkillSpec as published"
        varchar description "copy of the bundle's, for the feed"
        varchar published_by
        varchar published_by_name
        timestamptz published_at
    }
    agent_skill_defaults {
        varchar agent_id PK "the agentId the agent sends"
        jsonb skills "array of skill names, in order"
        varchar updated_by
        varchar updated_by_name
        timestamptz updated_at
    }
    agent_prompts {
        varchar name PK "an agent id, or default"
        jsonb draft "PromptSpec"
        jsonb published "PromptSpec, NULL when not published"
        varchar updated_by
        varchar updated_by_name
        timestamptz updated_at
        varchar published_by
        varchar published_by_name
        timestamptz published_at
    }
    agent_prompt_revisions {
        varchar name PK
        integer version PK
        jsonb spec
        varchar published_by
        varchar published_by_name
        timestamptz published_at
    }
    catalog_tools {
        varchar name PK
    }
    skill_revisions |o--o| skills : "published_revision"
    skills ||..o{ skill_revisions : "history by name, no foreign key"
    agent_skill_defaults }o..o{ skills : "skills array"
    skills }o..o{ catalog_tools : "SkillSpec.tools, informational"
    agent_prompts ||..o{ agent_prompt_revisions : "history by name"
```

Solid lines are foreign keys. Dotted lines are links that live inside JSON (or by name) and are
enforced by the API when it publishes, not by the database.

#### The tables

| Table | Holds | Written by | Read by |
|---|---|---|---|
| `projects` | A user's named group of chats | Chat app, via `/api/projects` | Chat app |
| `project_threads` | Which chat (thread id) is in which project | Chat app, via `PUT /api/threads/{id}/project` | Chat app |
| `catalog_backends` | Where a backend is and how to sign in to it (`base_url`, `auth`, `scopes`, `api_key_ref`, timeouts) | Admins | API (feed for staat-mcp), admin pages |
| `catalog_tools` | One tool: arguments (JSON Schema), the call (method, path, templates, `select`, errors, SSE), description sections, classification, `app` | Admins | As above |
| `catalog_apps` | An MCP app: `title`, `html_url`, `display`, `tools` it may call | Admins | As above |
| `catalog_revisions` | Every published spec of a backend, tool or app, numbered | API on publish | History, restore |
| `skills` | A skill's draft and the revision agents get | Admins | Admin pages |
| `skill_revisions` | Every published skill bundle, immutable | API on publish (insert only) | The agent's skills middleware, history |
| `agent_skill_defaults` | Per agent id: the skills a new conversation starts with | Admins | The skills feed |
| `agent_prompts` | Per agent id (or `default`): the prompt template's draft and published spec | Admins | The prompt feed |
| `agent_prompt_revisions` | Every published prompt template | API on publish | History, restore |

#### Patterns and why

- **A whole spec in one JSONB column.** `draft` and `published` hold the complete spec. A new
  spec field needs no table change, and the API's Pydantic models are the one schema. The
  relational part is what needs it: names, versions, ownership and audit.
- **Draft and published side by side, plus an append-only history.** Admins edit without
  touching what agents get; the revisions table answers "what did agents get on that day" and
  makes rollback a restore.
- **Revisions have no foreign key to their record.** History survives a delete, a new record of
  the same name continues the numbering, and a skill revision that a conversation pinned keeps
  working after the skill is deleted.
- **`skill_revisions` is insert only** for the app's database user (`SELECT, INSERT`), because a
  conversation pins a revision by number and it must never change.
- **Audit columns.** `*_by` is the admin's Entra object id; `*_by_name` the display name at that
  time, for the UI to show.
- **Row ownership.** Every project query filters on the caller's `oid`.
- **Large texts stay out of lists.** A skill can be about 2 MB; the list, history and feed read
  only small values that PostgreSQL picks out of the JSON.

#### Operations

- `sql/schema.sql` is the source of truth and can be run again safely (`IF NOT EXISTS`). Run it
  with the search path set to `staat`.
- There is no migration tool. A later change is a reviewed `ALTER TABLE` statement run on each
  database (by hand or by the DBA), then added to `sql/schema.sql` and `app/models.py`. The tests
  build their tables from `sql/schema.sql`, so a broken file fails them.
- The app connects as its own user with `SELECT, INSERT, UPDATE, DELETE` on its tables (only
  `SELECT, INSERT` on `skill_revisions`), not as the tables' owner.
- When PostgreSQL is down, the project routes and `/readyz` answer 503 and the rest keeps working.
- The tests start a real PostgreSQL 16 per run with `pixeltable-pgserver` (no Docker) and give
  each test a schema of its own.

Detail: `agent-workspace-api: README.md`, "Database tables", and the comments in
`agent-workspace-api: sql/schema.sql`.

### The Agent Server's database

Owned by the core team; our code never touches it.

| Holds | Managed by |
|---|---|
| Assistants, threads (with their metadata, for example `m365_agent_id`), runs | The LangGraph Agent Server |
| Checkpoints: `checkpoints`, `checkpoint_blobs`, `checkpoint_writes`, `checkpoint_migrations` | LangGraph's PostgreSQL checkpointer |

The only link between the two databases is the thread id in `project_threads.thread_id`.

---

## 6. Contracts between the layers

Each seam has one owner and one written contract, tested on both sides where possible.

| From | To | Contract | Defined in | Tested by |
|---|---|---|---|---|
| API | staat-mcp | `GET /api/catalog/published`: `{version, backends, tools, apps, context}`, a tool as a `ServedTool` | `agent-workspace-api: app/schemas.py` | The shared example `tests/data/catalog.example.json` in both repos; each keeps a copy of the other's (`catalog.mcp.example.json`, `catalog.api.example.json`) |
| API | Agent | The skills feed and one revision | `agent-workspace-api: app/schemas.py` (`SkillSpec`) | `agent-workspace-api: tests/data/skills.example.json`, for the agent's tests too |
| API | Agent | The prompt feed `{version, agentId, template, text}` | `agent-workspace-api: app/api/routes/prompts.py` | API tests |
| API | Chat app | Every route the UI calls | `agent-workspace-api: app/schemas.py` (camelCase JSON) | zod schemas next to each feature (`projectSchema.ts`, `catalogSchema.ts`, `skillSchema.ts`, …) |
| Agent | Chat app | Run input, streamed state, interrupts, tool result shapes | [The agent's contract](#the-agents-contract) | `agent-workspace-agents` tests; the UI's transcript and interrupt tests |
| staat-mcp | Chat app and other hosts | MCP tools, `ui://staat/<name>` resources, `_meta.ui.resourceUri`, `_meta["staat/tools"]`, `_meta["staat/display"]` | `staat-assist-mcp-poc: src/staat_mcp/catalog/apps.py` | The chat app's `mcp-apps` tests, the App catalog's Test |
| MCP app page | Host | MCP Apps: the host hands the page the tool's input and result; the page calls tools and asks for a display mode through the host | `@modelcontextprotocol/ext-apps` | Page tests in `apps/staat-mcp-apps` |
| staat-mcp | Backends | Templates `${args.x}`, `${context.x}`, `select`, errors | `staat-assist-mcp-poc: src/staat_mcp/catalog/specs.py` | MCP tests; the UI's request preview uses the same cases |

**Release order.** The MCP server refuses a catalog record with a field it does not know and
skips it. So:

- A field **added** to `ServedTool`: release `staat-mcp` first, then the API.
- A field **removed** from `ServedTool`: release the API first, then `staat-mcp`.
- A field added to `ToolSpec` only (for authors and the register) never reaches the MCP server and
  needs no MCP release.
- A table change: run the SQL on each database before deploying the API that uses it.
- A new context variable is a change in the API's `config.yaml` only.

---

## 7. Security

### Identity: four app registrations

| App registration | Exposes | Needs | Tokens for it come from |
|---|---|---|---|
| Chat app (single-page application) | Nothing | Delegated permissions on the three APIs below, with consent. Redirect URI `/redirect.html` | – |
| Agent Server (core team) | Its scope | Whatever the harness needs to call `staat-mcp` for the user | The chat app |
| `agent-workspace-api` | `api://<client id>/access_as_user`; the GPN as an optional claim | A client secret only for on-behalf-of (Microsoft 365 agents, Graph) | The chat app (user), `staat-mcp` and the agent (app-only) |
| `staat-mcp` | `api://<client id>/access_as_user`; the GPN claim | A client secret; delegated permissions on each `obo` backend; application permissions for `app` backends and for the API (`catalog.scopes`) | The agent and the chat app (user) |

### Controls

- **Every service validates every token**: signature, tenant, expiry, audience and scope. The
  API also needs the user's `oid` and its own scope, so a service's app-only token is refused
  except on the three feeds. Neither the API nor the reference Agent Server has a switch to turn
  the check off; `staat-mcp`'s `auth.enabled: false` is for local development only.
- **The agent acts only as the user.** Backends get a token issued for them for that user (OBO),
  never the user's own token (except `passthrough`). Values that identify the user (GPN, email)
  come from context variables filled from the validated token, never from tool arguments.
  Publishing refuses a template value that mixes a context variable with an argument, which could
  widen a filter on the user's GPN.
- **Who may change what.** Two GPN lists: the API's `catalog.admin_users` (edit and publish the
  catalog, skills and prompts) and `staat-mcp`'s `catalog.admin_users` (run a draft with
  `POST /catalog/test`; empty in production). Changing a list is a config change and a restart.
- **No secrets in the catalog.** A backend names the MCP server's secret (`api_key_ref`), never
  its value. Secrets are environment variables or App Service settings, never committed.
- **Admins choose where tokens go.** A tool decides where the MCP server sends a user's token, so
  only admins may change tools. `catalog.allowed_hosts` can restrict the hosts a backend or app
  may name.
- **Approval before acting.** Tools classified ACT should be in the harness's
  `HumanInTheLoopMiddleware`. The prompt can only ask the model to wait.
- **Sandboxes in the browser.** An MCP app runs in an iframe with an origin of its own, under the
  CSP its resource asks for, without access to the chat, its storage or the sign-in, and may call
  only the tools its app lists. An HTML document from the model is shown with `srcdoc`, without
  scripts, forms or same origin, after a CSP is put first and scripts, `<base>`, `<link>` and
  frames are removed. Remote images in model output are shown as links, never loaded. Files are
  downloaded with the API token, never from a URL an agent names.
- **Backend calls.** Path parameters are percent-encoded; redirects are not followed.

### Caveats to know

- **Any app in the tenant that can get a token for the API can read the published catalog,
  skills and prompts** (the feeds accept app-only tokens without a role). Never put a secret in a
  skill or a prompt. Setting the API's enterprise application to "Assignment required" limits
  this to assigned apps.
- `staat-mcp`'s `tls.verify` defaults to `false` (for TLS-inspecting proxies) and is logged
  loudly; `config.azure.yaml` sets it to `true`. Use the corporate CA bundle where possible.
- MSAL in the API does not cache on-behalf-of tokens, so it is called once per request.

---

## 8. Deployment and environments

```mermaid
flowchart LR
    subgraph azure["Azure, our subscription"]
        subgraph appsvc["App Service, Linux"]
            web["Chat app<br/>static build, zip deploy"]
            pagesS["MCP app pages<br/>static build for their own origin,<br/>old assets kept"]
            apiS["agent-workspace-api<br/>Python 3.12, sh startup.sh<br/>zip full or app"]
            mcpS["staat-mcp<br/>Python 3.13, uvicorn<br/>zip full or app"]
        end
        pg[("Azure Database for PostgreSQL<br/>schema staat")]
    end
    subgraph coreT["Core team"]
        asS["Central LangGraph Agent Server<br/>our agent on the harness"]
        cpg[("PostgreSQL<br/>threads and checkpoints")]
    end
    entra["Entra ID"]
    be["STAAT backends"]
    browser(["Browser"]) --> web
    browser --> asS
    browser --> apiS
    browser --> mcpS
    browser -.-> pagesS
    asS --> cpg
    asS --> mcpS
    asS --> apiS
    mcpS --> apiS
    mcpS --> be
    mcpS --> pagesS
    apiS --> pg
    web -.-> entra
    apiS -.-> entra
    mcpS -.-> entra
```

| Service | How it is deployed | Settings | Health |
|---|---|---|---|
| Chat app | `python scripts/deploy_azure.py --app staat-command-center-app -g <rg> -n <app> --build` | `src/config/*.ts`, built in | – |
| MCP app pages | `python scripts/deploy_azure.py --app staat-mcp-apps -g <rg> -n <app> --build` (built for the App Service's origin, deployed without `--clean`) | `MCP_APPS_ORIGIN`, `apps.config.ts`. The endpoint must send CORS and cache headers (see its README) | – |
| `agent-workspace-api` | `uv run scripts/deploy_azure.py -g <rg> -n <app>`: a full zip (~35 MB) when packages change, else an app zip (~0.1 MB) | `config.yaml` + `config.prod.yaml` (`APP_ENV=prod`); `DATABASE_PASSWORD`, `ENTRA_CLIENT_SECRET` as app settings | `/healthz` (liveness), `/readyz` (database) |
| `staat-mcp` | `uv run scripts/deploy_azure.py -g <rg> -n <app>`, full or app zip | `config.azure.yaml` shipped as `config.yaml`; `STAAT_MCP__AUTH__CLIENT_SECRET` and any `STAAT_MCP__<SECTION>__<KEY>` as app settings | `/health`, with the catalog's state and version |
| Database | `sql/schema.sql` once, then reviewed `ALTER` statements | – | `/readyz` |
| Agent Server | The core team's process | – | – |

Every service must allow the chat app's origin in CORS (`cors_origins` in the API,
`server.cors_origins` in `staat-mcp`, `http.cors` on the Agent Server).

### Local development

| Port | What | Start |
|---|---|---|
| 5173 | Chat app | `pnpm install && pnpm dev` (needs `src/config/auth.config.ts` filled in) |
| 5174 | MCP app pages with sample data | `pnpm nx dev staat-mcp-apps`, then `http://localhost:5174/<page>/` |
| 2024 | Reference Agent Server | `agent-workspace-agents`: `uv run --env-file .env langgraph dev --no-browser` |
| 8000 | `agent-workspace-api` | `uv run fastapi dev` |
| 8001 | `staat-mcp` | `STAAT_MCP__SERVER__PORT=8001 uv run staat-mcp serve --reload`, with `catalog.enabled: true` |
| 9000 | Mock backends | `staat-assist-mcp-poc`: `uv run dev/mock_backend.py` |
| 3001 | A local MCP server for the pages, to try them in a real host | `pnpm --filter @staat-app/staat-mcp-apps mcp-server` |
| 6274 | MCP Inspector | `npx @modelcontextprotocol/inspector` |

Seed data for a full local path: `agent-workspace-api: sql/seed_catalog_staat.sql` (backends
pointing at the mock on :9000), then `seed_catalog_hello_app.sql`, `seed_catalog_contacts_app.sql`,
`seed_catalog_user_profile.sql` and `seed_skill_m365_agent.sql` as needed (each file's header
says what it does).

---

## 9. Technology choices and why

Reasons marked *(repo)* are written down in a repository; the rest is the reasoning behind the
design, recorded here.

### Platform

| Choice | Why | The usual alternative |
|---|---|---|
| **LangGraph and the LangGraph Agent Server** (core team's harness) | Durable threads: every step is checkpointed, so a run can pause for an approval and resume later, on any replica, and the UI can show any thread's history. Interrupts are built in, for human-in-the-loop. The Agent Server gives a standard REST and streaming API (assistants, threads, runs) with an official React client (`useStream`), so the UI needs no backend of its own for chats. LangChain 1.x middleware keeps cross-cutting behaviour (skills, approvals) out of each agent's graph. It is the core team's standard, so our agents run on their server | A hand-written loop on a model SDK, or another agent framework: we would build persistence, interrupts, the streaming API and the hosting ourselves, outside the core team's platform |
| **A ReAct loop** | Advisor questions are open-ended; the model chooses the next tool from what it has learned so far. Skills give it the workflow ("search, ask which client, then get the document") without a fixed graph per use case | A fixed workflow graph per use case: more predictable, but each new workflow is a code release. Where a step must happen (approval) it is enforced in middleware |
| **MCP for tools** | One open protocol for every client: our agents, our chat (MCP apps), Microsoft 365 Copilot, Claude, VS Code. Tools live in their own service, so they change without an agent release, and authentication per call (OBO), logging and error text are in one place | Tools as Python functions inside the agent: tied to the agent's release and the core team's server, and usable by no other client |
| **MCP Apps** for UI in tool results | A standard that other hosts render too; the page runs sandboxed and holds no token | Views only our chat can show. We keep those too (the tool-ui registry) for chat-only views |
| **Tools as data (the catalog)** *(repo)* | A tool that is one backend call needs no code: an admin publishes it and agents get it within seconds, with checks, revisions and a register for governance. Tools with logic stay in code | Every tool in code: a release per tool, and no governance record |
| **Skills and prompt templates in the API** *(repo)* | They change without a release of the agent; revisions are pinned per conversation; the same draft, publish and history as the catalog | Skills as files in the agent or the MCP server: every change is a release |
| **Polling with ETag, no push** *(repo)* | No coupling: the API never calls the MCP server or the agent, and the MCP server never reads the database. Replicas stay stateless; an unchanged feed costs a 304 | Push or a message bus: faster by a few seconds, but services that must know each other, and state to keep |
| **Microsoft Entra ID with a token per service** | The company's identity. Validation in each service and OBO to the backends keep the user's own access rights end to end | A shared secret or a service account: the backends could no longer tell who the user is |

### API (`agent-workspace-api`)

| Choice | Why *(repo: README "Library choices")* | The usual alternative |
|---|---|---|
| FastAPI | The standard for typed async APIs in Python; OpenAPI docs for free | Flask, Django REST: no async types end to end |
| Pydantic 2, pydantic-settings (YAML) | FastAPI's own; typed settings that refuse a missing or misspelt key | Dynaconf, Hydra |
| PostgreSQL with JSONB specs | Relational where it matters (names, versions, ownership, constraints), JSON where specs evolve; one database for everything | A document database: weaker constraints and transactions; a column per spec field: a migration per field |
| SQLAlchemy 2 (async) + psycopg 3 | The standard toolkit; psycopg 3 is one driver for sync and async code | SQLModel: tried and left out, the type checker then needs `col(...)` around most columns |
| SQL files, no migration tool | The app's database user only reads and writes rows; schema changes are reviewed statements a DBA can run; JSONB makes them rare | Alembic: the app's user would need DDL rights, or a second pipeline |
| PyJWT + `HTTPBearer` | Microsoft's guidance is to validate the token in the API; python-jose is unmaintained | – |
| MSAL Python | Microsoft's library for on-behalf-of | – |
| FastMCP's OpenAPI parser | The same parser the MCP server uses; resolves `$ref`s and flattens parameters into one schema | Our own code on openapi-pydantic |
| jmespath, jsonschema, Jinja (sandbox) | The reference libraries for the catalog's checks and the prompt templates | – |
| uv, Ruff, ty, pytest, pixeltable-pgserver | Fast, current standards; a real PostgreSQL in tests without Docker | pip/Poetry, mypy, testcontainers |

### MCP server (`staat-mcp`)

| Choice | Why *(repo: ARCHITECTURE.md)* | The usual alternative |
|---|---|---|
| FastMCP 4 | Providers for dynamic tools (`CatalogProvider`), one mounted server per domain, token verification (`RemoteAuthProvider`, `AzureJWTVerifier`), skills and resources | The low-level MCP SDK: all of that would be ours to write |
| Stateless Streamable HTTP | Any replica serves any request; no session affinity | Sessions: affinity, and state lost on restart |
| Own `TokenBroker` on MSAL | Only validates tokens (no OAuth proxy), takes scopes per backend from configuration or the catalog, honours `tls.verify`, turns Entra errors into hints | FastMCP's `EntraOBOToken`, which needs the full `AzureProvider` OAuth proxy |
| One pooled `httpx2` client | REST and SSE, timeouts, one place for logging and error mapping | A client per call |
| structlog | Our code, FastMCP, uvicorn, MSAL and httpx2 log in one format, with `request_id` on every line | Plain logging |
| Only one middleware of our own | FastMCP's error, logging, retry, caching and rate-limit middlewares are left out on purpose: they hide the agent's error message, duplicate our logging, could run a POST twice, cache client data, or belong at the gateway | – |

### UI (`agent-workspace-ui`)

| Choice | Why | The usual alternative |
|---|---|---|
| React 19, Vite 8, TypeScript | A static SPA is all we need: sign-in, data and chats come from APIs, so no server rendering. Vite builds fast and splits pages | Next.js: a server to run and secure for no gain here |
| Mantine 9 (with `@mantine/charts`, `mantine-datatable`) | Complete components, hooks, charts and tables in one library, themed once for the UBS brand in `libs/brand` | A mix of libraries with their own styling |
| `@langchain/langgraph-sdk` (`useStream`) | The Agent Server's official client: streaming, thread state, interrupts | Our own SSE client for the run API |
| TanStack Query | Server data outside the chat stream: caching, retries, invalidation after a change | Hand-written fetch and state |
| zod | Every API response is checked at the boundary | Trusting the JSON |
| MSAL Browser / React | Microsoft's library: silent renewal, the v5 redirect bridge | – |
| `@modelcontextprotocol/ext-apps`, `client` | The MCP Apps standard for the pages and the chat's sandbox bridge | Our own iframe protocol |
| mermaid, Recharts, marked, CodeMirror 6 | Diagrams, charts, streaming markdown and the editors, each loaded only when needed | – |
| pnpm + Nx monorepo | The chat app and the MCP apps share the brand, sign-in, API client and logging as libraries; Nx runs only what a change affects, cached. Versions are pinned once (`catalog:`), at least 15 days old, with no install script that was not allowed | Separate repositories: copies of shared code and drifting versions |
| Vitest, Testing Library, an architecture test | Fast tests in the Vite toolchain; the folder rules checked on every run | Rules in a wiki |

---

## 10. For React developers

**Start with:** the [chat app README](../apps/staat-command-center-app/README.md) (what the app
does), [architecture.md](../apps/staat-command-center-app/docs/architecture.md) (how the code is
organised), then flows [D4](#d4-one-chat-turn-end-to-end), [D9](#d9-asking-the-user-approvals-and-input)
and [D10](#d10-an-mcp-app-in-the-chat) above. [AGENTS.md](../AGENTS.md) holds the rules every
change follows, for people as for coding agents.

**Rules that are checked** (`src/test/architecture.test.ts`):

- Imports go one way: `app/` → `features/` → common folders (`api`, `auth`, `config`, `ui`, `lib`).
- Features import each other only along `FEATURE_DEPS`.
- A feature is one flat folder, split by part, never by kind. No barrel files; file names say
  what they hold.
- Libraries are imported by package name and file (`@staat-app/brand/theme`), never by path.

| To | Do |
|---|---|
| Add a page or feature | `src/features/<name>/`, a `lazy()` import in `app/App.tsx`, a route in `app/useRoute.ts`, a link in `app/sidebar/Sidebar.tsx`, a `FEATURE_DEPS` line if it builds on another feature |
| Show a tool's result in a view of its own | A component and its zod schema in `features/tool-ui/<tool>/`, one entry in `features/tool-ui/registry.tsx` (`renderResult`, `input.render` for a tool that asks the user, `renderApproval`) |
| Add a kind of rich block | A schema in `features/rich-content/blockSchema.ts`, a component in its own part, a case in `Blocks.tsx` |
| Add an MCP app | Copy `apps/staat-mcp-apps/pages/hello`, write the page with `useAppHost()`, then publish it in the App catalog (see the MCP apps README) |
| Add a tab to the "/" menu | One object in `CONTEXT_SOURCES` (`features/chat/contextSources.tsx`) |
| Call our API | `apiFetch` from `src/api/http.ts`, a zod schema and a `<feature>Api.ts` next to the feature, a TanStack Query hook |
| Change the chat UI | Read "Rendering long answers and large tool results" in architecture.md first |

**Checks** (from the repository root; [AGENTS.md](../AGENTS.md) says which to run for which change):

```bash
pnpm --filter @staat-app/<project> exec vitest run <path>   # the test next to a small change
pnpm nx typecheck <project>                                  # new, moved or renamed files, cross-folder imports
pnpm nx affected -t typecheck test                           # a change in a library
pnpm nx run-many -t typecheck test build                     # before a pull request
```

**Good to know:** the chat app needs an Entra ID sign-in, so it cannot run without its
configuration. An MCP app page can: `pnpm nx dev staat-mcp-apps`. Adding a dependency is agreed
first, and shared versions go in the `catalog:` of `pnpm-workspace.yaml`.

---

## 11. For Python developers

### API (`agent-workspace-api`)

```bash
uv sync && cp .env.example .env      # set DATABASE_PASSWORD
uv run fastapi dev                   # http://localhost:8000, docs at /docs
uv run ruff format --check && uv run ruff check && uv run ty check && uv run pytest
```

| To | Do |
|---|---|
| Add a route | Bodies in `app/schemas.py`; the route in `app/api/routes/` taking `user: CurrentUserDep` and `session: SessionDep`, filtering on `user.id`, `await session.commit()` after a change; include a new router in `app/main.py`; a test with the `api` fixture |
| Change a table | `ALTER TABLE` on each database, then `sql/schema.sql` and `app/models.py` |
| Call another API as the user | `token_on_behalf_of(user, scopes)` from `app/core/security.py`, once per request |
| Add a field to tools | `ToolSpec` only, if only authors need it. `ServedTool` too, if the MCP server needs it: release the MCP server first ([release order](#6-contracts-between-the-layers)) |
| Write async code | Inside `async def`, only `await` async libraries; anything blocking goes in a plain `def` (FastAPI runs it on a worker thread). Ruff's `ASYNC` rules catch the common mistakes |

Detail: `agent-workspace-api: README.md`, "Adding a route", "Code quality", "uv in short", "Tests".

### MCP server (`staat-mcp`)

```bash
uv sync && cp config.local.example.yaml config.local.yaml
uv run dev/mock_backend.py                 # stand-in backends on :9000
uv run staat-mcp serve --reload            # http://localhost:8000/mcp
uv run staat-mcp check --probe             # config, tools, Entra ID, backend reachability
uv run fastmcp list http://localhost:8000/mcp
```

**Code tool or catalog tool?**

| The tool | Write it as |
|---|---|
| Is one backend call (REST, or SSE streamed back) | A catalog record: publish it in the Tool catalog, no release |
| Only opens an MCP app | A catalog tool without a backend |
| Needs logic: several calls, reshaping, validation | Code: `src/staat_mcp/features/<domain>.py` (copy `_template.py`, test like `test_orders.py`) |

Other how-tos in `staat-assist-mcp-poc: README.md`: "Add a backend", "Add a feature area", "Add a
skill" (prefer a skill in the API), "Write a streaming (SSE) tool", "Troubleshooting". Releases:
`release-instructions.md`.

Write tool descriptions and error messages for the model: what the tool does for the user, never
URLs, backend names or configuration. Raise `ToolError` with what happened and what to do next.

### Agent (on the harness)

- The harness is the core team's; agree changes to middleware behaviour with them.
- Meet [the agent's contract](#the-agents-contract): interrupt payloads, tool result shapes, the
  `skill_selection` input and the streamed `skill_*` state, CORS, thread ownership.
- Give the agent its id (`agentId`) and set the same id as `skillsAgentId` in the UI's
  `src/config/agents.config.ts`, so the Skills and Agent prompts pages and the "/" menu find it.
- Put ACT tools in `HumanInTheLoopMiddleware`.
- Try changes against `agent-workspace-agents`, the reference Agent Server (`langgraph dev` on
  :2024, with a scripted model and no keys by default). It serves the same REST API and validates
  Entra tokens the same way.

---

## 12. Cross-cutting concerns

| Concern | How |
|---|---|
| **Logging and tracing** | `staat-mcp`: structlog, one format for all libraries (`console` or `json`); every line of a tool call carries the same `request_id`, which goes to the backend as `x-request-id` and back to the agent as the error reference. Payloads and a full wire log are opt-in (`logging.payloads`, `logging.http_trace`); tokens show only as a tail. The chat app: the event inspector (raw run events and requests), `libs/logging` |
| **Errors** | API: `{"detail": "..."}`; a 422 lists every problem (`[{field, message}]` or `[{type, loc, msg}]`), without echoing the input. MCP: a `ToolError` written for the model, other exceptions masked. UI: `ApiError` with the API's text shown as it is |
| **Performance** | API: `async def` routes on an async session (plain `def` was slower and stalled at 256 clients); more load means more processes or instances. Feeds: ETag and 304. UI: the stream throttled to 50 ms, memoised transcript items, markdown parsed per block, diagrams drawn only once their fence closes |
| **Scaling** | API and `staat-mcp` are stateless and scale out. Each `staat-mcp` replica polls the catalog on its own, so replicas can differ for a few seconds; MSAL's token cache is per process |
| **Testing** | API: pytest on a real PostgreSQL (pixeltable-pgserver). `staat-mcp`: pytest without network or Entra ID; the catalog contract shared with the API. UI: Vitest + Testing Library, the architecture test, the MCP server's template cases. Agent: graphs tested directly with an in-memory checkpointer |
| **Configuration** | No hidden defaults: every key is in a committed YAML file (API, `staat-mcp`) or a TypeScript config file (UI); a missing or misspelt key stops the start with its name; secrets only in environment variables |

---

## 13. Known gaps and open items

| Item | Where | Effect |
|---|---|---|
| People search is a fake directory | `agent-workspace-api: app/directory.py` | Replace it with Microsoft Graph (on-behalf-of is ready) |
| The chat's file card calls `GET /api/files/{id}`, which the API no longer has | `features/rich-content/file/` and the chat README ("Makes a PowerPoint deck or an Excel workbook") vs `agent-workspace-api: app/api/routes/` (no `files` router; only stale `.pyc` files) | A tool that returns a `file` block shows a card whose download fails. Either restore the files routes or remove the block and its README rows |
| Cache and CORS headers for the MCP app pages are not configured in any repository | `apps/staat-mcp-apps` README, "How they are served" | Needed on the App Service that hosts the pages |
| Work IQ's agent fields are not verified | `agent-workspace-api: README.md`, "Microsoft 365 agents" | Check with workiq-proxy before relying on them |
| Schema changes are manual | `agent-workspace-api: sql/schema.sql` | Each database needs the reviewed `ALTER` statements run on it |
| The API's `Dockerfile` is not built or tested | `agent-workspace-api: Dockerfile` | Only for a later move to containers |
| No push of tool changes to agents | `staat-mcp` is stateless | An agent sees new tools the next time it lists them, usually its next session |
| The harness is not documented here | Core team | Its middleware order, its token exchange for `staat-mcp` and its checkpoint retention are theirs to describe |

---

## 14. Documentation map

Where to find the detail. "Covers" means the document is complete for that topic and this
document only summarises it.

| Document | Covers | Read it if you |
|---|---|---|
| [README.md](../README.md) | The monorepo: projects, run, build, test, deploy, dependency rules | Work in `agent-workspace-ui` |
| [AGENTS.md](../AGENTS.md) | Rules for changes and which checks to run | Change anything in `agent-workspace-ui` |
| [Chat app README](../apps/staat-command-center-app/README.md) | What the app does, configuration, Entra ID, My Agents, Tool catalog, App catalog, MCP apps in the chat, Skills, Agent prompts | Work on the chat app, or configure it |
| [Chat app architecture.md](../apps/staat-command-center-app/docs/architecture.md) | Project structure and import rules, how the client is built, rendering long answers, tests, versions | Write React code in the chat app |
| [MCP apps README](../apps/staat-mcp-apps/README.md) | Add an MCP app, how pages load and are served, what the MCP server does, publish, test | Build an MCP app |
| `apps/staat-command-center-app/docs/skills/` | The `rich-answers`, `m365-agent` and `office-presentations` skills to publish | Publish or change those skills |
| `agent-workspace-api: README.md` | Every route, configuration, the tool catalog and its checks, context variables, apps, the register, the agents' prompt, skills, Microsoft 365 agents, on-behalf-of, database tables, deploy | Work on the API or the data model |
| `agent-workspace-api: sql/schema.sql` | The tables, with a comment on each | Change or query the database |
| `staat-assist-mcp-poc: ARCHITECTURE.md` | Request flow, where tools come from, the catalog, skills, streaming, middleware, observability, scaling, security, layout | Work on the MCP server |
| `staat-assist-mcp-poc: README.md` | Run, configure, add a tool, backend, feature or skill, SSE tools, troubleshooting | Add or debug tools |
| `staat-assist-mcp-poc: release-instructions.md` | Azure App Service release of the MCP server | Release the MCP server |
| `agent-workspace-agents: README.md` | The reference Agent Server and the Agent checklist | Build or change an agent |
| This document | How the parts fit: flows, data, contracts, security, deployment, choices | Need the whole picture |

---

## 15. Glossary

| Term | Meaning |
|---|---|
| **Agent Server** | The LangGraph server that runs agents and keeps their threads: the core team's central one in production, `agent-workspace-agents` locally |
| **Assistant** | An agent as the Agent Server offers it: a graph with its configuration. The UI's agent chooser lists them |
| **Thread** | A conversation on the Agent Server; **run**: one execution of the agent on a thread |
| **Checkpoint** | A thread's saved state after a step, in PostgreSQL. It makes interrupts and resume possible |
| **Harness** | The core team's library on LangGraph: the ReAct loop and its middlewares |
| **ReAct** | Reason and act: the model alternates between thinking and calling tools until it can answer |
| **Middleware** | Code the agent runs around the model and tool calls (skills, approvals, prompt) |
| **Interrupt, HITL** | The agent pauses and waits for the user (human-in-the-loop): an approval or an input |
| **MCP** | Model Context Protocol: the open protocol between AI clients and tool servers |
| **MCP app** | A web page an MCP host shows a tool's result in, as the resource `ui://staat/<name>` |
| **Catalog** | The tools, backends and apps stored as data in the API and served by `staat-mcp` |
| **Backend** | A service a tool calls, with its base URL and sign-in mode |
| **ToolSpec, ServedTool** | A tool as its author writes it, and as the MCP server gets it (description with sections joined, classification left out) |
| **Action type** | READ (only reads), PREPARE (makes something that has no effect until a person acts), ACT (has an effect outside the conversation) |
| **Sensitivity** | The data classification of what a tool returns |
| **Skill** | Instructions an agent loads when it needs them: name, description, `SKILL.md`, files, linked tools |
| **Revision, pin** | A numbered, never-changing published version; a conversation pins the revision of each of its skills |
| **Context variable** | `${context.user_gpn}` and the like: filled by the MCP server from the validated token, never by the agent |
| **Feed** | A `/published` route polled with `If-None-Match`; 304 when nothing changed |
| **OBO** | On-Behalf-Of: exchanging the user's token for a token for another API, as the same user |
| **GPN** | The employee's global personnel number, a token claim (`user_gpn`); admin lists are lists of GPNs |
| **Register** | Every published tool and skill in the governance template's shape (`GET /api/catalog/register`) |
