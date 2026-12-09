import { Badge, Group, Stack, Text, UnstyledButton } from "@mantine/core";
import { IconArrowRight } from "@tabler/icons-react";
import { AgentAvatar, M365AgentAvatar, MicrosoftLogo } from "./AgentAvatar";
import { isMicrosoftCopilot, type M365Agent } from "./m365AgentsApi";
import type { AgentInfo } from "./useAssistants";
import classes from "./AgentCard.module.css";

function StartChat() {
  return (
    <Group gap={4} wrap="nowrap" className={classes.start}>
      <Text size="sm" fw={600}>
        Start chat
      </Text>
      <IconArrowRight size={16} />
    </Group>
  );
}

/** One of our agents: a click starts a chat with it. */
export function AgentCard({ agent, lastUsed, onSelect }: { agent: AgentInfo; lastUsed: boolean; onSelect: () => void }) {
  return (
    <UnstyledButton className={classes.card} onClick={onSelect} aria-label={`Start a chat with ${agent.name}`}>
      <Group gap="sm" wrap="nowrap" align="flex-start" mb="sm">
        <AgentAvatar agent={agent} />
        <Stack gap={4} style={{ minWidth: 0 }}>
          <Text fw={600} lh={1.3}>
            {agent.name}
          </Text>
          <Group gap={4}>
            {lastUsed && (
              <Badge size="xs" variant="light">
                Last used
              </Badge>
            )}
            {!agent.isDefault && (
              <Badge size="xs" variant="light" color="grape">
                Custom
              </Badge>
            )}
          </Group>
        </Stack>
      </Group>
      <Text size="sm" c="dimmed" lineClamp={3} className={classes.description}>
        {agent.description ?? "No description provided."}
      </Text>
      <Group justify="space-between" mt="md" wrap="nowrap">
        <Text size="xs" c="dimmed" ff="monospace" truncate>
          {agent.graphId}
          {agent.version ? ` · v${agent.version}` : ""}
        </Text>
        <StartChat />
      </Group>
    </UnstyledButton>
  );
}

/** A Microsoft 365 agent. Without `onSelect` no chat can be started yet, and the card says so. */
export function M365AgentCard({ agent, onSelect }: { agent: M365Agent; onSelect?: () => void }) {
  return (
    <UnstyledButton className={classes.card} onClick={onSelect} disabled={!onSelect} aria-label={`Start a chat with ${agent.name}`}>
      <Group gap="sm" wrap="nowrap" align="flex-start" mb="sm">
        <M365AgentAvatar agent={agent} />
        <Stack gap={4} style={{ minWidth: 0 }}>
          <Group gap={6}>
            <Text fw={600} lh={1.3}>
              {agent.name}
            </Text>
            {isMicrosoftCopilot(agent) && (
              <Badge size="xs" variant="light" color="gray">
                Built in
              </Badge>
            )}
          </Group>
          <Group gap={6} wrap="nowrap">
            <MicrosoftLogo size={12} />
            <Text size="xs" c="dimmed" truncate>
              {agent.provider ? `Microsoft 365 · by ${agent.provider}` : "Microsoft 365"}
            </Text>
          </Group>
        </Stack>
      </Group>
      <Text size="sm" c="dimmed" lineClamp={3} className={classes.description}>
        {agent.description}
      </Text>
      <Group justify="flex-end" mt="md">
        {onSelect ? <StartChat /> : <Text size="xs" c="dimmed">Chat coming soon</Text>}
      </Group>
    </UnstyledButton>
  );
}
