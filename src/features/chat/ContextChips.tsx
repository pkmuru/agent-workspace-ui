import { Group, Menu, Pill, Text, Tooltip, UnstyledButton } from "@mantine/core";
import { IconRefresh, IconSparkles } from "@tabler/icons-react";
import { M365AgentAvatar } from "@/features/agents/AgentAvatar";
import type { M365Agent } from "@/features/agents/m365AgentsApi";
import { PersonAvatar } from "@/features/tool-ui/PersonAvatar";
import type { MessageReference } from "@/lib/agent-server/agentTypes";
import type { SkillChip, SkillRow } from "./skillSelection";
import classes from "./ContextChips.module.css";

/** The skill chips and what they can do; ChatView builds it, the message box shows it. */
export interface SkillControls {
  row: SkillRow;
  /** Add the skill, or remove it if it is in the row. */
  toggle: (name: string) => void;
  /** "Use defaults": back to the agent's default skills. */
  resetToDefaults: () => void;
  /** "Update to vN": move the chosen skills to their newest revisions. */
  update: () => void;
}

/** Mantine hides a pill's × from the keyboard and screen readers (it is made for PillsInput); ours is a real button. */
const removeButton = (label: string) => ({ "aria-label": label, "aria-hidden": false, tabIndex: 0 });

/** A skill: ✦ name, its pinned revision, a dot and an "Update to vN" menu when a newer one is published. */
function SkillPill({ chip, controls }: { chip: SkillChip; controls: SkillControls }) {
  const label = (
    <>
      <IconSparkles size={12} className={classes.icon} />
      {chip.name}
      {chip.revision !== undefined && <span className={classes.revision}>v{chip.revision}</span>}
      {chip.newer !== undefined && <span className={classes.dot} aria-label={`v${chip.newer} is published`} />}
      {chip.isDefault && <span className={classes.defaultLabel}>Default</span>}
    </>
  );
  return (
    <Pill className={classes.pill} classNames={{ label: classes.label }} data-faint={chip.isDefault || undefined} withRemoveButton onRemove={() => controls.toggle(chip.name)}
      removeButtonProps={removeButton(`Remove skill ${chip.name}`)}>
      {chip.newer === undefined ? label : (
        <Menu position="top-start" withinPortal>
          <Menu.Target>
            <UnstyledButton className={classes.pillButton} aria-label={`Skill ${chip.name}: v${chip.newer} is published`}>{label}</UnstyledButton>
          </Menu.Target>
          <Menu.Dropdown>
            <Menu.Item leftSection={<IconRefresh size={14} />} onClick={controls.update}>Update to v{chip.newer}</Menu.Item>
          </Menu.Dropdown>
        </Menu>
      )}
    </Pill>
  );
}

/** A person (or another reference): initials and name. */
function ReferencePill({ reference, onRemove }: { reference: MessageReference; onRemove?: () => void }) {
  return (
    <Tooltip label={reference.email ?? reference.displayName} disabled={!reference.email}>
      <Pill className={classes.pill} classNames={{ label: classes.label }} withRemoveButton={!!onRemove} onRemove={onRemove}
        removeButtonProps={removeButton(`Remove reference to ${reference.displayName}`)}>
        <PersonAvatar name={reference.displayName} size={16} className={classes.avatar} />
        {reference.displayName}
      </Pill>
    </Tooltip>
  );
}

/** The references of a sent message, under its text in the transcript. */
export function ReferenceChips({ references }: { references: MessageReference[] }) {
  return (
    <Group gap={4} justify="flex-end" aria-label="Referenced">
      {references.map((r) => <ReferencePill key={`${r.kind}:${r.id}`} reference={r} />)}
    </Group>
  );
}

/** The Microsoft 365 agent this message goes to ("@"): its icon and "To «name»". */
function AgentPill({ agent, onRemove }: { agent: Pick<M365Agent, "id" | "name">; onRemove: () => void }) {
  return (
    <Pill className={classes.pill} classNames={{ label: classes.label }} withRemoveButton onRemove={onRemove}
      removeButtonProps={removeButton(`Don't send to ${agent.name}`)}>
      <M365AgentAvatar agent={agent} size={16} />
      To {agent.name}
    </Pill>
  );
}

/**
 * The row above the message text: the Microsoft 365 agent this message goes to, the
 * conversation's skills (sticky), then the people this message points at. A change not sent yet
 * is in italics.
 */
export function ContextChips({ skills, references, onRemoveReference, to, onRemoveTo }: {
  skills: SkillControls | null;
  references: MessageReference[];
  onRemoveReference: (reference: MessageReference) => void;
  /** The Microsoft 365 agent this message goes to ("@"), if any. */
  to: Pick<M365Agent, "id" | "name"> | null;
  onRemoveTo: () => void;
}) {
  const row = skills?.row;
  if (!row?.chips.length && !row?.none && references.length === 0 && !to) return null;
  return (
    <Group gap={6} className={classes.row} data-unsent={row?.unsent || undefined} aria-label="Context">
      {to && <AgentPill agent={to} onRemove={onRemoveTo} />}
      {skills && row?.chips.map((chip) => <SkillPill key={chip.name} chip={chip} controls={skills} />)}
      {skills && row?.none && (
        <Text size="xs" c="dimmed" className={classes.none}>
          No skills ·{" "}
          <UnstyledButton className={classes.link} onClick={skills.resetToDefaults}>Use defaults</UnstyledButton>
        </Text>
      )}
      {references.map((r) => <ReferencePill key={`${r.kind}:${r.id}`} reference={r} onRemove={() => onRemoveReference(r)} />)}
    </Group>
  );
}
