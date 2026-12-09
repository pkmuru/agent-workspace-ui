import { Badge, Button, Group, Text, Tooltip } from "@mantine/core";
import { IconMessageQuestion } from "@tabler/icons-react";
import type { ReactNode } from "react";
import { CopyIcon } from "@/ui/entryUi";
import { AgentAvatar, M365AgentAvatar, MicrosoftLogo } from "./AgentAvatar";
import { isMicrosoftCopilot, type M365Agent } from "./m365AgentsApi";
import type { AgentInfo } from "./useAssistants";
import classes from "./AgentCard.module.css";

interface CardProps {
  logo: ReactNode;
  name: string;
  badges?: ReactNode;
  description?: string | null;
  /** Who built it. */
  maker: ReactNode;
  id: string;
  /** Starts a chat with the agent. Without it no chat can be started yet, and the card says so. */
  onUse?: () => void;
}

/**
 * An agent's card: the logo, the name with its badges, the description, who built it, and at the
 * foot the id (with a copy button) and "Ask a question". Only the button starts a chat. A long name
 * wraps; a long description is cut at three lines, and a long id at the end of its one line (the
 * whole id shows on hover, and the copy button copies all of it).
 */
function Card({ logo, name, badges, description, maker, id, onUse }: CardProps) {
  return (
    <div className={classes.card}>
      <div className={classes.top}>
        {logo}
        <div className={classes.body}>
          <Group gap={6} wrap="wrap">
            <Text fw={600} lh={1.3} className={classes.wrap}>
              {name}
            </Text>
            {badges}
          </Group>
          {description && (
            <Text size="sm" c="dimmed" lh={1.4} lineClamp={3}>
              {description}
            </Text>
          )}
          <Group gap={6} wrap="nowrap" mt={4}>
            {maker}
          </Group>
        </div>
      </div>
      <div className={classes.foot}>
        <Group gap={2} wrap="nowrap" miw={0}>
          <Text size="xs" c="dimmed" ff="monospace" truncate="end" title={id}>
            ID: {id}
          </Text>
          <CopyIcon value={id} label="Copy ID" />
        </Group>
        {onUse ? (
          <Tooltip label="Use this agent in a new chat" withArrow openDelay={300}>
            <Button size="xs" variant="light" leftSection={<IconMessageQuestion size={14} />} onClick={onUse}
              aria-label={`Ask ${name} a question`} className={classes.action}>
              Ask a question
            </Button>
          </Tooltip>
        ) : (
          <Text size="xs" c="dimmed" className={classes.action}>
            Chat coming soon
          </Text>
        )}
      </div>
    </div>
  );
}

/** One of our (STAAT) agents. */
export function AgentCard({ agent, lastUsed, onSelect }: { agent: AgentInfo; lastUsed: boolean; onSelect: () => void }) {
  return (
    <Card
      logo={<AgentAvatar agent={agent} size={44} />}
      name={agent.name}
      badges={
        <>
          {lastUsed && <Badge size="xs" variant="light" style={{ flexShrink: 0 }}>Last used</Badge>}
          {!agent.isDefault && <Badge size="xs" variant="light" color="grape" style={{ flexShrink: 0 }}>Custom</Badge>}
        </>
      }
      description={agent.description ?? "No description provided."}
      maker={
        <Text size="xs" c="dimmed" className={classes.wrap}>
          Built by STAAT · {agent.graphId}
          {agent.version ? ` · v${agent.version}` : ""}
        </Text>
      }
      id={agent.id}
      onUse={onSelect}
    />
  );
}

/** A Microsoft 365 agent. Without `onSelect` no chat can be started yet. */
export function M365AgentCard({ agent, onSelect }: { agent: M365Agent; onSelect?: () => void }) {
  return (
    <Card
      logo={<M365AgentAvatar agent={agent} size={44} />}
      name={agent.name}
      badges={isMicrosoftCopilot(agent) && <Badge size="xs" variant="light" color="gray" style={{ flexShrink: 0 }}>Built in</Badge>}
      description={agent.description}
      maker={
        <>
          <MicrosoftLogo size={12} />
          <Text size="xs" c="dimmed" className={classes.wrap}>
            {agent.provider ? `Built by ${agent.provider}` : "Microsoft 365"}
          </Text>
        </>
      }
      id={agent.id}
      onUse={onSelect}
    />
  );
}
