import type { CallToolResult } from "@modelcontextprotocol/client";
import type { AppMock } from "@/PreviewApp";

function sayHello(name: string): CallToolResult {
  const greeting = { greeting: `Hello, ${name}!`, servedAt: new Date().toISOString() };
  return { content: [{ type: "text", text: greeting.greeting }], structuredContent: greeting };
}

/** hello_greet called with "Ada", as a chat would show it. */
export const helloMock: AppMock = {
  toolInput: { name: "Ada" },
  toolResult: sayHello("Ada"),
  callTool: (_tool, args) => sayHello(String(args.name ?? "there")),
};
