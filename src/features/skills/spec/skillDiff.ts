import type { SkillSpec } from "@/features/skills/skillSchema";
import { diffLines, summarize } from "@/lib/diff";

/** One part of a skill that differs between two bundles: the description, the tools, the instructions or a file. */
export interface BundlePart {
  /** "description", "tools", "instructions" or "files.<path>", as checks name fields. */
  field: string;
  label: string;
  change: "changed" | "added" | "removed";
  before: string;
  after: string;
}

/** Whether two bundles are the same skill, text for text. */
export function sameBundle(a: SkillSpec, b: SkillSpec): boolean {
  const aPaths = Object.keys(a.files);
  return a.name === b.name
    && a.description === b.description
    && a.instructions === b.instructions
    && a.tools.join("\n") === b.tools.join("\n")
    && aPaths.length === Object.keys(b.files).length
    && aPaths.every((path) => path in b.files && a.files[path] === b.files[path]);
}

/** The parts that differ, in order: description, tools (one per line), instructions, then files by path. */
export function changedParts(before: SkillSpec, after: SkillSpec): BundlePart[] {
  const parts: BundlePart[] = [];
  if (before.description !== after.description) parts.push({ field: "description", label: "Description", change: "changed", before: before.description, after: after.description });
  const [oldTools, newTools] = [before.tools.join("\n"), after.tools.join("\n")];
  if (oldTools !== newTools) {
    const change = !oldTools ? "added" : !newTools ? "removed" : "changed";
    parts.push({ field: "tools", label: "Tools", change, before: oldTools, after: newTools });
  }
  if (before.instructions !== after.instructions) parts.push({ field: "instructions", label: "Instructions", change: "changed", before: before.instructions, after: after.instructions });
  const paths = [...new Set([...Object.keys(before.files), ...Object.keys(after.files)])].sort();
  for (const path of paths) {
    const [old, now] = [before.files[path], after.files[path]];
    if (old === now) continue;
    const change = old === undefined ? "added" : now === undefined ? "removed" : "changed";
    parts.push({ field: `files.${path}`, label: path, change, before: old ?? "", after: now ?? "" });
  }
  return parts;
}

/** Lines added and removed over all parts (a tool is a line), and the files added or removed. */
export function bundleSummary(before: SkillSpec, after: SkillSpec) {
  let added = 0;
  let removed = 0;
  const parts = changedParts(before, after);
  for (const part of parts) {
    if (part.change === "added") added += part.after.split("\n").length;
    else if (part.change === "removed") removed += part.before.split("\n").length;
    else {
      const s = summarize(diffLines(part.before, part.after));
      added += s.added;
      removed += s.removed;
    }
  }
  return {
    added,
    removed,
    filesAdded: parts.filter((p) => p.change === "added" && p.field.startsWith("files.")).map((p) => p.label),
    filesRemoved: parts.filter((p) => p.change === "removed" && p.field.startsWith("files.")).map((p) => p.label),
  };
}
