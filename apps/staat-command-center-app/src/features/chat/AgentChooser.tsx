import { Badge, Button, Group, Kbd, Loader, Modal, Stack, Text, TextInput } from "@mantine/core";
import { IconCirclePlusFilled, IconCornerDownLeft, IconSearch } from "@tabler/icons-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { M365AgentAvatar, MicrosoftLogo } from "@/features/agents/AgentAvatar";
import { isMicrosoftCopilot, type M365Agent } from "@/features/agents/m365AgentsApi";
import classes from "./AgentChooser.module.css";

/** The "@" chooser's agents and what picking one can do; ChatView builds it, the message box shows it. */
export interface M365Mentions {
  /** The user's Microsoft 365 agents; undefined while they load, or when they couldn't be listed. */
  agents: M365Agent[] | undefined;
  loading: boolean;
  error?: string;
  /** A message in this chat can go to one ("ask here"): the chat's assistant relays with Work IQ's `ask`. */
  askHere: boolean;
  /**
   * The Microsoft 365 agent this chat is with: the one it was opened with, or the first one asked
   * here. One per chat, so only it can be asked here; any other one opens in a new chat.
   */
  chatAgentId?: string;
  /** Starts a new chat with the agent; its message box starts with `draft`. */
  onNewChat: (agent: M365Agent, draft: string) => void;
}

interface ChooserProps {
  mentions: M365Mentions;
  /** The message being written goes to the agent, in this chat. */
  onAsk: (agent: M365Agent) => void;
  /** A new chat with the agent, taking the text along. */
  onNewChat: (agent: M365Agent) => void;
}

/** Under the name: who made it, and what it does when Work IQ says. */
const aboutAgent = (agent: M365Agent) =>
  [agent.provider && `by ${agent.provider}`, agent.description].filter(Boolean).join(" · ") || "Microsoft 365 agent";

/**
 * The "@" chooser: a dialog with a search box and the user's Microsoft 365 agents, the chat's own
 * first. Each row shows the agent's icon, name, maker and description, and its two actions:
 * "Ask here" (Enter, or a click on the row) and "New chat" (Shift+Enter). An agent that can't be
 * asked here (the chat's assistant can't pass a message on, or the chat is with another agent)
 * only offers "New chat". Esc closes it.
 */
export function AgentChooser({ opened, onClose, ...props }: ChooserProps & { opened: boolean; onClose: () => void }) {
  return (
    <Modal opened={opened} onClose={onClose} size="lg" radius="md" centered
      title={
        <Group gap={8} wrap="nowrap">
          <MicrosoftLogo size={16} />
          <Text fw={600}>Ask a Microsoft 365 agent</Text>
        </Group>
      }>
      {/* Mounted only while open, so it starts with an empty search each time. */}
      <ChooserBody {...props} />
    </Modal>
  );
}

function ChooserBody({ mentions, onAsk, onNewChat }: ChooserProps) {
  const { agents, loading, error, askHere, chatAgentId } = mentions;
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const listId = useId();
  const canAsk = (agent: M365Agent) => askHere && (!chatAgentId || agent.id === chatAgentId);
  const choose = (agent: M365Agent) => (canAsk(agent) ? onAsk : onNewChat)(agent);

  // The agents whose name, maker or description has the query, ignoring case; the chat's own first.
  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (agents ?? [])
      .filter((a) => [a.name, a.provider, a.description].some((text) => text?.toLowerCase().includes(q)))
      .sort((a, b) => Number(b.id === chatAgentId) - Number(a.id === chatAgentId));
  }, [agents, query, chatAgentId]);
  const current = Math.min(active, items.length - 1);
  const highlighted = items[current];

  useEffect(() => {
    list.current?.querySelector("[data-active]")?.scrollIntoView({ block: "nearest" });
  }, [current]);

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && items.length > 0) {
      e.preventDefault();
      setActive((current + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length);
    } else if (e.key === "Enter" && !e.nativeEvent.isComposing && highlighted) {
      e.preventDefault();
      if (e.shiftKey) onNewChat(highlighted);
      else choose(highlighted);
    }
  };

  const chatAgent = chatAgentId ? agents?.find((a) => a.id === chatAgentId) : undefined;
  const note = chatAgentId
    ? `This chat is with ${chatAgent?.name ?? "another Microsoft 365 agent"}: any other agent opens in a new chat.`
    : !askHere && "This agent can't pass a message on to them: choose one to start a new chat with it.";

  let body: React.ReactNode;
  if (error) {
    body = <Text size="sm" c="red" role="alert">{error}</Text>;
  } else if (items.length === 0) {
    body = loading ? (
      <Group gap="xs" wrap="nowrap" py="md" justify="center">
        <Loader size="xs" aria-label="Loading Microsoft 365 agents" />
        <Text size="sm" c="dimmed">Getting your Microsoft 365 agents… this can take up to a minute.</Text>
      </Group>
    ) : (
      <Text size="sm" c="dimmed" py="md" ta="center">
        {query.trim() ? `No agent matches “${query.trim()}”.` : "No Microsoft 365 agents are available to you."}
      </Text>
    );
  } else {
    body = (
      <div ref={list} className={classes.list} role="listbox" id={listId} aria-label="Microsoft 365 agents">
        {items.map((agent, index) => (
          <div key={agent.id} id={`${listId}-${index}`} role="option" aria-selected={index === current} className={classes.item}
            data-active={index === current || undefined}
            onMouseEnter={() => setActive(index)}
            onClick={() => choose(agent)}>
            <M365AgentAvatar agent={agent} size={36} />
            <div className={classes.text}>
              <Group gap={6} wrap="nowrap">
                <Text size="sm" fw={600} truncate>{agent.name}</Text>
                {agent.id === chatAgentId && <Badge size="xs" variant="light" className={classes.badge}>This chat</Badge>}
                {isMicrosoftCopilot(agent) && <Badge size="xs" variant="light" color="gray" className={classes.badge}>Built in</Badge>}
              </Group>
              <Text size="xs" c="dimmed" truncate>{aboutAgent(agent)}</Text>
            </div>
            <Group gap={6} wrap="nowrap">
              {canAsk(agent) && (
                <Button size="compact-xs" variant="light" leftSection={<IconCornerDownLeft size={12} />} aria-label={`Ask ${agent.name} here`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onAsk(agent);
                  }}>
                  Ask here
                </Button>
              )}
              <Button size="compact-xs" variant="default" leftSection={<IconCirclePlusFilled size={14} />} aria-label={`New chat with ${agent.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onNewChat(agent);
                }}>
                New chat
              </Button>
            </Group>
          </div>
        ))}
      </div>
    );
  }

  return (
    <Stack gap="sm">
      <TextInput data-autofocus placeholder="Search agents" leftSection={<IconSearch size={16} />} value={query}
        onChange={(e) => {
          setQuery(e.currentTarget.value);
          setActive(0);
        }}
        onKeyDown={onKeyDown}
        aria-label="Search agents" aria-controls={listId}
        aria-activedescendant={highlighted ? `${listId}-${current}` : undefined} />
      {note && <Text size="xs" c="dimmed">{note}</Text>}
      {body}
      <Group gap="md" className={classes.keys}>
        <Text size="xs" c="dimmed"><Kbd size="xs">↑</Kbd> <Kbd size="xs">↓</Kbd> choose</Text>
        {highlighted && canAsk(highlighted) && <Text size="xs" c="dimmed"><Kbd size="xs">Enter</Kbd> ask here</Text>}
        <Text size="xs" c="dimmed">
          {highlighted && canAsk(highlighted) ? <><Kbd size="xs">Shift</Kbd> + <Kbd size="xs">Enter</Kbd></> : <Kbd size="xs">Enter</Kbd>} new chat
        </Text>
        <Text size="xs" c="dimmed"><Kbd size="xs">Esc</Kbd> close</Text>
      </Group>
    </Stack>
  );
}
