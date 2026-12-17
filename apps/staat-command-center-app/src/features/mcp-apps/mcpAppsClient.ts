import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import type { CallToolRequest, CallToolResult } from "@modelcontextprotocol/client";
import { getToolUiResourceUri, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/app-bridge";
import { config } from "@/config";
import { type AppPage, displayOf, pageToolsOf } from "./appHosting";

/*
 * The chat's own MCP connection to staat-mcp, as the signed-in user: which tools have an app, the
 * apps' pages, and the tool calls a page makes. The agent has a connection of its own for the
 * model's calls. Loaded on first use, so the chat's first load does not carry the MCP client.
 */

type GetToken = () => Promise<string | undefined>;

/** staat-mcp's endpoint under its base URL (its server.path). */
const MCP_PATH = "/mcp";

let connection: { getToken: GetToken; client: Promise<Client> } | null = null;

/** One connection per signed-in session; a fresh token goes with every request. */
export function mcpClient(getToken: GetToken): Promise<Client> {
  if (connection?.getToken === getToken) return connection.client;
  const client = connect(getToken);
  connection = { getToken, client };
  // A failed connection is not kept: the next use tries again.
  client.catch(() => {
    if (connection?.client === client) connection = null;
  });
  return client;
}

async function connect(getToken: GetToken): Promise<Client> {
  if (!config.mcpServerUrl) throw new Error("mcpServerUrl is empty in src/config/api.config.ts.");
  const client = new Client({ name: "agent-workspace-chat", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL(`${config.mcpServerUrl}${MCP_PATH}`), {
    fetch: async (url, init) => {
      const headers = new Headers(init?.headers);
      const token = await getToken();
      if (token) headers.set("Authorization", `Bearer ${token}`);
      return fetch(url, { ...init, headers });
    },
  });
  await client.connect(transport);
  return client;
}

/** The MCP server's tools that have an app: tool name -> the app's ui:// resource. */
export async function listAppTools(getToken: GetToken): Promise<Map<string, string>> {
  const client = await mcpClient(getToken);
  const tools = new Map<string, string>();
  let cursor: string | undefined;
  do {
    const page = await client.listTools(cursor ? { cursor } : undefined);
    for (const tool of page.tools) {
      const uri = getToolUiResourceUri(tool);
      if (uri) tools.set(tool.name, uri);
    }
    cursor = page.nextCursor;
  } while (cursor);
  return tools;
}

/** An app's page: its HTML, the CSP it asks for, where the chat shows it at first, and the tools it may call. */
export async function readAppPage(getToken: GetToken, uri: string): Promise<AppPage> {
  const { contents } = await (await mcpClient(getToken)).readResource({ uri });
  const page = contents.find((content) => content.mimeType === RESOURCE_MIME_TYPE);
  if (!page || !("text" in page)) throw new Error(`${uri} is not an MCP app's page.`);
  const meta = page._meta as { ui?: { csp?: AppPage["csp"] } } | undefined;
  return { uri, html: page.text, csp: meta?.ui?.csp, display: displayOf(page._meta), tools: pageToolsOf(page._meta) };
}

/** A tool call a page makes through the chat: to the MCP server, as the user, not through the agent. */
export async function callTool(getToken: GetToken, params: CallToolRequest["params"]): Promise<CallToolResult> {
  return (await mcpClient(getToken)).callTool(params) as Promise<CallToolResult>;
}
