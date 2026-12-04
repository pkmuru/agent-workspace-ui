import type { ToolCallView } from "@/lib/agent-server/agentTypes";
import { type Block, parseBlocks } from "./blockSchema";

const cache = new WeakMap<ToolCallView, Block[] | null>();

const uiOf = (value: unknown): unknown =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>).ui : undefined;

/**
 * The blocks a finished tool call returned for the user, or null. A tool puts them
 * under `ui` in the tool message's artifact (the model does not read the artifact) or,
 * when it cannot set one, under `ui` in its JSON result.
 * Checked once per call: an unchanged call keeps its identity, and so does its list.
 */
export function blocksOf(call: ToolCallView): Block[] | null {
  if (call.status !== "complete") return null;
  let blocks = cache.get(call);
  if (blocks === undefined) {
    const ui = uiOf(call.artifact) ?? uiOf(call.result);
    const parsed = ui === undefined ? [] : parseBlocks(ui);
    blocks = parsed.length > 0 ? parsed : null;
    cache.set(call, blocks);
  }
  return blocks;
}
