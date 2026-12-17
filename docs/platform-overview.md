# STAAT Command Center: platform overview

A short tour of the platform for any developer: what the parts are, how they talk to each other,
and where to read more. For full detail (every flow, the data model, the contracts between the
services, security and why each framework was chosen), see
[platform-architecture.md](platform-architecture.md).

## In one minute

- People chat with an AI agent, **STAAT-Claves-Agent**, in a web app, the **WebApp**.
- The agent answers with the help of **tools**. **STAAT-CC-MCP-Service** serves the tools and
  calls the business backends **as the signed-in user**, so people only see data they may see.
- Admins define tools, skills and prompts in the WebApp. **STAAT-CC-API-Service** stores them,
  and they reach the agent within seconds, **without a release**.
- Some tool results open a small page inside the chat, served by the **MCP WebApp**.
- Microsoft Entra ID signs everyone in; every call between the parts carries a token.

## The building blocks

| Name | What it does | Built with | Where |
|---|---|---|---|
| **WebApp** | The chat people use, plus the admin pages: tool catalog, app catalog, skills, agent prompts | React, TypeScript, Mantine | `agent-workspace-ui: apps/staat-command-center-app` |
| **MCP WebApp** | Small pages that show a tool's result inside a chat, in our WebApp or in other MCP hosts such as Microsoft 365 Copilot | React, static files | `agent-workspace-ui: apps/staat-mcp-apps` |
| **STAAT-Claves-Agent** | The AI agent: reads the request, picks and calls tools, writes the answer | LangGraph ReAct agent on the core team's harness library, run by their Agent Server | Core team's platform |
| **STAAT-CC-MCP-Service** | Serves the agent's tools over MCP (Model Context Protocol) and calls the backends as the user | Python, FastMCP | `staat-assist-mcp-poc` |
| **STAAT-CC-API-Service** | Stores what admins configure (tools, apps, skills, prompts) and the users' projects, and serves it to the other parts | Python, FastAPI | `agent-workspace-api` |
| **WorkIQ Proxy Service** | Lets STAAT-Claves-Agent use Microsoft Work IQ (chats with the user's Microsoft 365 agents) as the signed-in user | Python, FastAPI | `workiq-proxy` |
| **STAAT-PowerPlatform-Proxy-Service** | The proxy STAAT-CC-MCP-Service calls to reach Power Platform | – | Not in these repositories |
| **STAAT backends** | The business services the tools use: contacts, insights, assistant | – | Other teams |
| **PostgreSQL** | Two databases: one for STAAT-CC-API-Service (schema `staat`), and the Agent Server's own for conversations and checkpoints | PostgreSQL | Azure Database for PostgreSQL |

## Architecture

```mermaid
flowchart TB
    user(["User in a browser"])

    subgraph presentation["Presentation"]
        web["WebApp<br/>chat and admin pages"]
        mcpweb["MCP WebApp<br/>pages that show tool results"]
    end

    subgraph agentLayer["Agent"]
        agent["STAAT-Claves-Agent<br/>LangGraph ReAct agent<br/>on the core team's Agent Server"]
    end

    subgraph services["Our services"]
        mcp["STAAT-CC-MCP-Service<br/>the agent's tools, over MCP"]
        api["STAAT-CC-API-Service<br/>catalog, skills, prompts, projects"]
    end

    subgraph data["Data"]
        db[("PostgreSQL<br/>schema staat")]
        cp[("PostgreSQL<br/>conversations, checkpoints")]
    end

    subgraph downstream["Proxies and backends"]
        pp["STAAT-PowerPlatform-Proxy-Service"]
        be["STAAT backends<br/>contacts, insights, assistant"]
        wiq["WorkIQ Proxy Service"]
    end

    llm["Model API"]
    workiq["Microsoft Work IQ<br/>Microsoft 365 agents"]

    user --> web
    web -->|"chats, streamed answers"| agent
    web -->|"projects, admin pages"| api
    web -->|"MCP WebApp pages and their tool calls"| mcp
    web -.->|"shows in a sandboxed frame"| mcpweb
    agent -->|"tools, as the user"| mcp
    agent -->|"prompt and skills"| api
    agent -->|"Work IQ tools, as the user"| wiq
    agent --> llm
    agent --> cp
    mcp -->|"published tools, every 10 s"| api
    mcp --> be
    mcp --> pp
    mcp -.->|"page HTML"| mcpweb
    api --> db
    api -.->|"lists the user's Microsoft 365 agents"| wiq
    wiq --> workiq
```

Three ideas hold everywhere in this picture:

1. **The user's identity travels all the way.** The WebApp gets a token per service. The agent
   calls STAAT-CC-MCP-Service with the user's token, and the MCP service swaps it for a token for
   each backend, for the same user. Who the user is never comes from the AI model.
2. **Configuration is data, not code.** Tools, skills and prompts live in STAAT-CC-API-Service's
   database, so changing them needs no release.
3. **Services poll; nobody pushes.** The MCP service and the agent ask STAAT-CC-API-Service for
   what is published every few seconds. An unchanged answer costs almost nothing (an ETag: the
   server answers "not modified" without sending the content again). No service needs to know who
   reads its data.

## How a chat request flows

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant W as WebApp
    participant A as STAAT-Claves-Agent
    participant API as STAAT-CC-API-Service
    participant M as STAAT-CC-MCP-Service
    participant B as Backend
    U->>W: asks a question
    W->>A: starts a run and streams it
    A->>API: gets its prompt and skills, cached until they change
    A->>A: the model decides which tool to call
    A->>M: calls the tool with the user's token
    M->>B: calls the backend as the user
    B-->>M: data
    M-->>A: tool result
    A->>A: the model writes the answer, the state is saved as a checkpoint
    A-->>W: streams the tool steps and the answer
    W-->>U: answer with tables, charts or an MCP WebApp page
```

When a tool needs the user (to pick a person, or to approve an action such as sending an email),
the agent pauses, the WebApp asks the user, and the agent continues from its saved checkpoint.

## How tools, skills and prompts reach the agent

```mermaid
flowchart LR
    admin(["Admin"]) -->|"edits, tests, publishes"| web["WebApp<br/>Tool catalog, Skills,<br/>Agent prompts"]
    web -->|"save a draft, publish"| api["STAAT-CC-API-Service<br/>checks every draft,<br/>keeps every revision"]
    api --> db[("PostgreSQL<br/>schema staat")]
    mcp["STAAT-CC-MCP-Service"] -->|"polls the published tools"| api
    agent["STAAT-Claves-Agent"] -->|"polls skills and its prompt"| api
    agent -->|"lists and calls tools"| mcp
```

| What | What it is | Reaches the agent |
|---|---|---|
| **Tool** | One call to a backend, described for the model (name, description, arguments) | STAAT-CC-MCP-Service picks it up within 10 seconds. The agent sees it the next time it lists its tools |
| **App** | An MCP WebApp page that a tool's result opens | With the tool that opens it |
| **Skill** | Instructions the agent loads when a request needs them, such as "search the client, ask which one, then get the document" | The agent polls for published skills; a conversation keeps the revision it started with |
| **Agent prompt** | The part of the agent's system prompt about its tools and skills, written from a template | On the agent's next request |

Everything is saved as a draft first, checked when it is published, and kept as numbered
revisions, so any change can be rolled back.

## Security in short

```mermaid
flowchart LR
    user(["User"]) -->|"signs in once"| entra["Microsoft Entra ID"]
    entra -->|"a token per service"| web["WebApp"]
    web -->|"agent token"| agent["STAAT-Claves-Agent"]
    web -->|"API token"| api["STAAT-CC-API-Service"]
    web -->|"MCP token"| mcp["STAAT-CC-MCP-Service"]
    agent -->|"the user's token"| mcp
    agent -->|"the user's token"| wiq["WorkIQ Proxy Service"]
    mcp -.->|"On-Behalf-Of exchange"| entra
    wiq -.->|"On-Behalf-Of exchange"| entra
    mcp -->|"a token for each backend,<br/>for the same user"| be["Backends and proxies"]
    wiq -->|"a Work IQ token<br/>for the same user"| workiq["Microsoft Work IQ"]
```

- Every service checks every token: who issued it, who it is for, that it has not expired.
- **On-Behalf-Of** (OBO) swaps the user's token for one that another service accepts, for the same
  user. So backends see the real user and apply their own access rules.
- Only admins (listed by their GPN, the employee number in their token) may change tools,
  skills and prompts.
- Secrets never go into the catalog: a tool names a secret that STAAT-CC-MCP-Service holds.
- MCP WebApp pages run in a sandboxed frame. They hold no token and may call only the tools their
  app lists.

## Where the data lives

| Store | Holds | Owned by |
|---|---|---|
| PostgreSQL, schema `staat` | Tools, backends, apps, skills, prompt templates (each with drafts and revisions), users' projects | STAAT-CC-API-Service |
| PostgreSQL of the Agent Server | Conversations (threads), runs, checkpoints of the agent's state | The core team's Agent Server |
| Browser | Sign-in state and view settings (such as panel widths); no business data | WebApp |

The two databases share one value: a conversation's thread id, which a project refers to. The
tables and their relations are drawn in
[platform-architecture.md, "Data architecture"](platform-architecture.md#5-data-architecture).

## Technology at a glance

| Part | Technology |
|---|---|
| WebApp, MCP WebApp | React 19, TypeScript, Vite 8, Mantine 9, TanStack Query, zod, MSAL; a pnpm + Nx monorepo |
| STAAT-Claves-Agent | LangGraph 1.2, LangChain 1.5, the core team's harness, the LangGraph Agent Server |
| STAAT-CC-MCP-Service | Python 3.13, FastMCP 4, MSAL, httpx2, structlog |
| STAAT-CC-API-Service | Python 3.12, FastAPI, Pydantic 2, SQLAlchemy 2 (async), psycopg 3 |
| WorkIQ Proxy Service | Python 3.12, FastAPI |
| Data | PostgreSQL |
| Identity | Microsoft Entra ID |
| Hosting | Azure App Service; the agent on the core team's Agent Server |

Why these were chosen: [platform-architecture.md, "Technology choices and why"](platform-architecture.md#9-technology-choices-and-why).

## Running it locally

| Port | Part | Start it with |
|---|---|---|
| 5173 | WebApp | `pnpm install && pnpm dev` (needs its sign-in settings first) |
| 5174 | MCP WebApp, with sample data | `pnpm nx dev staat-mcp-apps` |
| 2024 | A stand-in for the Agent Server | `agent-workspace-agents`: `uv run --env-file .env langgraph dev --no-browser` |
| 8000 | STAAT-CC-API-Service | `agent-workspace-api`: `uv run fastapi dev` |
| 8001 | STAAT-CC-MCP-Service | `staat-assist-mcp-poc`: `STAAT_MCP__SERVER__PORT=8001 uv run staat-mcp serve --reload` |
| 9000 | Stand-in backends | `staat-assist-mcp-poc`: `uv run dev/mock_backend.py` |

WorkIQ Proxy Service also starts on port 8000 (`uv run fastapi dev`); give it another port
(`--port`) when STAAT-CC-API-Service runs too.

## Names in code and in the other documents

The repositories and the detailed documents use older names. They mean the same thing:

| Name here | Repository | Also called |
|---|---|---|
| WebApp | `agent-workspace-ui: apps/staat-command-center-app` | chat app, `staat-command-center-app` |
| MCP WebApp | `agent-workspace-ui: apps/staat-mcp-apps` | MCP apps, `staat-mcp-apps` |
| STAAT-Claves-Agent | Core team's platform (local stand-in: `agent-workspace-agents`) | the agent, the assistant |
| STAAT-CC-MCP-Service | `staat-assist-mcp-poc` | `staat-mcp`, the MCP server |
| STAAT-CC-API-Service | `agent-workspace-api` | our API, `agent-workspace-api` |
| WorkIQ Proxy Service | `workiq-proxy` | `workiq-proxy` |

## Where to go next

| You want to | Read |
|---|---|
| See every flow, the data model, the contracts and the security detail | [platform-architecture.md](platform-architecture.md) |
| Work on the WebApp | [its README](../apps/staat-command-center-app/README.md), then [its architecture.md](../apps/staat-command-center-app/docs/architecture.md) |
| Build an MCP WebApp page | [the MCP apps README](../apps/staat-mcp-apps/README.md) |
| Work on STAAT-CC-API-Service | `agent-workspace-api: README.md` |
| Work on STAAT-CC-MCP-Service | `staat-assist-mcp-poc: README.md`, then `ARCHITECTURE.md` |
| Know what the agent must do for the WebApp | `agent-workspace-agents: README.md`, "Agent checklist" |
| Work on WorkIQ Proxy Service | `workiq-proxy: README.md` |
