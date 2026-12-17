import type { CallToolResult } from "@modelcontextprotocol/client";
import type { AppMock } from "@/PreviewApp";

/**
 * The clients of staat-mcp's mock Lookup Service (dev/mock_backend.py), as contacts_search returns
 * them: its catalog `select` turns the service's contacts into these.
 */
const CLIENTS = [
  {
    client_id: "512937600", name: "MR JAMES R GAVINSKI", status: "A", date_of_birth: "04/17/1978", employer: "Gavinski Logistics LLC",
    addresses: ["1200 Park Road, Charlotte, NC 28209, US"], phones: ["+1 (980) 639-7810 (MOBILE)"],
    accounts: [{ split: "Q5AM", account_number: "9361832300", status: "A" }],
  },
  {
    client_id: "512937611", name: "JAMIE GAVINSKI", status: "A", date_of_birth: "09/02/1981", employer: null,
    addresses: ["88 Lake Shore Drive, Chicago, IL 60611, US"], phones: ["+1 (312) 555-0142 x12 (WORK)"],
    accounts: [{ split: "Q5AN", account_number: "9361832411", status: "A" }],
  },
  {
    client_id: "600112233", name: "ANNA MUSTER", status: "A", date_of_birth: "12/01/1965", employer: null,
    addresses: ["Bahnhofstrasse 1, Zurich, 8001, CH"], phones: [],
    accounts: [{ split: "Q5AM", account_number: "9361800001", status: "A" }],
  },
];

/** contacts_search on the sample clients: `text` in a name or client id, then `offset` and `limit`. */
export function searchClients(args: Record<string, unknown>): CallToolResult {
  const text = typeof args.text === "string" ? args.text.toLowerCase() : "";
  const found = CLIENTS.filter((client) => !text || client.name.toLowerCase().includes(text) || client.client_id.includes(text));
  const offset = typeof args.offset === "number" ? args.offset : 0;
  const limit = typeof args.limit === "number" ? args.limit : 20;
  const result = { clients: found.slice(offset, offset + limit), total: found.length };
  return { content: [{ type: "text", text: JSON.stringify(result) }], structuredContent: result };
}

/** show_contacts called with "gavinski", as a chat would show it: a tool without a backend answers with its arguments. */
export const contactsMock: AppMock = {
  toolInput: { text: "gavinski" },
  toolResult: {
    content: [{ type: "text", text: 'Shown to the user in the app "Contacts". What the app shows is not returned here.' }],
    structuredContent: { text: "gavinski" },
  },
  // The page's own calls: contacts_search on the sample clients.
  callTool: (tool, args) =>
    tool === "contacts_search" ? searchClients(args) : { content: [{ type: "text", text: `${tool} is not a tool this app may call.` }], isError: true },
};
