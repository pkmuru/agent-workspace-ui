import { ActionIcon, Group, Loader, Paper, Text, Tooltip } from "@mantine/core";
import { IconMessagePlus } from "@tabler/icons-react";
import { type Ref, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { M365AgentAvatar, MicrosoftLogo } from "@/features/agents/AgentAvatar";
import type { M365Agent } from "@/features/agents/m365AgentsApi";
import menuClasses from "./ContextMenu.module.css";
import classes from "./AgentMenu.module.css";

/** The "@" menu's agents and what picking one can do; ChatView builds it, the message box shows it. */
export interface M365Mentions {
  /** The user's Microsoft 365 agents; undefined while they load, or when they couldn't be listed. */
  agents: M365Agent[] | undefined;
  loading: boolean;
  error?: string;
  /** A message in this chat can go to one ("ask here"): the chat's assistant relays with Work IQ's `ask`. */
  askHere: boolean;
  /** Starts a new chat with the agent; its message box starts with `draft`. */
  onNewChat: (agent: M365Agent, draft: string) => void;
}

/** What the message box asks of the open menu while focus stays in the box. */
export interface AgentMenuHandle {
  /** ↑ ↓: the previous or next agent. */
  move: (step: 1 | -1) => void;
  /** Enter: ask the highlighted agent here, or start a new chat with it where that can't be. */
  pick: () => void;
  /** Shift+Enter: start a new chat with the highlighted agent. */
  pickNewChat: () => void;
}

/**
 * The "@" menu above the message box: the user's Microsoft 365 agents. Enter (or a click) sends
 * the message being written to the agent, in this chat; the row's "new chat" button (or
 * Shift+Enter) starts a chat with it instead, taking the text along. In a chat whose agent can't
 * pass a message on, every pick starts a new chat. It never takes focus: the message box forwards
 * ↑ ↓ Enter to it through `ref`.
 */
export function AgentMenu({ ref, id, mentions, query, onAsk, onNewChat }: {
  ref: Ref<AgentMenuHandle>;
  id: string;
  mentions: M365Mentions;
  query: string;
  onAsk: (agent: M365Agent) => void;
  onNewChat: (agent: M365Agent) => void;
}) {
  const { agents, loading, error, askHere } = mentions;
  // The agents whose name or maker has the query, ignoring case.
  const items = useMemo(() => {
    const q = query.toLowerCase();
    return (agents ?? []).filter((a) => a.name.toLowerCase().includes(q) || (a.provider ?? "").toLowerCase().includes(q));
  }, [agents, query]);
  const [active, setActive] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  // A new query starts at the top.
  useEffect(() => setActive(0), [query]);
  const current = Math.min(active, items.length - 1);

  useImperativeHandle(ref, () => ({
    move: (step) => {
      if (items.length > 0) setActive((current + step + items.length) % items.length);
    },
    pick: () => {
      const agent = items[current];
      if (agent) (askHere ? onAsk : onNewChat)(agent);
    },
    pickNewChat: () => {
      if (items[current]) onNewChat(items[current]);
    },
  }), [items, current, askHere, onAsk, onNewChat]);

  useEffect(() => {
    list.current?.querySelector("[data-active]")?.scrollIntoView({ block: "nearest" });
  }, [current]);

  let body: React.ReactNode;
  if (error) {
    body = <Text size="sm" c="red" px="sm" py="xs" role="alert">{error}</Text>;
  } else if (items.length === 0) {
    body = loading ? (
      <Group gap="xs" px="sm" py="xs" wrap="nowrap">
        <Loader size="xs" aria-label="Loading Microsoft 365 agents" />
        <Text size="sm" c="dimmed">Getting your Microsoft 365 agents… this can take up to a minute.</Text>
      </Group>
    ) : (
      <Text size="sm" c="dimmed" px="sm" py="xs">
        {query ? `No agent matches “${query}”.` : "No Microsoft 365 agents are available to you."}
      </Text>
    );
  } else {
    body = (
      <div ref={list} className={menuClasses.list} role="listbox" id={id} aria-label="Microsoft 365 agents">
        {items.map((agent, index) => (
          <div key={agent.id} id={`${id}-${index}`} role="option" aria-selected={index === current} className={classes.item}
            data-active={index === current || undefined}
            // Focus stays in the message box.
            onMouseDown={(e) => e.preventDefault()}
            onMouseEnter={() => setActive(index)}
            onClick={() => (askHere ? onAsk : onNewChat)(agent)}>
            <M365AgentAvatar agent={agent} size={24} />
            <Text size="sm" fw={500} truncate className={menuClasses.title}>{agent.name}</Text>
            <Text size="xs" c="dimmed" truncate>{agent.provider ?? ""}</Text>
            {askHere ? (
              <Tooltip label="New chat with this agent" withArrow openDelay={300}>
                <ActionIcon size={24} variant="subtle" color="gray" aria-label={`New chat with ${agent.name}`}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onNewChat(agent);
                  }}>
                  <IconMessagePlus size={14} />
                </ActionIcon>
              </Tooltip>
            ) : <span />}
          </div>
        ))}
      </div>
    );
  }

  return (
    <Paper className={menuClasses.menu} shadow="md" withBorder radius="md" data-testid="agent-menu">
      <Group gap={6} wrap="nowrap" className={classes.head}>
        <MicrosoftLogo size={14} />
        <Text size="sm" fw={600}>Microsoft 365 agents</Text>
      </Group>
      {!askHere && (
        <Text size="xs" c="dimmed" className={classes.note}>
          This agent can't pass a message on to them: choose one to start a new chat with it.
        </Text>
      )}
      {body}
      <Text size="xs" c="dimmed" className={menuClasses.keys}>
        {askHere ? "↑↓ choose · Enter ask here · Shift+Enter new chat · Esc close" : "↑↓ choose · Enter new chat · Esc close"}
      </Text>
    </Paper>
  );
}
