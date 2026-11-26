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
   * Which assistants the agent chooser offers, by assistant id or graph id.
   * Empty lists show every assistant the server returns.
   */
  assistants: {
    include: string[];
    exclude: string[];
  };
  /** Conversations listed in the sidebar. */
  threadListLimit: number;
  /** The event inspector in the header: raw run stream events and requests. */
  debugTools: boolean;
}

export const apiConfig: ApiConfig = {
  agentServerUrl: "http://localhost:2024",
  apiBaseUrl: "http://localhost:8000",
  assistants: {
    include: [],
    exclude: [],
  },
  threadListLimit: 30,
  debugTools: true,
};
