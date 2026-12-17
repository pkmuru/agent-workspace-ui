import { Alert, Badge, Button, Card, Grid, Group, Stack, Table, Text, TextInput, Title, UnstyledButton } from "@mantine/core";
import type { CallToolResult } from "@modelcontextprotocol/client";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { resultText, useAppHost } from "@/AppHostContext";

/** What the contacts_search tool returns as `structuredContent`: its catalog `select` shapes it. */
const clientSchema = z.object({
  client_id: z.string(),
  name: z.string().nullish(),
  status: z.string().nullish(),
  date_of_birth: z.string().nullish(),
  employer: z.string().nullish(),
  addresses: z.array(z.string()).nullish(),
  phones: z.array(z.string()).nullish(),
  accounts: z.array(z.object({ split: z.string().nullish(), account_number: z.string().nullish(), status: z.string().nullish() })).nullish(),
});
const resultSchema = z.object({ clients: z.array(clientSchema), total: z.number().nullish() });
type Client = z.infer<typeof clientSchema>;

/** The tool the page fetches clients with. The app lists it as a tool its page may call. */
const TOOL = "contacts_search";
/** What the page passes on from the arguments it is opened with (show_contacts': text). */
const SEARCH_ARGS = ["text", "limit", "offset"] as const;
/** The Lookup Service's status codes, as far as they are known; others show as they come. */
const STATUS: Record<string, string> = { A: "Active" };
/** In the conversation the list stays short; the full view shows every client found. */
const INLINE_ROWS = 3;

const nameOf = (client: Client) => client.name?.trim() || `Client ${client.client_id}`;
const statusOf = (code: string | null | undefined) => (code ? (STATUS[code] ?? code) : undefined);

function ClientDetails({ client }: { client: Client }) {
  const status = statusOf(client.status);
  return (
    <Card withBorder padding="md">
      <Stack gap="sm">
        <Group justify="space-between" align="flex-start" wrap="nowrap">
          <div>
            <Title order={4}>{nameOf(client)}</Title>
            <Text size="sm" c="dimmed" ff="monospace">{client.client_id}</Text>
          </div>
          {status && <Badge variant="light" color={client.status === "A" ? "green" : "gray"}>{status}</Badge>}
        </Group>
        <Group gap="xl">
          {client.date_of_birth && <Text size="sm"><Text span c="dimmed">Born </Text>{client.date_of_birth}</Text>}
          {client.employer && <Text size="sm"><Text span c="dimmed">Employer </Text>{client.employer}</Text>}
        </Group>
        <div>
          <Text size="xs" fw={600} c="dimmed" tt="uppercase">Addresses</Text>
          {client.addresses?.length ? client.addresses.map((address, i) => <Text size="sm" key={i}>{address}</Text>) : <Text size="sm" c="dimmed">None</Text>}
        </div>
        <div>
          <Text size="xs" fw={600} c="dimmed" tt="uppercase">Phones</Text>
          {client.phones?.length ? client.phones.map((phone, i) => <Text size="sm" key={i}>{phone}</Text>) : <Text size="sm" c="dimmed">None</Text>}
        </div>
        <div>
          <Text size="xs" fw={600} c="dimmed" tt="uppercase" mb={4}>Accounts</Text>
          {client.accounts?.length ? (
            <Table withTableBorder verticalSpacing={4}>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Account</Table.Th>
                  <Table.Th>Split</Table.Th>
                  <Table.Th>Status</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {client.accounts.map((account) => (
                  <Table.Tr key={`${account.split}-${account.account_number}`}>
                    <Table.Td ff="monospace">{account.account_number}</Table.Td>
                    <Table.Td>{account.split}</Table.Td>
                    <Table.Td>{statusOf(account.status)}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          ) : <Text size="sm" c="dimmed">None</Text>}
        </div>
      </Stack>
    </Card>
  );
}

/**
 * The sample of an app that fetches its own data and opens in the chat's side panel (its catalog
 * record says `display: drawer`). Its tool, show_contacts, has no backend: the agent calls it with
 * what to search for, and the page searches with contacts_search, through the host, as the user.
 * In the panel (the MCP Apps "fullscreen" mode) it shows the list beside one client's details, and
 * searches again or loads more; in the conversation, a short list and a way to the full view.
 */
export function ContactsApp() {
  const { toolInput, toolResult, cancelled, callTool, displayMode, availableDisplayModes, requestDisplayMode } = useAppHost();
  const [shown, setShown] = useState<{ args: Record<string, unknown>; clients: Client[]; total: number | null | undefined }>();
  const [selected, setSelected] = useState<string>();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const full = displayMode === "fullscreen";
  const canMove = availableDisplayModes.includes(full ? "inline" : "fullscreen");

  async function search(args: Record<string, unknown>, append: boolean) {
    setBusy(true);
    setError(undefined);
    try {
      const result: CallToolResult = await callTool(TOOL, args);
      const parsed = resultSchema.safeParse(result.structuredContent);
      if (result.isError || !parsed.success) setError(resultText(result) || `${TOOL} returned no clients.`);
      else {
        setShown((prev) => ({ args, clients: append && prev ? [...prev.clients, ...parsed.data.clients] : parsed.data.clients, total: parsed.data.total }));
        if (!append) setSelected(undefined);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  // The first search, once the host has sent the arguments the page was opened with.
  const searched = useRef(false);
  useEffect(() => {
    if (searched.current || !toolInput || cancelled) return;
    searched.current = true;
    const args = Object.fromEntries(SEARCH_ARGS.filter((key) => toolInput[key] !== undefined && toolInput[key] !== "").map((key) => [key, toolInput[key]]));
    void search(args, false);
  }, [toolInput, cancelled]);

  async function move() {
    try {
      await requestDisplayMode(full ? "inline" : "fullscreen");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  if (cancelled) return <Text c="dimmed" p="md">The tool call was cancelled.</Text>;
  if (toolResult?.isError) return <Alert color="red" variant="light" m="md">{resultText(toolResult) || "The app could not be opened."}</Alert>;
  if (!shown) {
    if (error) return <Alert color="red" variant="light" m="md">{error}</Alert>;
    return <Text c="dimmed" p="md">{toolInput ? "Searching for clients…" : "Waiting for the search…"}</Text>;
  }

  const { clients, total } = shown;
  const more = typeof total === "number" && total > clients.length;
  const summary = more ? `${clients.length} of ${total} clients` : clients.length === 1 ? "1 client" : `${clients.length} clients`;
  const header = (
    <Group justify="space-between" align="flex-start" wrap="nowrap">
      <div>
        <Title order={3}>Contacts</Title>
        <Text size="sm" c="dimmed">{summary}</Text>
      </div>
      {canMove && (
        <Button size="xs" variant="light" onClick={() => void move()}>
          {full ? "Show in the chat" : "Open full view"}
        </Button>
      )}
    </Group>
  );

  if (!full) {
    const rows = clients.slice(0, INLINE_ROWS);
    return (
      <Stack gap="xs" p="md">
        {header}
        {rows.map((client) => (
          <Group key={client.client_id} gap="sm" wrap="nowrap">
            <Text size="sm" fw={600}>{nameOf(client)}</Text>
            <Text size="sm" c="dimmed" ff="monospace">{client.client_id}</Text>
            {client.addresses?.[0] && <Text size="sm" c="dimmed" truncate>{client.addresses[0]}</Text>}
          </Group>
        ))}
        {clients.length > rows.length && <Text size="xs" c="dimmed">{clients.length - rows.length} more in the full view.</Text>}
        {error && <Alert color="red" variant="light">{error}</Alert>}
      </Stack>
    );
  }

  const current = clients.find((client) => client.client_id === selected) ?? clients[0];
  return (
    <Stack gap="sm" p="md">
      {header}
      {/* No <form>: a host's sandbox blocks form submission (no allow-forms), so Enter and the button search. */}
      <Group gap="xs" wrap="nowrap">
        <TextInput flex={1} size="xs" placeholder="Search again: a name or a client id" value={text}
          onChange={(event) => setText(event.currentTarget.value)} aria-label="Search"
          onKeyDown={(event) => { if (event.key === "Enter" && text.trim()) void search({ text: text.trim() }, false); }} />
        <Button size="xs" loading={busy} disabled={!text.trim()} onClick={() => void search({ text: text.trim() }, false)}>Search</Button>
      </Group>
      {error && <Alert color="red" variant="light">{error}</Alert>}
      {clients.length === 0 ? (
        <Text c="dimmed">No clients found.</Text>
      ) : (
        <Grid gap="sm">
          <Grid.Col span={{ base: 12, sm: 5 }}>
            <Stack gap={4}>
              {clients.map((client) => (
                <UnstyledButton key={client.client_id} onClick={() => setSelected(client.client_id)} p="xs"
                  aria-current={client === current ? "true" : undefined}
                  style={{ borderRadius: 6, background: client === current ? "var(--mantine-primary-color-light)" : undefined }}>
                  <Text size="sm" fw={600}>{nameOf(client)}</Text>
                  <Text size="xs" c="dimmed">{client.client_id}{client.date_of_birth ? ` · born ${client.date_of_birth}` : ""}</Text>
                </UnstyledButton>
              ))}
              {more && (
                <Button size="xs" variant="subtle" loading={busy}
                  onClick={() => void search({ ...shown.args, offset: clients.length }, true)}>
                  Load more
                </Button>
              )}
            </Stack>
          </Grid.Col>
          <Grid.Col span={{ base: 12, sm: 7 }}>{current && <ClientDetails client={current} />}</Grid.Col>
        </Grid>
      )}
    </Stack>
  );
}
