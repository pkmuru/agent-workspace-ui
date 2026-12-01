/*
 * A catalog tool's description as the agent reads it. Skills may not import the catalog, so this
 * repeats features/catalog/spec/agentDescription.ts (the MCP server's rule): change them together.
 */

/** The description, then the tool's "Not for" under "Do not use this tool for:", if it has one. */
export function agentDescription(tool: { description: string; not_for?: string }): string {
  const notFor = (tool.not_for ?? "").trim();
  return notFor ? `${tool.description}\n\nDo not use this tool for:\n${notFor}` : tool.description;
}
