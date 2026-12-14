/* Reading LangChain message content: its plain text, without the model's reasoning parts. */

const REASONING_PARTS = new Set(["reasoning", "thinking"]);

export const isReasoningPart = (part: unknown): part is Record<string, unknown> =>
  !!part && typeof part === "object" && REASONING_PARTS.has(String((part as { type?: unknown }).type));

export function textOf(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (part && typeof part === "object" && "text" in part && !isReasoningPart(part) ? String(part.text) : ""))
      .join("");
  }
  return "";
}
