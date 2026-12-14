import type { PublishedSkills } from "@/features/skills/skillSchema";

/*
 * The conversation's skills, as pure functions. The agent keeps its selection with the
 * conversation, so the UI sends `skill_selection` only when the user changed it. The chips show,
 * in order of precedence: the change not sent yet, else what the agent pinned (`skill_pins` in the
 * streamed state), else the agent's defaults.
 */

/** The `skill_selection` run input. */
export type SkillSelection =
  | { mode: "defaults" }
  | { mode: "none" }
  | { mode: "custom"; names: string[]; update?: true };

/** The skills part of the agent's streamed state. */
export interface StreamedSkills {
  mode: "defaults" | "custom" | "none";
  /** Skill name to the revision pinned to the conversation. */
  pins: Record<string, number>;
}

/** The user's change, and whether it went with a message already (shown until the agent answers). */
export interface SkillChange {
  selection: SkillSelection;
  sent: boolean;
}

/** One chip of the row. */
export interface SkillChip {
  name: string;
  /** The revision pinned to the conversation, once the agent has answered. */
  revision?: number;
  /** A newer published revision than the pinned one. */
  newer?: number;
  /** One of the agent's defaults, nothing chosen: a faint "Default" chip. */
  isDefault: boolean;
}

/** The skill chips, and "No skills" when the user chose none. */
export interface SkillRow {
  chips: SkillChip[];
  /** Show "No skills · Use defaults". */
  none: boolean;
  /** A change not sent yet: shown in italics. */
  unsent: boolean;
}

/** The skills pinned to the conversation that have a newer published revision: name to that revision. */
export function newerRevisions(pins: Record<string, number>, published: PublishedSkills | undefined): Record<string, number> {
  const newer: Record<string, number> = {};
  for (const item of published?.items ?? []) {
    const pinned = pins[item.name];
    if (pinned !== undefined && item.revision > pinned) newer[item.name] = item.revision;
  }
  return newer;
}

/** The chip row for the change (if any), the streamed state (if any) and the published skills. */
export function skillRow(change: SkillChange | null, streamed: StreamedSkills | undefined, published: PublishedSkills | undefined): SkillRow {
  const pins = streamed?.pins ?? {};
  const newer = newerRevisions(pins, published);
  const chip = (name: string, isDefault: boolean): SkillChip => ({ name, revision: pins[name], newer: newer[name], isDefault });
  const defaults = published?.defaultSkills ?? [];
  const unsent = !!change && !change.sent;
  const selection = change?.selection;

  if (selection?.mode === "custom") {
    // While an update waits to be sent, no chip offers it again.
    const chips = selection.names.map((name) => (selection.update ? { ...chip(name, false), newer: undefined } : chip(name, false)));
    return { chips, none: false, unsent };
  }
  if (selection?.mode === "none") return { chips: [], none: true, unsent };
  if (selection?.mode === "defaults" || !streamed) return { chips: defaults.map((name) => chip(name, true)), none: false, unsent };
  const chips = Object.keys(pins).map((name) => chip(name, streamed.mode === "defaults"));
  return { chips, none: chips.length === 0 && streamed.mode !== "defaults", unsent };
}

/** Adding or removing a skill: the row becomes the user's own list (none when it is empty). */
export function toggleSkill(row: SkillRow, name: string): SkillSelection {
  const names = row.chips.map((c) => c.name);
  const next = names.includes(name) ? names.filter((n) => n !== name) : [...names, name];
  return next.length > 0 ? { mode: "custom", names: next } : { mode: "none" };
}

/** "Update to vN": the same skills, each moved to its newest revision. */
export function updateSkills(row: SkillRow): SkillSelection {
  return { mode: "custom", names: row.chips.map((c) => c.name), update: true };
}

/**
 * What to send so the conversation has the skill `name` as well, keeping its others: the row (with
 * the user's change, if any) plus `name`. Nothing when nothing changed and `name` is pinned already.
 */
export function selectionWith(name: string, row: SkillRow, toSend: SkillSelection | undefined, streamed: StreamedSkills | undefined): SkillSelection | undefined {
  if (!toSend && streamed && name in streamed.pins) return undefined;
  const names = row.chips.map((c) => c.name);
  return {
    mode: "custom",
    names: names.includes(name) ? names : [...names, name],
    ...(toSend?.mode === "custom" && toSend.update ? { update: true as const } : {}),
  };
}

function sameNames(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((name, i) => name === b[i]);
}

/**
 * What to send with the next message: the change, unless it is already the conversation's
 * selection (then nothing). Nothing streamed yet means the agent's defaults apply.
 */
export function selectionToSend(change: SkillChange | null, streamed: StreamedSkills | undefined): SkillSelection | undefined {
  if (!change || change.sent) return undefined;
  const selection = change.selection;
  const mode = streamed?.mode ?? "defaults";
  if (selection.mode === "defaults" || selection.mode === "none") return selection.mode === mode ? undefined : selection;
  if (!selection.update && mode === "custom" && sameNames(selection.names, Object.keys(streamed?.pins ?? {}))) return undefined;
  return selection;
}
