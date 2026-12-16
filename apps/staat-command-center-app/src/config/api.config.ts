/**
 * Where the app talks to. Edit this file; the app does not read environment variables.
 */
export interface ApiConfig {
  /**
   * Base URL of the LangGraph Agent Server (the API behind its /docs page:
   * /assistants, /threads, /threads/{id}/runs/stream, ...).
   */
  agentServerUrl: string;
  /**
   * Base URL of our own API (agent-workspace-api): people search and projects,
   * GET /api/people, /api/projects.
   */
  apiBaseUrl: string;
  /**
   * Base URL of the MCP server (staat-mcp): POST /catalog/test runs a tool draft as the
   * signed-in user, GET /health says which catalog version it serves, and /mcp gives the chat
   * the MCP apps of the tools the agent calls. Its server.cors_origins must include this app's
   * origin. Empty = the catalog pages work, but testing and "live on the MCP server" are off,
   * and the chat shows no MCP apps.
   */
  mcpServerUrl: string;
  /**
   * The agent's name for the MCP server: its key in the agent's MCP client config
   * (langchain-mcp-adapters' MultiServerMCPClient). The agent puts it before every tool of the
   * server (tool_name_prefix): the model sees and calls hello_greet as staat_hello_greet. The chat
   * shows a tool call's MCP app by it, and the Tool catalog shows the name the agent sees. Empty:
   * the agent uses the tools' own names (tool_name_prefix off).
   */
  mcpServerKey: string;
  /** The tool catalog pages (Backends, Tools). */
  catalog: {
    /**
     * After a publish, how long to watch the MCP server's /health for the new version.
     * It fetches the catalog every catalog.refresh_seconds (10 s by default), so a little more.
     */
    liveWaitSeconds: number;
  };
  /**
   * Which assistants the agent chooser offers, by assistant id or graph id.
   * Empty lists show every assistant the server returns.
   */
  assistants: {
    include: string[];
    exclude: string[];
  };
  /**
   * Microsoft 365 (Copilot) agents on the My Agents page. Our API lists them (GET /api/m365-agents,
   * through Work IQ). A chat with one runs on the relay assistant, which passes every message on.
   */
  m365Agents: {
    /** List them on the My Agents page. */
    enabled: boolean;
    /**
     * The assistant (id or graph id) that relays the chats to Work IQ: an agent with Work IQ's `ask`
     * tool, the `m365-agent` skill and its prompt part (docs/skills/m365-agent). Empty: the agents are
     * listed, but a chat with them can't be started yet. It is found even when `assistants.exclude`
     * lists it: exclude it when it only relays, so the agent choosers don't offer it.
     */
    relayAssistant: string;
  };
  /** Conversations listed in the sidebar. */
  threadListLimit: number;
  /** The event inspector in the header: raw run stream events and requests. */
  debugTools: boolean;
}

export const apiConfig: ApiConfig = {
  agentServerUrl: "http://localhost:2024",
  apiBaseUrl: "http://localhost:8000",
  // The MCP server's own default port is 8000 too; locally run it on 8001
  // (STAAT_MCP__SERVER__PORT=8001) next to our API.
  mcpServerUrl: "http://localhost:8001",
  mcpServerKey: "staat",
  catalog: {
    liveWaitSeconds: 30,
  },
  assistants: {
    include: [],
    exclude: [],
  },
  m365Agents: {
    enabled: true,
    relayAssistant: "workspace",
  },
  threadListLimit: 30,
  debugTools: true,
};
