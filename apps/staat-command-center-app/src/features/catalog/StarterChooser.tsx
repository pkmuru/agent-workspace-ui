import { Alert, Box, Button, Code, Group, Select, SimpleGrid, Stack, Text, Title, UnstyledButton } from "@mantine/core";
import { IconAppWindow, IconArrowLeft, IconCopy, IconFileImport } from "@tabler/icons-react";
import { useState } from "react";
import type { CatalogKind } from "@/features/catalog/spec/catalogSchema";
import { OPEN_APP_STARTER, startersFor } from "@/features/catalog/spec/starters";
import { type CatalogRoute, emptyCatalogRoute } from "./catalogRoute";
import { useCatalogList, useReadOnlyReason } from "./useCatalog";
import classes from "./catalog.module.css";

type Go = (route: CatalogRoute, mode?: "push" | "replace") => void;

const LABEL: Record<CatalogKind, string> = { tools: "tool", backends: "backend", apps: "app" };

/** A new backend, tool or app starts from a complete example, never from a blank form. */
export function StarterChooser({ kind, go, canEdit }: { kind: CatalogKind; go: Go; canEdit: boolean }) {
  const list = useCatalogList(kind);
  const backends = useCatalogList("backends");
  const published = (backends.data ?? []).filter((b) => b.published);
  const [backend, setBackend] = useState<string | null>(null);
  const chosenBackend = backend ?? published[0]?.name ?? backends.data?.[0]?.name ?? null;
  const [copyFrom, setCopyFrom] = useState<string | null>(null);
  const apps = useCatalogList("apps");
  const [app, setApp] = useState<string | null>(null);
  const starters = startersFor(kind);
  const label = LABEL[kind];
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
              <Text size="sm">A tool calls a backend; there is none in the catalog yet. A tool that only opens an app needs none: see "Open an app" below.</Text>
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
        {kind === "tools" && (
          <Box className={classes.starter}>
            <Stack gap={6}>
              <Group gap={6}><IconAppWindow size={16} /><Text fw={700}>Open an app</Text></Group>
              <Text size="sm" c="dimmed">A tool without a backend: the agent calls it to show the user an app of the App catalog, which gets its arguments and fetches its own data.</Text>
              <Group gap="xs" wrap="nowrap">
                <Select placeholder={apps.data?.length ? "Choose an app" : "No apps yet"} value={app} onChange={setApp} searchable style={{ flex: 1 }} size="xs"
                  data={(apps.data ?? []).map((a) => ({ value: a.name, label: `${a.name}${a.published ? "" : " (not published)"}` }))}
                  disabled={!apps.data?.length} aria-label="App to open" />
                <Button size="xs" disabled={!app || !canEdit} onClick={() => app && go({ ...emptyCatalogRoute("tools"), newFrom: OPEN_APP_STARTER, from: app })}>Create</Button>
              </Group>
            </Stack>
          </Box>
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
