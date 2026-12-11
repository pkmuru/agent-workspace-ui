import { ActionIcon, Alert, Badge, Box, Button, Group, Menu, Paper, Select, Skeleton, Stack, Table, Text, TextInput, Tooltip } from "@mantine/core";
import { ApiError } from "@staat-app/api-client/http";
import { IconAlertCircle, IconAlertTriangle, IconArrowLeft, IconArrowRight, IconDots, IconPlus, IconTrash, IconX } from "@tabler/icons-react";
import { useState } from "react";
import { agentPresentation } from "@/config/agents.config";
import { WhoWhen } from "@/ui/entryUi";
import { toast } from "@/ui/toast";
import { agentIdProblem, LIMITS } from "@/features/skills/spec/skillChecks";
import type { AgentSkillDefaults, SkillSummary } from "./skillSchema";
import { ConfirmDialog, ReadOnlyNote } from "@/ui/entryUi";
import { useAgentDefaults, useSkillActions, useSkillList } from "./useSkills";

/** The agents that talk to the skills catalogue, from agents.config.ts. */
function configuredAgentIds(): string[] {
  return Object.values(agentPresentation).flatMap((p) => (p.skillsAgentId ? [p.skillsAgentId] : []));
}

/** The rows to show: the API's, then configured and hand-added ids that have no row yet. */
export function agentRows(saved: AgentSkillDefaults[], extra: string[]): { agentId: string; saved: AgentSkillDefaults | null }[] {
  const rows = saved.map((row) => ({ agentId: row.agentId, saved: row as AgentSkillDefaults | null }));
  for (const agentId of extra) if (!rows.some((r) => r.agentId === agentId)) rows.push({ agentId, saved: null });
  return rows;
}

/** One default skill: its name, ⚠ when no agent can load it, and order / remove buttons. */
function SkillChip({ name, skill, first, last, canEdit, onMove, onRemove }: {
  name: string;
  skill: SkillSummary | undefined;
  first: boolean;
  last: boolean;
  canEdit: boolean;
  onMove: (step: -1 | 1) => void;
  onRemove: () => void;
}) {
  const warning = !skill ? "No such skill." : !skill.publishedRevision ? "Left out until it is published." : null;
  return (
    <Badge size="lg" radius="sm" variant="light" color={warning ? "yellow" : "gray"} tt="none" fw={500} ff="monospace" pl={canEdit ? 2 : undefined} pr={canEdit ? 2 : undefined}
      leftSection={canEdit && !first ? <ActionIcon size="xs" variant="transparent" color="gray" onClick={() => onMove(-1)} aria-label={`Move ${name} left`}><IconArrowLeft size={12} /></ActionIcon> : undefined}
      rightSection={(
        <Group gap={0} wrap="nowrap">
          {warning && <Tooltip label={warning}><IconAlertTriangle size={13} aria-label={warning} /></Tooltip>}
          {canEdit && !last && <ActionIcon size="xs" variant="transparent" color="gray" onClick={() => onMove(1)} aria-label={`Move ${name} right`}><IconArrowRight size={12} /></ActionIcon>}
          {canEdit && <ActionIcon size="xs" variant="transparent" color="gray" onClick={onRemove} aria-label={`Remove ${name}`}><IconX size={12} /></ActionIcon>}
        </Group>
      )}>
      {name}
    </Badge>
  );
}

/** One agent's defaults, edited in place and saved as a whole list. */
function AgentRow({ agentId, saved, skills, canEdit, readOnlyReason }: {
  agentId: string;
  saved: AgentSkillDefaults | null;
  skills: SkillSummary[];
  canEdit: boolean;
  readOnlyReason: string;
}) {
  const actions = useSkillActions();
  const [names, setNames] = useState<string[]>(saved?.skills ?? []);
  const [busy, setBusy] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const savedNames = saved?.skills ?? [];
  const dirty = names.length !== savedNames.length || names.some((n, i) => n !== savedNames[i]);
  const byName = new Map(skills.map((s) => [s.name, s]));
  const addable = skills.map((s) => s.name).filter((n) => !names.includes(n));

  const move = (index: number, step: -1 | 1) => {
    const next = [...names];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    setNames(next);
  };
  const save = async () => {
    setBusy(true);
    try {
      const row = await actions.saveAgent({ agentId, skills: names });
      setNames(row.skills);
      toast.success("Defaults saved", `${agentId}: new conversations start with ${row.skills.length === 1 ? "1 skill" : `${row.skills.length} skills`}.`);
    } catch (error) {
      const detail = error instanceof ApiError && error.problems.length > 0 ? error.problems.map((p) => p.message).join(" ") : error instanceof Error ? error.message : String(error);
      toast.error("Defaults not saved", detail);
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    setConfirmRemove(false);
    try {
      await actions.removeAgent(agentId);
      setNames([]);
      toast.success("Defaults removed", `${agentId} has no default skills now.`);
    } catch (error) {
      toast.error("Not removed", error instanceof Error ? error.message : String(error));
    }
  };

  return (
    <Table.Tr>
      <Table.Td><Text ff="monospace" fw={700} size="sm">{agentId}</Text></Table.Td>
      <Table.Td>
        <Group gap={6}>
          {names.length === 0 && <Text size="sm" c="dimmed">None</Text>}
          {names.map((name, i) => (
            <SkillChip key={name} name={name} skill={byName.get(name)} first={i === 0} last={i === names.length - 1} canEdit={canEdit}
              onMove={(step) => move(i, step)} onRemove={() => setNames(names.filter((n) => n !== name))} />
          ))}
          {canEdit && names.length < LIMITS.agentSkills && addable.length > 0 && (
            <Select size="xs" w={150} placeholder="+ Add" data={addable} value={null} searchable aria-label={`Add a default skill to ${agentId}`}
              leftSection={<IconPlus size={12} />} onChange={(value) => value && setNames([...names, value])} />
          )}
        </Group>
      </Table.Td>
      <Table.Td>{saved ? <WhoWhen by={saved.updatedBy} name={saved.updatedByName} at={saved.updatedAt} /> : <Text size="xs" c="dimmed">Not saved</Text>}</Table.Td>
      <Table.Td>
        <Group gap={4} wrap="nowrap" justify="flex-end">
          {canEdit && <Button size="xs" onClick={() => void save()} disabled={!dirty} loading={busy}>Save</Button>}
          {canEdit && saved && (
            <Menu position="bottom-end">
              <Menu.Target><ActionIcon variant="subtle" color="gray" aria-label={`Actions for ${agentId}`}><IconDots size={16} /></ActionIcon></Menu.Target>
              <Menu.Dropdown>
                <Menu.Item color="red" leftSection={<IconTrash size={14} />} onClick={() => setConfirmRemove(true)}>Remove…</Menu.Item>
              </Menu.Dropdown>
            </Menu>
          )}
          {!canEdit && <Tooltip label={readOnlyReason}><Text size="xs" c="dimmed">Read-only</Text></Tooltip>}
        </Group>
        <ConfirmDialog opened={confirmRemove} title={`Remove the defaults of ${agentId}?`} confirmLabel="Remove" danger
          onCancel={() => setConfirmRemove(false)} onConfirm={() => void remove()}>
          New conversations with {agentId} start without skills unless someone chooses them. Running conversations keep theirs.
        </ConfirmDialog>
      </Table.Td>
    </Table.Tr>
  );
}

/** The Agent defaults tab: which skills each agent lists by default, in order. */
export function AgentDefaults({ canEdit, readOnlyReason }: { canEdit: boolean; readOnlyReason: string }) {
  const defaults = useAgentDefaults();
  const skills = useSkillList();
  const [added, setAdded] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);
  const [newId, setNewId] = useState("");

  if (defaults.isPending || skills.isPending) {
    return <Stack p="lg" gap="xs" aria-busy="true" aria-label="Loading agent defaults">{[0, 1, 2].map((i) => <Skeleton key={i} h={44} />)}</Stack>;
  }
  const error = defaults.error ?? skills.error;
  if (error) {
    return (
      <Box p="lg">
        <Alert color="red" variant="light" icon={<IconAlertCircle size={18} />} title="Couldn't load the agent defaults" maw={560}>
          <Stack gap="xs" align="flex-start">
            <Text size="sm">{error.message}</Text>
            <Button size="xs" variant="light" onClick={() => { void defaults.refetch(); void skills.refetch(); }}>Try again</Button>
          </Stack>
        </Alert>
      </Box>
    );
  }

  const rows = agentRows(defaults.data ?? [], [...configuredAgentIds(), ...added]);
  const idProblem = agentIdProblem(newId.trim());
  const addId = () => {
    if (idProblem) return;
    const id = newId.trim();
    if (!rows.some((r) => r.agentId === id)) setAdded([...added, id]);
    setNewId("");
    setAdding(false);
  };

  return (
    <Stack p="lg" gap="md">
      <Text size="sm" c="dimmed" maw={720}>
        The skills a new conversation starts with, per agent. The agent lists them in this order. A skill that is not published is left out until it is.
      </Text>
      {!canEdit && <ReadOnlyNote reason={readOnlyReason} />}
      <Paper withBorder radius="sm" style={{ overflowX: "auto" }}>
        <Table verticalSpacing={8} miw={760}>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Agent ID</Table.Th>
              <Table.Th>Default skills</Table.Th>
              <Table.Th>Updated</Table.Th>
              <Table.Th style={{ width: 1 }} />
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {rows.length === 0 && (
              <Table.Tr><Table.Td colSpan={4}><Text size="sm" c="dimmed">No agent has default skills yet.</Text></Table.Td></Table.Tr>
            )}
            {rows.map((row) => (
              <AgentRow key={`${row.agentId}:${row.saved?.updatedAt ?? ""}`} agentId={row.agentId} saved={row.saved} skills={skills.data ?? []}
                canEdit={canEdit} readOnlyReason={readOnlyReason} />
            ))}
          </Table.Tbody>
        </Table>
      </Paper>
      {canEdit && (adding ? (
        <Group gap="xs" align="flex-start">
          <TextInput size="xs" placeholder="agent id" ff="monospace" value={newId} onChange={(e) => setNewId(e.currentTarget.value)} data-autofocus aria-label="Agent ID"
            error={newId.trim() ? idProblem : null}
            onKeyDown={(e) => { if (e.key === "Enter") addId(); if (e.key === "Escape") setAdding(false); }} />
          <Button size="xs" onClick={addId} disabled={!!idProblem}>Add</Button>
          <Button size="xs" variant="subtle" color="gray" onClick={() => setAdding(false)}>Cancel</Button>
        </Group>
      ) : (
        <Button size="xs" variant="light" leftSection={<IconPlus size={14} />} onClick={() => setAdding(true)} style={{ alignSelf: "flex-start" }}>Add agent ID</Button>
      ))}
    </Stack>
  );
}
