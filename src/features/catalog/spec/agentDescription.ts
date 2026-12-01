/*
 * The description an agent reads: MCP has no "not for" field, so the MCP server adds `not_for`
 * to the tool's description. If the heading or the rule changes, change it here and in
 * staat-assist-mcp-poc/src/staat_mcp/catalog/specs.py (ToolSpec.agent_description) together.
 */

/** The line the MCP server puts before a tool's "Not for". */
export const NOT_FOR_HEADING = "Do not use this tool for:";

/** The description as the MCP server lists it: the description, then "Not for" under its heading, if any. */
export function agentDescription(spec: { description?: unknown; not_for?: unknown }): string {
  const description = typeof spec.description === "string" ? spec.description : "";
  const notFor = typeof spec.not_for === "string" ? spec.not_for.trim() : "";
  return notFor ? `${description}\n\n${NOT_FOR_HEADING}\n${notFor}` : description;
}
