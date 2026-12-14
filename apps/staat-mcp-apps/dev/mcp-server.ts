/**
 * A local MCP server for trying the pages in a real MCP Apps host (such as the ext-apps repo's
 * basic-host). It does what staat-mcp does in production:
 *
 * - reads mcp-apps.json from where the built pages are served (MCP_APPS_ORIGIN, else apps.config.ts),
 * - offers every page as a ui:// resource: the page's HTML, read from there, with that origin
 *   allowed for scripts, styles and fonts (`_meta.ui.csp.resourceDomains`),
 * - has a demo tool, hello_greet, whose result the hello page shows.
 *
 * Run, from the repository root:
 *   pnpm nx build staat-mcp-apps && pnpm nx preview staat-mcp-apps   # the pages, on :5174
 *   pnpm --filter @staat-app/staat-mcp-apps mcp-server                # this server, on :3001/mcp
 *
 * Node runs this file as it is (it strips the types): imports of our own files name the .ts file.
 */
import { createServer } from "node:http";
import { registerAppResource, registerAppTool, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import { localhostHostValidation, localhostOriginValidation, NodeStreamableHTTPServerTransport } from "@modelcontextprotocol/node";
import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { appsConfig } from "../apps.config.ts";
import type { McpAppsManifest } from "../mcpAppsManifest.ts";

const PAGES_ORIGIN = (process.env.MCP_APPS_ORIGIN || appsConfig.publicOrigin).replace(/\/+$/, "");
const PORT = Number(process.env.PORT || 3001);
const HELLO_URI = `${appsConfig.uriPrefix}hello`;

async function fetchOk(url: string): Promise<Response> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status} ${response.statusText}`);
  return response;
}

/** The pages as they are served now: a page added and rebuilt shows up without a restart. */
async function loadManifest(): Promise<McpAppsManifest> {
  return (await (await fetchOk(`${PAGES_ORIGIN}/mcp-apps.json`)).json()) as McpAppsManifest;
}

function createMcpServer(manifest: McpAppsManifest): McpServer {
  const server = new McpServer({ name: "staat-mcp-apps-dev", version: "0.1.0" });

  for (const page of manifest.pages) {
    const meta = { ui: { csp: { resourceDomains: [manifest.origin] }, prefersBorder: false } };
    registerAppResource(server, page.title, page.uri, { description: page.description, _meta: meta }, async () => ({
      contents: [{ uri: page.uri, mimeType: RESOURCE_MIME_TYPE, text: await (await fetchOk(`${PAGES_ORIGIN}${page.html}`)).text(), _meta: meta }],
    }));
  }

  registerAppTool(
    server,
    "hello_greet",
    {
      title: "Say hello",
      description: "Greets someone by name. The chat shows the greeting in the hello app.",
      inputSchema: z.object({ name: z.string().describe("Who to greet") }),
      outputSchema: z.object({ greeting: z.string(), servedAt: z.string() }),
      _meta: { ui: { resourceUri: HELLO_URI } },
    },
    async ({ name }) => {
      const greeting = { greeting: `Hello, ${name}!`, servedAt: new Date().toISOString() };
      return { content: [{ type: "text", text: greeting.greeting }], structuredContent: greeting };
    },
  );
  return server;
}

const validateHost = localhostHostValidation();
const validateOrigin = localhostOriginValidation();

createServer(async (req, res) => {
  // Hosts that run in a browser (basic-host) call this server from another localhost port.
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader("Access-Control-Expose-Headers", "Mcp-Session-Id");
  if (!validateHost(req, res) || !validateOrigin(req, res)) return;
  if (req.method === "OPTIONS") {
    res.writeHead(204).end();
    return;
  }
  if (new URL(req.url ?? "/", "http://localhost").pathname !== "/mcp") {
    res.writeHead(404, { "Content-Type": "text/plain" }).end("The MCP endpoint is /mcp\n");
    return;
  }

  let manifest: McpAppsManifest;
  try {
    manifest = await loadManifest();
  } catch (error) {
    const hint = "Serve the built pages first: pnpm nx build staat-mcp-apps && pnpm nx preview staat-mcp-apps";
    res.writeHead(503, { "Content-Type": "text/plain" }).end(`${(error as Error).message}\n${hint}\n`);
    return;
  }

  // Stateless: a server and a transport per request.
  const server = createMcpServer(manifest);
  const transport = new NodeStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on("close", () => {
    void transport.close();
    void server.close();
  });
  await server.connect(transport);
  await transport.handleRequest(req, res);
}).listen(PORT, "127.0.0.1", () => {
  console.log(`MCP server on http://127.0.0.1:${PORT}/mcp, pages from ${PAGES_ORIGIN}`);
});
