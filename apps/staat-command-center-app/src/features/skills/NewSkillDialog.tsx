import { Button, Group, Modal, SegmentedControl, Select, Stack, Text, TextInput } from "@mantine/core";
import { useEffect, useState } from "react";
import { toast } from "@/ui/toast";
import { nameProblem } from "@/features/skills/spec/skillChecks";
import type { SkillSpec } from "./skillSchema";
import { isFullEntry, useSkill, useSkillActions, useSkillList } from "./useSkills";

/** A new skill's draft from the template: placeholder text that shows the expected structure. */
export function templateSkill(name: string): SkillSpec {
  const title = name ? name.charAt(0).toUpperCase() + name.slice(1).replace(/-/g, " ") : "Skill";
  return {
    name,
    description: "What this skill does, then when to use it: \"Use when the user asks to …\". Agents choose a skill by this line alone.",
    instructions: [
      `# ${title}`,
      "",
      "## When to use",
      "- The user asks to … (replace with the situations this skill is for).",
      "",
      "## Prerequisites",
      "- Before you start you need … (and where it comes from: the user, or a tool).",
      "",
      "## Steps",
      "1. First, … (one short step per line).",
      "2. Then, …",
      "",
      "## Rules",
      "- Never … (what the agent must not do).",
      "",
      "## Tools",
      "- Call `tool_name` to … (the tools this skill relies on).",
      "",
      "## Output",
      "- Answer with … (what the user gets, and in which form).",
      "",
    ].join("\n"),
    files: {},
    tools: [],
  };
}

/**
 * Creates a skill: a name (fixed once created) and a start, the template or a copy of another
 * skill. It saves the draft with PUT, never over a skill that exists, then opens the editor.
 */
export function NewSkillDialog({ opened, onClose, copyFrom = null, onCreated }: {
  opened: boolean;
  onClose: () => void;
  /** Starts with "Copy of" this skill chosen (the editor's Duplicate). */
  copyFrom?: string | null;
  onCreated: (name: string) => void;
}) {
  const list = useSkillList();
  const actions = useSkillActions();
  const [name, setName] = useState("");
  const [start, setStart] = useState<"template" | "copy">("template");
  const [source, setSource] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const copy = useSkill(start === "copy" ? source : null);

  // Each opening starts afresh, with the preset copy if there is one.
  useEffect(() => {
    if (!opened) return;
    setName(copyFrom ? `${copyFrom}-copy` : "");
    setStart(copyFrom ? "copy" : "template");
    setSource(copyFrom);
  }, [opened, copyFrom]);

  const names = (list.data ?? []).map((s) => s.name);
  const taken = names.includes(name);
  const problem = name ? (nameProblem(name) ?? (taken ? `A skill named ${name} exists already. Choose another name.` : null)) : null;
  const copyReady = start === "template" || isFullEntry(copy.data);
  const canCreate = !!name && !problem && !!list.data && copyReady && !creating;

  const create = async () => {
    if (!canCreate) return;
    setCreating(true);
    try {
      // The cached list may be old: ask again, and never PUT over an existing skill.
      const fresh = await list.refetch();
      if (fresh.data?.some((s) => s.name === name)) {
        toast.error("Not created", `A skill named ${name} exists already.`);
        return;
      }
      const spec = start === "copy" && isFullEntry(copy.data) ? { ...copy.data.draft, name } : templateSkill(name);
      await actions.save(spec);
      toast.success("Skill created", `${name} is a draft: no agent sees it until you publish it.`);
      onClose();
      onCreated(name);
    } catch (error) {
      toast.error("Not created", error instanceof Error ? error.message : String(error));
    } finally {
      setCreating(false);
    }
  };

  return (
    <Modal opened={opened} onClose={onClose} title="New skill">
      <Stack gap="md">
        <TextInput label="Name" placeholder="kyc-checklist" value={name} data-autofocus ff="monospace"
          onChange={(e) => setName(e.currentTarget.value.trim())} error={problem}
          description="Lowercase letters, digits and hyphens. The name cannot change later."
          onKeyDown={(e) => e.key === "Enter" && void create()} />
        <Stack gap={6}>
          <Text size="sm" fw={500}>Start from</Text>
          <SegmentedControl value={start} onChange={(v) => setStart(v as "template" | "copy")}
            data={[{ value: "template", label: "Template" }, { value: "copy", label: "Copy of an existing skill", disabled: names.length === 0 }]} />
          {start === "copy" && (
            <Select placeholder="Choose a skill" data={names} value={source} onChange={setSource} searchable aria-label="Skill to copy"
              error={copy.error ? copy.error.message : undefined} />
          )}
          {start === "template" && <Text size="xs" c="dimmed">Headings for when to use it, what it needs first, steps, rules, tools and the output, with placeholder text to replace.</Text>}
        </Stack>
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>Cancel</Button>
          <Button onClick={() => void create()} disabled={!canCreate} loading={creating}>Create</Button>
        </Group>
      </Stack>
    </Modal>
  );
}
