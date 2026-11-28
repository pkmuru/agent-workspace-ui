import { Paper, SimpleGrid, Stack, Text, Title, UnstyledButton } from "@mantine/core";
import { IconMessageCircle } from "@tabler/icons-react";
import { AgentAvatar } from "@/features/agents/AgentAvatar";
import type { AgentInfo } from "@/features/agents/useAssistants";

/** First screen of a new chat: who you are talking to and a few starter prompts. */
export function EmptyState({ agent, onPick, disabled }: { agent: AgentInfo; onPick: (text: string) => void; disabled: boolean }) {
  const cols = Math.min(Math.max(agent.suggestions.length, 1), 3);
  return (
    <Stack align="center" gap="lg" py="xl" maw={720} mx="auto">
      <AgentAvatar agent={agent} size={56} />
      <Stack gap={4} align="center">
        <Title order={3} ta="center">
          {agent.name}
        </Title>
        <Text c="dimmed" size="sm" ta="center" maw={520}>
          {agent.description ?? "Ask anything to get started."}
        </Text>
      </Stack>
      {agent.suggestions.length > 0 && (
        <SimpleGrid cols={{ base: 1, sm: cols }} w="100%">
          {agent.suggestions.map(({ icon: Icon = IconMessageCircle, text, hint }) => (
            <UnstyledButton key={text} onClick={() => onPick(text)} disabled={disabled}>
              <Paper withBorder radius="md" p="md" h="100%">
                <Stack gap={6}>
                  <Icon size={20} color={`var(--mantine-color-${agent.color}-filled)`} />
                  <Text size="sm" fw={600}>
                    {text}
                  </Text>
                  {hint && (
                    <Text size="xs" c="dimmed">
                      {hint}
                    </Text>
                  )}
                </Stack>
              </Paper>
            </UnstyledButton>
          ))}
        </SimpleGrid>
      )}
    </Stack>
  );
}
