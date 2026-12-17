# Architecture

How the code is organised and built. What the app does and how to run it: [README](../README.md).

## Project structure

This app is `apps/staat-command-center-app` in a pnpm + Nx monorepo (see the
[repository README](../../../README.md)). What other apps share comes from the workspace libraries,
imported by package name (`@staat-app/<lib>/<file>`), never by path:

| Library | What this app uses from it |
|---|---|
| `libs/brand` | `theme` (the Mantine theme), `brand.css` (fonts, brand CSS variables), `postcss` (`postcss.config.cjs`) |
| `libs/auth` | `msal` (`createMsal`), `AuthProvider` (the sign-in gate), `SessionContext` (`getToken(scopes)`); `src/auth/` builds the per-service tokens of `useAuth()` on it |
| `libs/api-client` | `http` (`apiFetch` by URL, `ApiError`, `FieldProblem`, `errorFromResponse`), `queryRetry` |
| `libs/logging` | `logger` (`createLogger`); the app's logger is `src/lib/log.ts` |

Code moves into a library when a second app needs it, not before.

Code is grouped by feature: each feature is one folder. The import rules below are checked by
`src/test/architecture.test.ts`, which runs with the app's tests. They cover the app's own `@/…`
and relative imports; package imports (libraries included) are not checked.

```
src/
  main.tsx                   entry: config check, providers, render
  app/                       the shell: App.tsx (layout, the page and the chat window), useRoute.ts (URL),
                             liveChats.ts (the chats kept mounted), sidebar/
  features/agents/           agent chooser, My Agents page (ours and Microsoft 365), avatars, cards, the hooks
  features/threads/          threads hook and the chat row (ThreadLink, threadRow)
  features/chat/             a conversation: ChatView, transcript, composer, useAgentChat, the "/" menu, the "@" chooser
  features/tool-ui/          tool name -> UI: registry.tsx, plus email/, people/, knowledge/
  features/rich-content/     what an answer shows beyond text: blocks (blockSchema.ts), RichMarkdown;
                             parts table/, chart/, diagram/, image/, document/ (HTML documents),
                             file/ (Office files a tool made)
  features/projects/         project page, dialogs, hook, API calls and schema
  features/catalog/          the Tool catalog and the App catalog; parts spec/ (pure logic), editor/, test-panel/
  features/mcp-apps/         a tool call's MCP app: inline in the conversation or in the side panel (ToolApp,
                             AppPanelView), the sandboxed frame and its bridge, the chat's MCP client, and
                             AppPreview (an app opened by a test in the catalog)
  features/skills/           the Skills pages; parts editor/ and spec/ (pure logic)
  features/prompts/          the Agent prompts pages: one template per agent, and the text the API writes from it
  features/event-inspector/  the event inspector
  api/                       apiFetch for our API (http.ts: libs/api-client with apiBaseUrl) and the TanStack Query client
  auth/, config/             sign-in (libs/auth with this app's scopes: useAuth) and settings
  ui/                        BrandMark, CodePreview, toast, Markdown, CodeEditor
                             (CodeMirror 6), DiffView, entryUi (StateBadge, WhoWhen, Panel, CopyIcon),
                             SplitColumns (columns with a divider to drag; the widths are kept)
  lib/                       agent-server/ (LangGraph client, event log, types), format, leaveGuard, diff, log
  assets/, test/             logos and fonts; test setup and the architecture test
```

1. Code used by one feature lives in that feature. Generic code (no feature's domain) used by two
   or more goes in a common folder: widgets in `ui/`, functions and clients in `lib/`, the HTTP
   client in `api/`. A feature's domain code stays in it even when others use it (`AgentAvatar`,
   `useThreads`). Code that ties features together goes in `app/`.
2. Imports go one way: `app/` → `features/` → common folders (`api`, `auth`, `config`, `ui`, `lib`,
   `assets`, `test`). `main.tsx` imports only `app/` and the common folders.
3. Features import each other only along `FEATURE_DEPS`: chat → agents, tool-ui, skills,
   rich-content, mcp-apps; catalog → mcp-apps; skills → rich-content; threads → agents;
   projects → threads.
4. A feature is one flat folder (no `hooks/`, `utils/` or `components/`). A big one is split by
   part, never by kind (`tool-ui/email`, `catalog/editor`). Tool folders never import each other.
5. Inside catalog: CatalogPage → `editor/` → `test-panel/` → `spec/`. Parts may use the catalog
   root files except the pages (CatalogPage, CatalogList, CatalogPreview, StarterChooser,
   OpenApiImport); `spec/` imports nothing else of catalog; `test-panel/` never imports `editor/`.
6. File names say what they hold (`projectsApi.ts`, `catalogSchema.ts`), never `api.ts`,
   `types.ts`, `ui.tsx` or `index.ts` (one exception: `config/index.ts`, imported as `@/config`).
   No barrel files: import the file you mean. Tests and CSS modules sit next to their file.
7. A relative import names a file in the same folder (`./x`); everything else uses `@/…`.
8. Pages are lazy-loaded from `app/App.tsx`.

**Add a feature:** create `src/features/<name>/`; add a `FEATURE_DEPS` line if it builds on
another feature; add its page as a `lazy()` import in `app/App.tsx`, its route in
`app/useRoute.ts` and its link in `app/sidebar/Sidebar.tsx`.

**Add a tool renderer:** put the component (and its zod schema) in
`src/features/tool-ui/<tool>/` and add one entry to `features/tool-ui/registry.tsx`.

## How the client is built

- `src/features/chat/useAgentChat.ts`: wraps `useStream` from `@langchain/langgraph-sdk/react`
  (streaming, thread state, interrupts) and owns the answer/resume rules. It folds tool results into
  their calls (`features/chat/transcript.ts`) and classifies interrupts
  (`features/chat/interrupts.ts`). It uses the classic run endpoints (`/threads/{id}/runs/stream`),
  which every Agent Server version has, including the one in the core team's screenshot.
- `src/lib/agent-server/client.ts`: the LangGraph SDK `Client` with a per-request MSAL token
  (`onRequest`) and a tap that copies run stream events into the inspector.
- `src/api/http.ts`: the client for our own API (`apiFetch(path, …)`, on `apiFetch(url, …)` of
  `@staat-app/api-client/http`, which also has `ApiError`). Each feature keeps its
  calls and zod schemas next to it (`features/projects/projectsApi.ts` and `projectSchema.ts`,
  `features/tool-ui/people/peopleApi.ts` and `personSchema.ts`).
- Server data outside the chat stream (assistants, threads, projects, people search) is loaded
  with TanStack Query (`@tanstack/react-query`; client and retry rules in `api/queryClient.ts`).
  The hooks wrap `useQuery`/`useMutation`, so components never see the cache keys. After a
  change, invalidate the list instead of refetching by hand (`threads.refresh()`). Chat
  streaming stays with `useStream`.
- `src/features/agents/`: the chooser (`AgentPicker`), the My Agents page (`AgentsPage`), the
  assistants hook and the Microsoft 365 agents hook (`useM365Agents`, `GET /api/m365-agents`);
  `src/features/threads/`: the threads hook and the chat row (`ThreadLink`, `threadRow`).
- `src/app/sidebar/` (the sidebar) and `src/features/projects/` (project page, dialogs, `useProjects`).
  `useProjects` updates moves and deletes
  at once and reloads from the server if it refuses. Chats in projects are fetched by id
  (`/threads/search` with `ids`), since they can be older than the Recent page.
- `src/features/catalog/`: the Tool catalog pages, loaded only when opened, and the App catalog
  (`?catalog=apps`: a third kind next to tools and backends, with the same list, editor and
  publish; `spec/appResource.ts` is how the MCP server offers an app to hosts). They talk to our API
  (`catalogApi.ts`) and to the MCP server (`mcpApi.ts`); the zod schemas are in
  `spec/catalogSchema.ts`, the page URLs in `catalogRoute.ts` and the request preview (the MCP
  server's template rules) in `spec/template.ts`. The OpenAPI import (`OpenApiImport.tsx`) lists a
  spec's endpoints and turns one into a tool draft: our API reads and converts the spec
  (`/api/catalog/openapi/operations`, `/api/catalog/openapi/tool`), and the draft is saved as usual.
  The description an agent reads is written by our API alone, from the draft's description and its
  sections (Use when, Not for, Prerequisites, Returns): the editor asks `POST /api/catalog/tools/check`
  as the draft changes (`useToolCheck`) and shows the served description, its length and the
  publish problems (`spec/checks.ts` adds them to the local checks). The Test panel posts that
  served tool to the MCP server, never the draft. The choices of Action type and Sensitivity come
  from `GET /api/catalog/options`; the register download from `GET /api/catalog/register`.
- `src/features/skills/`: the Skills pages, loaded only when opened, with the tool catalog's edit
  rights. They copy the catalog's split: `skillsApi.ts` and `skillSchema.ts` (our API's
  `/api/skills`), `useSkills.ts` (queries and actions), `skillsRoute.ts` (the page URLs), the
  list, `NewSkillDialog.tsx`, `AgentDefaults.tsx`, a skill's page in `editor/` (it opens to read,
  `SkillOverview.tsx`; Edit opens the editor: files column, SKILL.md pane in CodeMirror,
  inspector; then Changes, History, the References drawer and the "/" suggestions in
  `referenceCompletions.ts`) and the pure checks, SKILL.md assembly, bundle diff and
  references (`skillReferences.ts`: what to list, insert and link) in `spec/`. Generic pieces the
  catalog uses too live in `ui/` and `lib/`. The catalog's "Used by skills" makes its own call to
  `/api/skills` (`catalogApi.ts`), so neither feature imports the other. For the same reason the
  skills pages make their own calls to the catalog's API: the tools with the description the API
  wrote for the agent, and `POST /api/catalog/classification` for a skill's action type and
  sensitivity (the highest of its linked tools).
- `src/features/prompts/`: the Agent prompts pages, loaded only when opened, with the tool
  catalog's edit rights. A template per agent (its id as it sends it to our API, or `default`)
  writes the part of the agent's system prompt about its tools and skills; our API renders it
  (`/api/prompts`). `promptsApi.ts` and `promptSchema.ts`, `usePrompts.ts` (the list holds every
  template with its draft; the preview asks `POST /api/prompts/preview` a moment after the typing
  stops), `promptsRoute.ts`, `promptRows.ts` (pure: which template writes whose prompt, the
  API's name and length rules), `PromptsList.tsx`, `PromptEditor.tsx` (the template beside the
  text, the fields a template may use, save / publish / unpublish / delete) and
  `PromptHistory.tsx` (Changes and History). It imports no other feature: `app/App.tsx` hands
  it the agents.
- The "/" menu in the composer (`src/features/chat/`): `slashQuery.ts` finds the `/query` before
  the caret (pure); `contextSources.tsx` holds `CONTEXT_SOURCES`, one object per tab (Skills from
  `usePublishedSkills` in `features/skills`, Contacts from `searchPeople`), each with its own
  `useItems` hook; `ContextMenu.tsx` is the generic popover (it renders the active tab's list in a
  child keyed by the tab) and `ContextChips.tsx` the chip row. A new tab (files, emails, …) is a
  new object in `CONTEXT_SOURCES`; the menu does not change. Skills belong to the conversation:
  `ChatView` keeps the change not sent yet and `skillSelection.ts` (pure) turns it and the
  streamed `skill_mode` / `skill_pins` into the chips and the `skill_selection` run input, sent
  only when changed. A contact belongs to one message: its name goes in the text and a reference
  in `additional_kwargs.references`. `useAgentChat.send(text, { references, skillSelection })`
  sends both; `useAgentChat` also returns the streamed `skills`. A message to a Microsoft 365
  agent (`send(text, { m365Agent })`) starts with a line that names it for the relay's model and
  pins the `m365-agent` skill (`m365Message.ts`, pure); `buildTranscript` hides that line and
  keeps the agent on the user item. `m365Chat` is the agent the whole chat is with (the thread's
  metadata). The "@" chooser (`AgentChooser.tsx`, a dialog; `@` opens it by the `slashQuery.ts`
  rules) lists the Microsoft 365 agents: "ask here" puts the agent on the next message only, and
  only the chat's own agent once it has one (`chatAgentId`); "new chat" calls `onNewM365Chat`,
  and `App` gives the text to the new chat's session as its draft.
- `src/features/tool-ui/registry.tsx`: **tool name → UI**. To add a renderer for a tool, add an
  entry with `renderResult`. For a tool that asks the user, add `input.render` (calls
  `respond(result)`). To customise an approval, add `renderApproval`. What a tool shows the user is
  rendered by `features/chat/ToolOutput.tsx`; its step in the "Reasoning and tool calls" group by
  `features/chat/ActivityGroup.tsx`, whose details (`features/chat/ToolCallDetails.tsx`) hold the
  raw call. Tools without an entry appear only in the group, named from the tool name (`search_drs`
  → "Search Drs").
- `src/features/rich-content/`: tables, charts, diagrams and images in a conversation. A
  **block** is one of them as data (`blockSchema.ts`, zod: `table`, `chart`, `diagram`, `image`,
  `file`).
  A block reaches the user in two ways. The model writes it in its answer: `RichMarkdown.tsx`
  is `ui/Markdown` with extensions, where a markdown table becomes `table/MarkdownTable.tsx`,
  a ` ```mermaid ` fence a diagram and a ` ```chart ` fence (JSON) a chart. Or a tool returns it:
  `{"ui": <block> | [<block>, ...]}` in the tool message's artifact (the model does not read
  it, so it may hold every row) or in its JSON result; `toolBlocks.ts` reads it and
  `features/chat/ToolOutput.tsx` shows it (`Blocks.tsx`) for a tool that has no view of its own
  in the registry. `table/DataTableBlock.tsx` (mantine-datatable) sorts, pages, copies for Excel
  and downloads CSV (`table/csv.ts`, which stops text from running as a formula);
  `chart/ChartBlock.tsx` (Recharts: `CartesianChart.tsx` for bars, lines and areas, `ShareChart.tsx`
  for a pie or donut) lets the reader switch between bars, lines and areas, point at a legend entry
  to pick a series out or click it to hide it, and has "Show data", the same rows as a table;
  `diagram/DiagramBlock.tsx` draws mermaid with `securityLevel: "strict"` in the app's own look
  (`diagramTheme.ts`), on a view that can be moved and zoomed (`DiagramCanvas.tsx`), opened large
  and saved as PNG or SVG (`diagramImage.ts`); a flowchart mermaid refuses is tried again as
  `mermaidRepair.ts` rewrites it (labels with brackets or quotes, a node called `end`), and
  the ">" of a label is written as `#gt;` because mermaid drops it from SVG text; a mermaid `pie` or `xychart-beta` is read as a
  chart block (`chart/mermaidChart.ts`) and drawn by `ChartBlock`; `image/ImageBlock.tsx`
  shows image data only (base64, 5 MB at most), never a URL; `file/FileBlock.tsx` is an Office
  file a tool made (a PowerPoint deck or an Excel workbook from the catalog tools
  `documents_create_presentation` and `documents_create_workbook`, which our API builds). Our API keeps the
  file and the block holds only its id: the card downloads it from `GET /api/files/{id}` with the
  user's API token (`file/filesApi.ts`), never from a URL, so the token cannot go to a host an
  agent names. The user opens it in the Office app from the browser's downloads (Office cannot
  send our token, so there is no "open in PowerPoint" link). The three libraries load with the
  first block that needs them (`lazyBlocks.tsx`, and `import("mermaid")`). A new kind of block
  is a schema in `blockSchema.ts`, a component in its own part and a case in `Blocks.tsx`.
  A ` ```followups ` fence at the end of an answer (one line per follow-up) becomes buttons that
  send the line (`followups/`): `Transcript.tsx` gives `FollowUpContext` the send action for the
  last turn and `null` for the turns before it, so only the newest answer offers them, and not
  while a run is active or waits for an answer. A ` ```html ` fence that holds a whole page
  (a doctype, `<html>` or `<body>`) is a card (`document/DocumentCard.tsx`); a snippet stays
  code. The card opens the page in `ChatView`'s panel (`DocumentPreviewContext`): beside the
  conversation, over it in a window narrower than 75em, and a docked window expands for it
  and docks again when it closes. Side by side the document takes half the width, from 420px to
  1100px (a page is seldom designed wider), and the conversation keeps at least 400px; the line
  between them can be dragged (`features/chat/DocumentDivider.tsx`, the width kept in this
  browser, a double-click resets it). The page is shown in an iframe with `srcdoc` and
  `sandbox="allow-popups allow-popups-to-escape-sandbox"` (no scripts, forms or same origin), after
  `prepareForPreview` (`document/htmlDocument.ts`) has put a content security policy first in its
  `<head>` (inline styles, `data:` images and fonts, nothing else), removed scripts, `<base>`,
  `<link>`, `<meta http-equiv>` and embedded frames, and made web links open in a new tab. There is
  no "open in a new tab" for the page: a `blob:` URL would run with the app's origin; Download
  saves the source. Without a chat (the skill editor) the card opens the page in a dialog.
  The skill editor's preview (`SkillPane.tsx`)
  uses `RichMarkdown` too, so an author sees a skill's examples as the user will; there the
  buttons do nothing. What the agents are told about all of this is the `rich-answers` skill,
  kept in `docs/skills/rich-answers/` (publish it on the Skills page); `skillExamples.test.ts`
  reads its examples as the chat would.
- The shell shows a page and a chat window (`app/App.tsx`, `App.module.css`). The page is Home
  (the agent chooser), a project's page or one of the catalog pages. The window covers the page
  ("full") or is docked beside it ("side"; under `sm` a bar under the page), and stays until the
  user closes it: going to a page docks it, and `ChatView` is never remounted for it, so an
  answer keeps streaming. The page under a full window stays mounted, hidden, with its unsaved
  edits. One chat is open at a time; a chat still answering when another is opened or the window
  is closed stays mounted, hidden, until its run settles (`app/liveChats.ts`), and its row says
  "answering". A reload or closing the tab still ends a run (`useStream` cancels it).
- URL: the page, then the chat: `agent=<assistant id>&thread=<thread id>` and `chat=side` when
  the window is docked. `?project=<id>` is a project page and
  `?agent=…&project=<id>` a new chat over it, filed in that project once the server creates it;
  `?catalog=…` is the tool catalog and `?skills…` the Skills pages (`app/useRoute.ts`, with
  `features/skills/skillsRoute.ts`: `?skills`, `?skills=agents`, `?skills&name=…[&file=…]` to
  read a skill, `&tab=edit[&file=…&refs=…]` its editor, `&tab=changes|history`).
  `?prompts` is the Agent prompts list and `?prompts&name=<agent id>[&tab=changes|history[&rev=…]]`
  one template (`features/prompts/promptsRoute.ts`).
  Conversations live on the Agent Server (`/threads/search`, newest first); which chat is in which
  project lives in our API.

What the agents must do for this UI (interrupt payloads, approvals, tool result shapes) is the
"Agent checklist" in `agent-workspace-agents`.

## Rendering long answers and large tool results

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
- A ` ```mermaid ` or ` ```chart ` fence is drawn only once its closing line is there
  (`closedFence` in `ui/Markdown.tsx`); while it streams it is a code block, so no diagram is
  drawn per token. The same holds for a fence inside a list item or in an answer rendered whole
  (`innerFence`: the block's source says whether the fence is closed). A ` ```followups ` fence shows nothing until then (`quietFences`). The `extensions` object given to `Markdown` is created once (`RichMarkdown.tsx`).
- A ` ```html ` document streams as a "Writing…" card (`streamingFences`, `openFence`), which
  reads its title with a pattern, not a parser; one still open when the run has ended (stopped,
  failed) is an "Unfinished" card that opens what arrived. The card of a closed one parses it once
  (`documentInfo`); the preview's `srcdoc` is built once per document, and only when it is opened.
- A tool's blocks are checked once per call (`blocksOf`, a `WeakMap` on the call). An artifact
  is never compared or printed: `sameCall` looks only at whether it has arrived.
- Raw text (tool call details, JSON fallback, inspector payloads) goes through `CodePreview`, which
  shows the first lines and a "Show all (size)" button instead of putting megabytes in the page.
- The event inspector subscribes only while open, renders the latest 500 rows, gets updates in
  batches, keeps full payloads for only the last 20 state and tool-result events, and builds
  "Copy" JSON on click.
- A chat that is not shown is still rendered as its answer streams. Only chats that are
  answering are kept (`nextLiveChats`); don't keep the others mounted. `ChatView` puts its
  scroll position back when it is shown again.

The transcript is not virtualised. Every message stays in the DOM, which is fine for normal
conversation lengths and keeps browser find (Ctrl+F) working.

## Tests

From the repository root:

```bash
pnpm nx test staat-command-center-app
                  # architecture rules (src/test/architecture.test.ts),
                  # transcript, interrupts, agent client, event log, projects API calls, sidebar grouping, route URLs,
                  # catalog: schemas, API and MCP calls (both 422 shapes), schema <-> property list,
                  # templates / request preview (the MCP server's own cases), live checks, test errors,
                  # the tool's sections and classification (the Basics form), the API's check of a draft,
                  # skills: API calls, route URLs, checks, SKILL.md, bundle diff, the editor's files column,
                  # the References drawer and the "/" suggestions,
                  # prompts: API calls, route URLs, which template writes whose prompt, the editor,
                  # chat "/" menu: /query rules, skill_selection, send with references, the composer,
                  # rich content: block schema, a tool's blocks, CSV and copy, sort order, chart data,
                  # the file card (download with the token, expired file),
                  # the markdown extensions (closed and streaming fence, table),
                  # HTML documents (card, the preview's page and what it removes)
pnpm nx test api-client   # the API client's 422 messages, apiFetch, the retry rule
pnpm nx build staat-command-center-app
                  # typecheck + production build (emits index.html and redirect.html)
```

## Versions (Dec 2026)

Shared versions are pinned once, in the `catalog:` of `pnpm-workspace.yaml`; a version must be
15 days old before pnpm installs it.

React 19.3, Vite 8, TypeScript 7, Mantine 9.8 (with `@mantine/charts` on Recharts 3, and
`mantine-datatable` 9), `mermaid` 11, `@langchain/langgraph-sdk` 1.17, `marked` 18.1,
`jmespath` 0.16 (the reference JMESPath for JavaScript; the catalog's Try select and select check),
`@azure/msal-browser` 5.30 / `@azure/msal-react` 5.8.

The newer `@langchain/react` hook uses the v2 streaming endpoints (`/threads/{id}/commands`,
`/threads/{id}/stream/events`). Switch to it once the core team's server lists them under
"Streaming" in its `/docs`; only `useAgentChat.ts` changes.
