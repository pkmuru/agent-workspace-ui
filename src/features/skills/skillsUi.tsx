import type { StateHints } from "@/ui/entryUi";
import type { SkillsRoute } from "./skillsRoute";

/** Moves to a Skills page; "replace" for filters and a skill just created. */
export type Go = (route: SkillsRoute, mode?: "push" | "replace") => void;

/** What every Skills page gets from App: where it is, how to move, and the edit rights. */
export interface SkillPageProps {
  route: SkillsRoute;
  go: Go;
  canEdit: boolean;
  /** Why the user may not edit (the API's words), shown with a lock. */
  readOnlyReason: string;
}

/** What each state means for a skill. */
export const SKILL_STATE_HINTS: StateHints = {
  draft: "Never published: no agent can load it.",
  published: "New conversations get exactly this draft.",
  changed: "Published, and the draft has changes that are not published yet.",
};

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
/** The modifier key's name for shortcuts: ⌘ on a Mac, else Ctrl. */
export const MOD_KEY = isMac ? "⌘" : "Ctrl";
