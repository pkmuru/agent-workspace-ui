import type { StateHints } from "@/ui/entryUi";
import type { PromptAgent, PromptSource } from "./promptRows";
import { DEFAULT_PROMPT } from "./promptSchema";
import type { PromptsRoute } from "./promptsRoute";

/** Moves to an Agent prompts page; "replace" for a selection that is not a new place. */
export type Go = (route: PromptsRoute, mode?: "push" | "replace") => void;

/** What every Agent prompts page gets from App: where it is, how to move, the edit rights and the agents. */
export interface PromptPageProps {
  route: PromptsRoute;
  go: Go;
  canEdit: boolean;
  /** Why the user may not edit (the API's words), shown with a lock. */
  readOnlyReason: string;
  /** The deployed agents, by the id each sends to our API; undefined until they have loaded. */
  agents: PromptAgent[] | undefined;
}

/** What each state means for a template. */
export const PROMPT_STATE_HINTS: StateHints = {
  draft: "Never published: it writes no agent's prompt.",
  published: "The agents' prompts are written by exactly this draft.",
  changed: "Published, and the draft has changes that are not published yet.",
};

/** Whose template writes the prompt, in words: for the agent `name`, or for "default" itself. */
export function sourceText(name: string, source: PromptSource): string {
  if (name === DEFAULT_PROMPT) return source === "default" ? "Writes the prompt of every agent without a published template of its own." : "Not published: the built-in template is used instead.";
  if (source === "own") return "Its own template.";
  return source === "default" ? "The default template." : "The built-in template.";
}
