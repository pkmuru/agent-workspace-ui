import { Alert, Button, Group, SimpleGrid, Skeleton, Stack, Text, TextInput, ThemeIcon, Title } from "@mantine/core";
import { IconAlertCircle, IconRefresh, IconSearch, IconSparkles } from "@tabler/icons-react";
import { useMemo, useState } from "react";
import type { ChatError } from "@/lib/agent-server/agentTypes";
import { AgentCard } from "./AgentCard";
import type { AgentInfo } from "./useAssistants";

interface AgentPickerProps {
  agents: AgentInfo[] | undefined;
  loading: boolean;
  error?: ChatError;
  onRetry: () => void;
  onSelect: (agent: AgentInfo) => void;
  lastUsedId?: string | null;
}

/** The start screen: pick which agent to talk to, then the chat opens. */
export function AgentPicker({ agents, loading, error, onRetry, onSelect, lastUsedId }: AgentPickerProps) {
  const [query, setQuery] = useState("");
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = agents ?? [];
    if (!q) return list;
    return list.filter((a) => `${a.name} ${a.description ?? ""} ${a.graphId}`.toLowerCase().includes(q));
  }, [agents, query]);

  return (
    <Stack gap="lg" maw={960} mx="auto" py="xl" px={{ base: "sm", sm: "lg" }}>
      <Group gap="md" wrap="nowrap" align="flex-start">
        <ThemeIcon size={48} radius="xl" variant="light">
          <IconSparkles size={26} />
        </ThemeIcon>
        <Stack gap={2}>
          <Title order={2}>Choose an agent</Title>
          <Text c="dimmed" size="sm">
            Each agent has its own tools. A conversation stays with the agent you start it with.
          </Text>
        </Stack>
      </Group>

      {(agents?.length ?? 0) > 3 && (
        <TextInput
          value={query}
          onChange={(e) => setQuery(e.currentTarget.value)}
          placeholder="Search agents"
          leftSection={<IconSearch size={16} />}
          aria-label="Search agents"
          maw={420}
        />
      )}

      {error && (
        <Alert color="red" variant="light" icon={<IconAlertCircle size={18} />} title="Couldn't load the agents">
          <Stack gap="xs" align="flex-start">
            <Text size="sm">{error.message}</Text>
            <Button size="xs" variant="light" color="red" leftSection={<IconRefresh size={14} />} onClick={onRetry}>
              Try again
            </Button>
          </Stack>
        </Alert>
      )}

      <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="md">
        {loading &&
          !agents &&
          [0, 1, 2].map((i) => <Skeleton key={i} height={168} radius="md" data-testid="agent-skeleton" />)}
        {visible.map((agent) => (
          <AgentCard key={agent.id} agent={agent} lastUsed={agent.id === lastUsedId} onSelect={() => onSelect(agent)} />
        ))}
      </SimpleGrid>

      {!loading && !error && agents && visible.length === 0 && (
        <Text c="dimmed" size="sm">
          {agents.length === 0 ? "No agents are available for your account." : `No agent matches "${query}".`}
        </Text>
      )}
    </Stack>
  );
}
