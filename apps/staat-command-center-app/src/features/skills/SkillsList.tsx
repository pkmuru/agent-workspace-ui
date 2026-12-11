import { ActionIcon, Alert, Box, Button, Group, Paper, Select, Skeleton, Stack, Table, Text, TextInput, Title, Tooltip, UnstyledButton } from "@mantine/core";
import { IconAlertCircle, IconArrowDown, IconArrowUp, IconPlus, IconSearch, IconSparkles, IconTrash, IconX } from "@tabler/icons-react";
import { useMemo, useState } from "react";
import { ReadOnlyNote, StateBadge, WhoWhen } from "@/ui/entryUi";
import { matchesSearch } from "@/features/skills/spec/skillReferences";
import { NewSkillDialog } from "./NewSkillDialog";
import type { DeletedSkill, SkillSummary } from "./skillSchema";
import { emptySkillsRoute, type SkillsRoute } from "./skillsRoute";
import { type Go, SKILL_STATE_HINTS } from "./skillsUi";
import { useAgentDefaults, useDeletedSkills, useSkillList } from "./useSkills";
import classes from "./skills.module.css";

const STATES = [
  { value: "draft", label: "Draft" },
  { value: "published", label: "Published" },
  { value: "changed", label: "Changed" },
];

/** The skills the list's filters let through, sorted as the URL says. */
export function filterSkills(skills: SkillSummary[], route: SkillsRoute): SkillSummary[] {
  const q = route.q.trim().toLowerCase();
  const out = skills.filter((s) => (!route.state || s.state === route.state)
    && (!route.tool || s.tools.includes(route.tool))
    && (!q || s.name.toLowerCase().includes(q) || s.description.toLowerCase().includes(q)));
  const sort = route.sort ?? "name";
  const desc = sort.startsWith("-");
  const byUpdated = sort.replace("-", "") === "updated";
  out.sort((a, b) => {
    const c = byUpdated ? a.updatedAt.localeCompare(b.updatedAt) : a.name.localeCompare(b.name);
    return (desc ? -c : c) || a.name.localeCompare(b.name);
  });
  return out;
}

/** Deleted skills (the list's state=deleted): a row opens the skill's History, to restore a revision. */
function DeletedTable({ items, onOpen }: { items: DeletedSkill[]; onOpen: (name: string) => void }) {
  return (
    <Paper withBorder radius="sm" style={{ overflowX: "auto" }}>
      <Table verticalSpacing={8} highlightOnHover={false} miw={720}>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Name</Table.Th>
            <Table.Th>Description</Table.Th>
            <Table.Th>Last revision</Table.Th>
            <Table.Th>Published</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {items.map((s) => (
            <Table.Tr key={s.name} className={classes.row} tabIndex={0} aria-label={`Open ${s.name}`}
              onClick={() => onOpen(s.name)} onKeyDown={(e) => e.key === "Enter" && onOpen(s.name)}>
              <Table.Td><Text ff="monospace" fw={700} size="sm" c="dimmed">{s.name}</Text></Table.Td>
              <Table.Td style={{ maxWidth: 360 }}><Text size="sm" c="dimmed" lineClamp={1}>{s.description || "–"}</Text></Table.Td>
              <Table.Td><Text size="sm">v{s.lastRevision} · deleted</Text></Table.Td>
              <Table.Td><WhoWhen by={null} name={s.publishedByName} at={s.publishedAt} verb="published" /></Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Paper>
  );
}

function SortHeader({ label, sortKey, route, go }: { label: string; sortKey: "name" | "updated"; route: SkillsRoute; go: Go }) {
  const current = route.sort ?? "name";
  const active = current.replace("-", "") === sortKey;
  const desc = current.startsWith("-");
  return (
    <Table.Th aria-sort={active ? (desc ? "descending" : "ascending") : undefined}>
      <UnstyledButton className={classes.sortButton} onClick={() => go({ ...route, sort: active && !desc ? `-${sortKey}` : sortKey }, "replace")}>
        {label}
        {active && (desc ? <IconArrowDown size={13} /> : <IconArrowUp size={13} />)}
      </UnstyledButton>
    </Table.Th>
  );
}

/** What a skill is, for an empty catalogue. */
function EmptyCatalogue({ canEdit, readOnlyReason, onNew }: { canEdit: boolean; readOnlyReason: string; onNew: () => void }) {
  return (
    <Paper withBorder p="lg" radius="sm" maw={640}>
      <Group gap="xs" mb={4}><IconSparkles size={18} /><Title order={3} fz="lg">No skills yet</Title></Group>
      <Text size="sm" c="dimmed" mb="xs">
        A skill is a set of instructions an agent loads when it needs them: a name, a description of when to use it,
        the steps and rules (SKILL.md) and optional supporting files.
      </Text>
      <Text size="sm" c="dimmed" mb="md">
        Write a draft, publish it, and new conversations can use it, without a redeploy of the agent.
      </Text>
      {canEdit ? <Button leftSection={<IconPlus size={16} />} onClick={onNew}>New skill</Button> : <ReadOnlyNote reason={readOnlyReason} />}
    </Paper>
  );
}

/** The skills table: search, state filter, sortable columns; a row opens the editor. */
export function SkillsList({ route, go, canEdit, readOnlyReason }: { route: SkillsRoute; go: Go; canEdit: boolean; readOnlyReason: string }) {
  const list = useSkillList();
  const agents = useAgentDefaults();
  const deleted = useDeletedSkills();
  const [creating, setCreating] = useState(false);
  const skills = list.data ?? [];
  const shown = useMemo(() => filterSkills(skills, route), [skills, route]);
  const linkedTools = useMemo(() => [...new Set(skills.flatMap((s) => s.tools))].sort(), [skills]);
  const deletedCount = deleted.data?.length ?? 0;
  const showDeleted = route.state === "deleted";
  const shownDeleted = (deleted.data ?? []).filter((s) => matchesSearch(s, route.q));
  const defaultFor = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const row of agents.data ?? []) for (const name of row.skills) map.set(name, [...(map.get(name) ?? []), row.agentId]);
    return map;
  }, [agents.data]);
  const open = (name: string) => go({ ...emptySkillsRoute(), name });
  // A new skill is there to be written: it opens in the editor.
  const dialog = <NewSkillDialog opened={creating} onClose={() => setCreating(false)} onCreated={(name) => go({ ...emptySkillsRoute(), name, tab: "edit" })} />;

  if (list.isPending) {
    return (
      <Stack p="lg" gap="xs" aria-busy="true" aria-label="Loading skills">
        <Group gap="xs"><Skeleton h={36} w={280} /><Skeleton h={36} w={150} /></Group>
        {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} h={44} />)}
      </Stack>
    );
  }
  if (list.error) {
    return (
      <Box p="lg">
        <Alert color="red" variant="light" icon={<IconAlertCircle size={18} />} title="Couldn't load the skills" maw={560}>
          <Stack gap="xs" align="flex-start">
            <Text size="sm">{list.error.message}</Text>
            <Button size="xs" variant="light" onClick={() => void list.refetch()}>Try again</Button>
          </Stack>
        </Alert>
      </Box>
    );
  }
  if (skills.length === 0 && deletedCount === 0 && !showDeleted) {
    return <Box p="lg"><EmptyCatalogue canEdit={canEdit} readOnlyReason={readOnlyReason} onNew={() => setCreating(true)} />{dialog}</Box>;
  }

  return (
    <Stack p="lg" gap="md">
      <Group justify="space-between" align="flex-end" wrap="wrap" gap="sm">
        <Group gap="xs" wrap="wrap" align="flex-end">
          <TextInput placeholder="Search name or description" leftSection={<IconSearch size={16} />} w={280} aria-label="Search skills"
            value={route.q} onChange={(e) => go({ ...route, q: e.currentTarget.value }, "replace")}
            rightSection={route.q ? <ActionIcon variant="subtle" color="gray" size="sm" onClick={() => go({ ...route, q: "" }, "replace")} aria-label="Clear search"><IconX size={14} /></ActionIcon> : undefined} />
          <Select placeholder="Any state" data={STATES} value={showDeleted ? null : route.state} onChange={(v) => go({ ...route, state: v }, "replace")} clearable w={150} aria-label="Filter by state" />
          <Select placeholder="Uses tool" data={linkedTools} value={route.tool} onChange={(v) => go({ ...route, tool: v }, "replace")} searchable clearable w={200}
            aria-label="Filter by tool" nothingFoundMessage="No skill links that tool" />
          {(deletedCount > 0 || showDeleted) && (
            <Button variant={showDeleted ? "light" : "default"} leftSection={<IconTrash size={16} />} aria-pressed={showDeleted}
              onClick={() => go({ ...route, state: showDeleted ? null : "deleted" }, "replace")}>
              Deleted ({deletedCount})
            </Button>
          )}
        </Group>
        <Tooltip label={readOnlyReason} disabled={canEdit}>
          <Button leftSection={<IconPlus size={16} />} onClick={() => setCreating(true)} disabled={!canEdit}>New skill</Button>
        </Tooltip>
      </Group>

      {(showDeleted ? shownDeleted : shown).length === 0 ? (
        <Alert color="gray" variant="light" maw={560}>
          <Group gap="sm">
            <Text size="sm">No skill matches.</Text>
            <Button size="compact-sm" variant="light" onClick={() => go(emptySkillsRoute(), "replace")}>Clear filters</Button>
          </Group>
        </Alert>
      ) : showDeleted ? (
        <DeletedTable items={shownDeleted} onOpen={open} />
      ) : (
        <Paper withBorder radius="sm" style={{ overflowX: "auto" }}>
          <Table verticalSpacing={8} highlightOnHover={false} miw={880}>
            <Table.Thead>
              <Table.Tr>
                <SortHeader label="Name" sortKey="name" route={route} go={go} />
                <Table.Th>Description</Table.Th>
                <Table.Th>State</Table.Th>
                <Table.Th>Rev</Table.Th>
                <Table.Th>Tools</Table.Th>
                <Table.Th>Default for</Table.Th>
                <SortHeader label="Updated" sortKey="updated" route={route} go={go} />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {shown.map((s) => {
                const agentIds = defaultFor.get(s.name) ?? [];
                return (
                  <Table.Tr key={s.name} className={classes.row} tabIndex={0} aria-label={`Open ${s.name}`}
                    onClick={() => open(s.name)} onKeyDown={(e) => e.key === "Enter" && open(s.name)}>
                    <Table.Td><Text ff="monospace" fw={700} size="sm">{s.name}</Text></Table.Td>
                    <Table.Td style={{ maxWidth: 360 }}><Text size="sm" c="dimmed" lineClamp={1}>{s.description || "–"}</Text></Table.Td>
                    <Table.Td><StateBadge state={s.state} hints={SKILL_STATE_HINTS} /></Table.Td>
                    <Table.Td><Text size="sm">{s.publishedRevision ? `v${s.publishedRevision}` : "–"}</Text></Table.Td>
                    <Table.Td>
                      <Tooltip label={s.tools.join(", ")} disabled={s.tools.length === 0}>
                        <Text size="sm" c={s.tools.length ? undefined : "dimmed"}>{s.tools.length || "–"}</Text>
                      </Tooltip>
                    </Table.Td>
                    <Table.Td>
                      {agentIds.length === 0 ? <Text size="sm" c="dimmed">–</Text> : (
                        <Tooltip label={agentIds.join(", ")} disabled={agentIds.length < 2}>
                          <Text size="sm" ff="monospace">{agentIds[0]}{agentIds.length > 1 ? ` +${agentIds.length - 1}` : ""}</Text>
                        </Tooltip>
                      )}
                    </Table.Td>
                    <Table.Td><WhoWhen by={s.updatedBy} name={s.updatedByName} at={s.updatedAt} verb="saved" /></Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </Table>
        </Paper>
      )}
      <Text size="xs" c="dimmed">{showDeleted ? `${shownDeleted.length} of ${deletedCount} deleted` : `${shown.length} of ${skills.length}`}</Text>
      {dialog}
    </Stack>
  );
}
