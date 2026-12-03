import { Alert, Badge, Box, Button, Group, Paper, Skeleton, Stack, Table, Text, TextInput } from "@mantine/core";
import { IconAlertCircle, IconPlus } from "@tabler/icons-react";
import { useState } from "react";
import { ReadOnlyNote, StateBadge, WhoWhen } from "@/ui/entryUi";
import { promptNameProblem, promptRows } from "./promptRows";
import { DEFAULT_PROMPT } from "./promptSchema";
import { emptyPromptsRoute } from "./promptsRoute";
import { PROMPT_STATE_HINTS, type PromptPageProps, sourceText } from "./promptsUi";
import { usePromptList } from "./usePrompts";
import classes from "./prompts.module.css";

/** The list: "default" and every agent, with the template that writes its prompt. A row opens the template. */
export function PromptsList({ go, canEdit, readOnlyReason, agents }: PromptPageProps) {
  const list = usePromptList();
  const [adding, setAdding] = useState(false);
  const [newId, setNewId] = useState("");

  if (list.isPending) return <Stack p="lg" gap="xs" aria-busy="true" aria-label="Loading the templates">{[0, 1, 2].map((i) => <Skeleton key={i} h={44} />)}</Stack>;
  if (list.error) {
    return (
      <Box p="lg">
        <Alert color="red" variant="light" icon={<IconAlertCircle size={18} />} title="Couldn't load the templates" maw={560}>
          <Stack gap="xs" align="flex-start">
            <Text size="sm">{list.error.message}</Text>
            <Button size="xs" variant="light" onClick={() => void list.refetch()}>Try again</Button>
          </Stack>
        </Alert>
      </Box>
    );
  }

  const rows = promptRows(list.data.items, agents ?? []);
  const open = (name: string) => go({ ...emptyPromptsRoute(), name });
  const idProblem = promptNameProblem(newId.trim());
  const openNew = () => {
    if (!idProblem) open(newId.trim());
  };

  return (
    <Stack p="lg" gap="md">
      <Text size="sm" c="dimmed" maw={760}>
        The part of an agent's system prompt that is about its tools and skills. Nobody writes that text by hand: the API writes it from a template whenever
        an agent asks, so a tool or skill that is published is in every prompt at once. An agent's own published template writes its prompt; without one
        the default template does, and without that the built-in one.
      </Text>
      {!canEdit && <ReadOnlyNote reason={readOnlyReason} />}
      <Paper withBorder radius="sm" style={{ overflowX: "auto" }}>
        <Table verticalSpacing={8} highlightOnHover={false} miw={760}>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Agent ID</Table.Th>
              <Table.Th>Agent</Table.Th>
              <Table.Th>Its prompt is written by</Table.Th>
              <Table.Th>Its template</Table.Th>
              <Table.Th>Updated</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {rows.map((row) => (
              <Table.Tr key={row.name} className={classes.row} tabIndex={0} aria-label={`Open the template of ${row.name}`}
                onClick={() => open(row.name)} onKeyDown={(e) => e.key === "Enter" && open(row.name)}>
                <Table.Td><Text ff="monospace" fw={700} size="sm">{row.name}</Text></Table.Td>
                <Table.Td>
                  <Text size="sm" c={row.agentName ? undefined : "dimmed"}>
                    {row.name === DEFAULT_PROMPT ? "Every agent without its own" : row.agentName || (agents ? "Not deployed here" : "")}
                  </Text>
                </Table.Td>
                <Table.Td><Text size="sm">{sourceText(row.name, row.source)}</Text></Table.Td>
                <Table.Td>
                  {row.entry ? <StateBadge state={row.entry.state} hints={PROMPT_STATE_HINTS} /> : <Badge size="sm" color="gray" variant="outline" radius="sm">None</Badge>}
                </Table.Td>
                <Table.Td>{row.entry ? <WhoWhen by={row.entry.updatedBy} name={row.entry.updatedByName} at={row.entry.updatedAt} verb="saved" /> : <Text size="xs" c="dimmed">–</Text>}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Paper>
      {canEdit && (adding ? (
        <Group gap="xs" align="flex-start">
          <TextInput size="xs" placeholder="agent id" ff="monospace" value={newId} onChange={(e) => setNewId(e.currentTarget.value)} data-autofocus aria-label="Agent ID"
            error={newId.trim() ? idProblem : null}
            onKeyDown={(e) => { if (e.key === "Enter") openNew(); if (e.key === "Escape") setAdding(false); }} />
          <Button size="xs" onClick={openNew} disabled={!!idProblem}>Open its template</Button>
          <Button size="xs" variant="subtle" color="gray" onClick={() => setAdding(false)}>Cancel</Button>
        </Group>
      ) : (
        <Button size="xs" variant="light" leftSection={<IconPlus size={14} />} onClick={() => setAdding(true)} style={{ alignSelf: "flex-start" }}>Another agent ID</Button>
      ))}
    </Stack>
  );
}
