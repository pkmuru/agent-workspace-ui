import { Alert, Box, Button, Code, Group, Select, SimpleGrid, Stack, Text, Title, UnstyledButton } from "@mantine/core";
import { IconArrowLeft, IconCopy, IconFileImport } from "@tabler/icons-react";
import { useState } from "react";
import type { CatalogKind } from "@/features/catalog/spec/catalogSchema";
import { BACKEND_STARTERS, type Starter, TOOL_STARTERS } from "@/features/catalog/spec/starters";
import { type CatalogRoute, emptyCatalogRoute } from "./catalogRoute";
import { useCatalogList, useReadOnlyReason } from "./useCatalog";
import classes from "./catalog.module.css";

type Go = (route: CatalogRoute, mode?: "push" | "replace") => void;

/** A new backend or tool starts from a complete example, never from a blank form. */
export function StarterChooser({ kind, go, canEdit }: { kind: CatalogKind; go: Go; canEdit: boolean }) {
  const list = useCatalogList(kind);
  const backends = useCatalogList("backends");
  const published = (backends.data ?? []).filter((b) => b.published);
  const [backend, setBackend] = useState<string | null>(null);
  const chosenBackend = backend ?? published[0]?.name ?? backends.data?.[0]?.name ?? null;
  const [copyFrom, setCopyFrom] = useState<string | null>(null);
  const starters: Starter<unknown>[] = kind === "tools" ? TOOL_STARTERS : BACKEND_STARTERS;
  const label = kind === "tools" ? "tool" : "backend";
  const readOnly = useReadOnlyReason();

  const start = (id: string) => go({ ...emptyCatalogRoute(kind), newFrom: id, from: kind === "tools" ? chosenBackend : null });

  return (
    <Stack p="lg" gap="md" maw={1040}>
      <Group gap="xs">
        <Button variant="subtle" color="gray" size="compact-sm" leftSection={<IconArrowLeft size={16} />} onClick={() => go(emptyCatalogRoute(kind))}>
          All {kind}
        </Button>
      </Group>
      <Box>
        <Title order={2} fz="xl">New {label}</Title>
        <Text size="sm" c="dimmed">Start from a working example and change what differs. Nothing is saved until you save the draft.</Text>
      </Box>
      {!canEdit && <Alert color="gray" variant="light">{readOnly} You can still look at the starters.</Alert>}

      {kind === "tools" && (
        (backends.data ?? []).length === 0 ? (
          <Alert color="yellow" variant="light" title="Add a backend first">
            <Stack gap="xs" align="flex-start">
              <Text size="sm">A tool calls a backend; there is none in the catalog yet.</Text>
              <Button size="xs" onClick={() => go({ ...emptyCatalogRoute("backends"), newFrom: "1" })} disabled={!canEdit}>Add a backend</Button>
            </Stack>
          </Alert>
        ) : (
          <Select label="Backend" description="The service the new tool calls; you can change it later." w={320} value={chosenBackend} onChange={setBackend}
            data={(backends.data ?? []).map((b) => ({ value: b.name, label: `${b.name}${b.published ? "" : " (not published)"}` }))} allowDeselect={false} />
        )
      )}

      <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="md">
        {starters.map((s, i) => (
          <UnstyledButton key={s.id} className={classes.starter} onClick={() => start(s.id)} disabled={!canEdit} data-autofocus={i === 0 || undefined}>
            <Stack gap={6}>
              <Text fw={700}>{s.title}</Text>
              <Text size="sm" c="dimmed">{s.summary}</Text>
              <Code fz="xs" style={{ whiteSpace: "pre-wrap", wordBreak: "break-all" }}>{s.example}</Code>
            </Stack>
          </UnstyledButton>
        ))}
        {kind === "tools" && (
          <UnstyledButton className={classes.starter} disabled={!canEdit}
            onClick={() => go({ ...emptyCatalogRoute("tools"), newFrom: "openapi", from: chosenBackend })}>
            <Stack gap={6}>
              <Group gap={6}><IconFileImport size={16} /><Text fw={700}>Import from OpenAPI</Text></Group>
              <Text size="sm" c="dimmed">Choose one endpoint of an OpenAPI spec; it becomes a tool draft. The backend can be set later.</Text>
              <Code fz="xs" style={{ whiteSpace: "pre-wrap", wordBreak: "break-all" }}>openapi.yaml → GET /orders/{"{id}"}</Code>
            </Stack>
          </UnstyledButton>
        )}
        <Box className={classes.starter}>
          <Stack gap={6}>
            <Group gap={6}><IconCopy size={16} /><Text fw={700}>Copy of an existing {label}</Text></Group>
            <Text size="sm" c="dimmed">Same settings under a new name.</Text>
            <Group gap="xs" wrap="nowrap">
              <Select placeholder={list.data?.length ? `Choose a ${label}` : `No ${kind} yet`} data={(list.data ?? []).map((e) => e.name)} value={copyFrom} onChange={setCopyFrom}
                searchable style={{ flex: 1 }} size="xs" disabled={!list.data?.length} aria-label={`${label} to copy`} />
              <Button size="xs" disabled={!copyFrom || !canEdit} onClick={() => copyFrom && go({ ...emptyCatalogRoute(kind), newFrom: "copy", from: copyFrom })}>Copy</Button>
            </Group>
          </Stack>
        </Box>
      </SimpleGrid>
    </Stack>
  );
}
