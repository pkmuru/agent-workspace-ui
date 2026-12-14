import { Box, Center, Group, Loader, Paper, Text, UnstyledButton } from "@mantine/core";
import { IconCheck } from "@tabler/icons-react";
import { type Ref, useEffect, useImperativeHandle, useRef, useState } from "react";
import type { AgentInfo } from "@/features/agents/useAssistants";
import type { ContextItem, ContextSource } from "./contextSources";
import classes from "./ContextMenu.module.css";

/** What the message box asks of the open menu while focus stays in the box. */
export interface ContextMenuHandle {
  /** ↑ ↓: the previous or next item. */
  move: (step: 1 | -1) => void;
  /** Enter: add the highlighted item. */
  pick: () => void;
}

interface ListProps {
  ref: Ref<ContextMenuHandle>;
  id: string;
  source: ContextSource;
  query: string;
  agent: AgentInfo;
  isAdded: (source: ContextSource, item: ContextItem) => boolean;
  onPick: (source: ContextSource, item: ContextItem) => void;
}

/** The active tab's list. Keyed by the tab, so each tab calls its own `useItems` hook. */
function SourceList({ ref, id, source, query, agent, isAdded, onPick }: ListProps) {
  const { items, loading, error, empty } = source.useItems(query, agent);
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
      if (items[current]) onPick(source, items[current]);
    },
  }), [items, current, source, onPick]);

  useEffect(() => {
    list.current?.querySelector("[data-active]")?.scrollIntoView({ block: "nearest" });
  }, [current]);

  if (error) return <Text size="sm" c="red" px="sm" py="xs" role="alert">{error}</Text>;
  if (items.length === 0) {
    return loading ? (
      <Center py="sm"><Loader size="xs" aria-label={`Loading ${source.label.toLowerCase()}`} /></Center>
    ) : (
      <Text size="sm" c="dimmed" px="sm" py="xs">{empty}</Text>
    );
  }
  return (
    <div ref={list} className={classes.list} role="listbox" id={id} aria-label={source.label} aria-busy={loading || undefined}>
      {items.map((item, index) => {
        const added = isAdded(source, item);
        return (
          <UnstyledButton key={item.id} id={`${id}-${index}`} className={classes.item} role="option" aria-selected={index === current}
            data-active={index === current || undefined}
            // Focus stays in the message box.
            onMouseDown={(e) => e.preventDefault()}
            onMouseEnter={() => setActive(index)}
            onClick={() => onPick(source, item)}>
            <Box className={classes.avatar}>{item.avatar}</Box>
            <Text size="sm" fw={500} truncate className={classes.title}>{item.title}</Text>
            {item.detail && <Text size="xs" c="dimmed" truncate className={classes.detail}>{item.detail}</Text>}
            {added && <IconCheck size={16} className={classes.added} aria-label="Added" />}
          </UnstyledButton>
        );
      })}
    </div>
  );
}

/**
 * The "/" menu above the message box: a tab per source, the active tab's list and the keys. It
 * never takes focus: the message box forwards ↑ ↓ Enter to it through `ref`.
 */
export function ContextMenu({ ref, id, sources, tab, query, agent, isAdded, onTab, onPick }: {
  ref: Ref<ContextMenuHandle>;
  id: string;
  sources: readonly ContextSource[];
  tab: string;
  query: string;
  agent: AgentInfo;
  isAdded: (source: ContextSource, item: ContextItem) => boolean;
  onTab: (key: string) => void;
  onPick: (source: ContextSource, item: ContextItem) => void;
}) {
  const source = sources.find((s) => s.key === tab) ?? sources[0];
  return (
    <Paper className={classes.menu} shadow="md" withBorder radius="md" data-testid="context-menu">
      <Group gap={4} className={classes.tabs} role="tablist" aria-label="Add to the chat">
        {sources.map((s) => (
          <UnstyledButton key={s.key} role="tab" aria-selected={s.key === source.key} className={classes.tab}
            data-active={s.key === source.key || undefined}
            onMouseDown={(e) => e.preventDefault()} onClick={() => onTab(s.key)}>
            <s.icon size={14} />
            {s.label}
          </UnstyledButton>
        ))}
      </Group>
      <SourceList key={source.key} ref={ref} id={id} source={source} query={query} agent={agent} isAdded={isAdded} onPick={onPick} />
      <Text size="xs" c="dimmed" className={classes.keys}>↑↓ choose · Enter add · Tab next tab · Esc close</Text>
    </Paper>
  );
}
