/**
 * A local MCP server for trying the pages in a real MCP Apps host (such as the ext-apps repo's
 * basic-host). It does what staat-mcp does in production:
 *
 * - reads mcp-apps.json from where the built pages are served (MCP_APPS_ORIGIN, else apps.config.ts),
 * - offers every page as a ui:// resource: the page's HTML, read from there, with that origin
 *   allowed for scripts, styles and fonts (`_meta.ui.csp.resourceDomains`),
 * - has the samples' tools, as the catalog has them: hello_greet and show_contacts call nothing and
 *   open their page with their arguments (catalog tools without a backend), and contacts_search is
 *   a data tool without a page, which the contacts page calls itself (the app lists it).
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
import { searchClients } from "../pages/contacts/contactsMock.ts";

const PAGES_ORIGIN = (process.env.MCP_APPS_ORIGIN || appsConfig.publicOrigin).replace(/\/+$/, "");
const PORT = Number(process.env.PORT || 3001);
const HELLO_URI = `${appsConfig.uriPrefix}hello`;
const CONTACTS_URI = `${appsConfig.uriPrefix}contacts`;

async function fetchOk(url: string): Promise<Response> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status} ${response.statusText}`);
  return response;
}

/** The pages as they are served now: a page added and rebuilt shows up without a restart. */
async function loadManifest(): Promise<McpAppsManifest> {
  return (await (await fetchOk(`${PAGES_ORIGIN}/mcp-apps.json`)).json()) as McpAppsManifest;
}

/** What staat-mcp answers a catalog tool without a backend: a line for the agent, the arguments for the page. */
function opened(title: string, args: Record<string, unknown>) {
  return {
    content: [{ type: "text" as const, text: `Shown to the user in the app "${title}". What the app shows is not returned here.` }],
    structuredContent: args,
  };
}

function createMcpServer(manifest: McpAppsManifest): McpServer {
  const server = new McpServer({ name: "staat-mcp-apps-dev", version: "0.1.0" });

  for (const page of manifest.pages) {
    const meta = { ui: { csp: { resourceDomains: [manifest.origin] }, prefersBorder: false } };
    registerAppResource(server, page.title, page.uri, { description: page.description, _meta: meta }, async () => ({
      contents: [{ uri: page.uri, mimeType: RESOURCE_MIME_TYPE, text: await (await fetchOk(`${PAGES_ORIGIN}${page.html}`)).text(), _meta: meta }],
    }));
  }

  // The catalog's hello_greet (sql/seed_catalog_hello_app.sql of agent-workspace-api): no backend.
  registerAppTool(
    server,
    "hello_greet",
    {
      title: "Say hello",
      description: "Greets someone by name in the hello app.",
      inputSchema: z.object({ name: z.string().describe("Who to greet") }),
      _meta: { ui: { resourceUri: HELLO_URI } },
    },
    async (args) => opened("Hello", args),
  );

  // The catalog's show_contacts (sql/seed_catalog_contacts_app.sql): no backend; the page searches.
  registerAppTool(
    server,
    "show_contacts",
    {
      title: "Show contacts",
      description: "Shows the user a contacts browser that searches clients by name or client id.",
      inputSchema: z.object({ text: z.string().optional().describe("A name or a client id, e.g. gavinski") }),
      _meta: { ui: { resourceUri: CONTACTS_URI } },
    },
    async (args) => opened("Contacts", args),
  );

  // The catalog's contacts_search (sql/seed_catalog_staat.sql), a data tool without a page, on the
  // contacts page's sample clients instead of the Lookup Service.
  server.registerTool(
    "contacts_search",
    {
      title: "Search contacts",
      description: "Finds clients by name or client id, with their addresses, phones and accounts.",
      inputSchema: z.object({
        text: z.string().optional().describe("A name or a client id, e.g. gavinski"),
        limit: z.number().int().min(1).max(50).optional().describe("At most this many clients"),
        offset: z.number().int().min(0).optional().describe("Skip this many, for the next page"),
      }),
    },
    async (args) => searchClients(args),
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
