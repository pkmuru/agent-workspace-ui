import { ThemeIcon } from "@mantine/core";
import type { AgentInfo } from "./useAssistants";

export function AgentAvatar({ agent, size = 40 }: { agent: Pick<AgentInfo, "icon" | "color">; size?: number }) {
  const Icon = agent.icon;
  return (
    <ThemeIcon size={size} radius="md" variant="light" color={agent.color} style={{ flexShrink: 0 }}>
      <Icon size={Math.round(size * 0.55)} />
    </ThemeIcon>
  );
}
