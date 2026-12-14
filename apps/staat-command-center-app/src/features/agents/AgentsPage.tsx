import { Alert, Button, Group, ScrollArea, SimpleGrid, Skeleton, Stack, Tabs, Text, TextInput, Title } from "@mantine/core";
import { ApiError } from "@staat-app/api-client/http";
import { IconAlertCircle, IconRefresh, IconSearch } from "@tabler/icons-react";
import { type ReactNode, useState } from "react";
import { config } from "@/config";
import { AgentsIcon, MicrosoftLogo } from "./AgentAvatar";
import { AgentCard, M365AgentCard } from "./AgentCard";
import type { AgentSource, AgentsRoute } from "./agentsRoute";
import type { M365Agent } from "./m365AgentsApi";
import type { AgentInfo, AssistantsState } from "./useAssistants";
import { useM365Agents } from "./useM365Agents";

interface AgentsPageProps {
  route: AgentsRoute;
  go: (route: AgentsRoute) => void;
  /** STAAT agents: the Agent Server's assistants. */
  ours: AssistantsState;
  lastUsedId: string | null;
  onStartChat: (agent: AgentInfo) => void;
  /** Absent while no assistant relays chats to Microsoft 365 agents (config.m365Agents.relayAssistant). */
  onStartM365Chat?: (agent: M365Agent) => void;
}

/**
 * My Agents: STAAT agents (ours) and the user's Microsoft 365 agents. Each source is a section with its own
 * loading and error states, so ours show at once while Microsoft 365 takes its time. A card starts
 * a chat with that agent.
 */
export function AgentsPage({ route, go, ours, lastUsedId, onStartChat, onStartM365Chat }: AgentsPageProps) {
  const m365 = useM365Agents();
  const [query, setQuery] = useState("");
  const withM365 = config.m365Agents.enabled;
  const source = withM365 ? route.source : "ours";
  const count = (n: number | undefined) => (n === undefined ? "" : ` (${n})`);

  return (
    <Stack h="100%" gap={0}>
      <Group gap="lg" wrap="nowrap" align="flex-end" px="lg" pt={8} style={{ borderBottom: "1px solid var(--mantine-color-default-border)" }}>
        <Group gap={6} pb={8} wrap="nowrap">
          <AgentsIcon size={18} />
          <Text fw={700}>My Agents</Text>
        </Group>
        {withM365 && (
          <Tabs value={source} onChange={(v) => v && go({ source: v as AgentSource })}>
            <Tabs.List style={{ borderBottom: 0 }}>
              <Tabs.Tab value="all">All</Tabs.Tab>
              <Tabs.Tab value="ours">STAAT Agents{count(ours.agents?.length)}</Tabs.Tab>
              <Tabs.Tab value="m365" leftSection={<MicrosoftLogo />}>Microsoft 365{count(m365.data?.length)}</Tabs.Tab>
            </Tabs.List>
          </Tabs>
        )}
      </Group>
      <ScrollArea style={{ flex: 1 }}>
        <Stack gap="xl" maw={1100} mx="auto" py="lg" px={{ base: "sm", sm: "lg" }}>
          <TextInput value={query} onChange={(e) => setQuery(e.currentTarget.value)} placeholder="Search agents"
            leftSection={<IconSearch size={16} />} aria-label="Search agents" maw={420} />

          {source !== "m365" && (
            <Section title="STAAT Agents">
              <OurAgents ours={ours} query={query} lastUsedId={lastUsedId} onStart={onStartChat} />
            </Section>
          )}

          {source !== "ours" && (
            <Section title="Microsoft 365 agents" icon={<MicrosoftLogo size={16} />}
              action={m365.data && (
                <Button size="compact-sm" variant="subtle" color="gray" leftSection={<IconRefresh size={14} />}
                  loading={m365.isFetching} onClick={() => void m365.refetch()}>
                  Refresh
                </Button>
              )}>
              {m365.isPending ? (
                <Stack gap="sm">
                  <Text size="sm" c="dimmed">Getting your Microsoft 365 agents… This can take up to a minute.</Text>
                  <Cards><Placeholders /></Cards>
                </Stack>
              ) : m365.error ? (
                <M365Problem error={m365.error} retrying={m365.isFetching} onRetry={() => void m365.refetch()} />
              ) : (
                <M365Agents agents={m365.data} query={query} onStart={onStartM365Chat} />
              )}
            </Section>
          )}
        </Stack>
      </ScrollArea>
    </Stack>
  );
}

const matches = (query: string, ...fields: (string | null | undefined)[]) =>
  fields.join(" ").toLowerCase().includes(query.trim().toLowerCase());

function OurAgents({ ours, query, lastUsedId, onStart }: { ours: AssistantsState; query: string; lastUsedId: string | null; onStart: (agent: AgentInfo) => void }) {
  if (ours.error) {
    return (
      <Alert color="red" variant="light" icon={<IconAlertCircle size={18} />} title="Couldn't load the agents">
        <Stack gap="xs" align="flex-start">
          <Text size="sm">{ours.error.message}</Text>
          <Button size="xs" variant="light" color="red" leftSection={<IconRefresh size={14} />} onClick={ours.reload}>
            Try again
          </Button>
        </Stack>
      </Alert>
    );
  }
  if (!ours.agents) return <Cards><Placeholders /></Cards>;
  const visible = ours.agents.filter((a) => matches(query, a.name, a.description, a.graphId));
  if (visible.length === 0) return <Note>{ours.agents.length === 0 ? "No agents are available for your account." : `No agent matches "${query}".`}</Note>;
  return (
    <Cards>
      {visible.map((agent) => (
        <AgentCard key={agent.id} agent={agent} lastUsed={agent.id === lastUsedId} onSelect={() => onStart(agent)} />
      ))}
    </Cards>
  );
}

function M365Agents({ agents, query, onStart }: { agents: M365Agent[]; query: string; onStart?: (agent: M365Agent) => void }) {
  const visible = agents.filter((a) => matches(query, a.name, a.provider, a.description));
  if (visible.length === 0) return <Note>{agents.length === 0 ? "No Microsoft 365 agents are available to you." : `No agent matches "${query}".`}</Note>;
  return (
    <Cards>
      {visible.map((agent) => (
        <M365AgentCard key={agent.id} agent={agent} onSelect={onStart && (() => onStart(agent))} />
      ))}
    </Cards>
  );
}

/** Why the list didn't come: not set up on our API (nothing to try), or a failure worth another try. */
function M365Problem({ error, retrying, onRetry }: { error: Error; retrying: boolean; onRetry: () => void }) {
  const status = error instanceof ApiError ? error.status : undefined;
  if (status === 503) return <Note>Microsoft 365 agents aren't set up on this server.</Note>;
  return (
    <Alert color="orange" variant="light" icon={<IconAlertCircle size={18} />} title="Couldn't load your Microsoft 365 agents">
      <Stack gap="xs" align="flex-start">
        <Text size="sm">{status === 504 ? "Microsoft 365 took too long to answer." : error.message}</Text>
        <Button size="xs" variant="light" color="orange" leftSection={<IconRefresh size={14} />} loading={retrying} onClick={onRetry}>
          Try again
        </Button>
      </Stack>
    </Alert>
  );
}

function Section({ title, icon, action, children }: { title: string; icon?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <Stack gap="sm" component="section" aria-label={title}>
      <Group justify="space-between" wrap="nowrap">
        <Group gap={8} wrap="nowrap">
          {icon}
          <Title order={2} size="h4">{title}</Title>
        </Group>
        {action}
      </Group>
      {children}
    </Stack>
  );
}

function Cards({ children }: { children: ReactNode }) {
  return <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="md">{children}</SimpleGrid>;
}

function Placeholders() {
  return [0, 1, 2].map((i) => <Skeleton key={i} height={164} radius={12} data-testid="agent-skeleton" />);
}

function Note({ children }: { children: ReactNode }) {
  return <Text size="sm" c="dimmed">{children}</Text>;
}
