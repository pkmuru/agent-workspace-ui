import { ActionIcon, Group, Text, Textarea, Tooltip } from "@mantine/core";
import { IconArrowUp, IconPlayerStopFilled, IconSlash } from "@tabler/icons-react";
import { memo, useId, useLayoutEffect, useRef, useState } from "react";
import type { AgentInfo } from "@/features/agents/useAssistants";
import type { MessageReference } from "@/lib/agent-server/agentTypes";
import { ContextChips, type SkillControls } from "./ContextChips";
import { ContextMenu, type ContextMenuHandle } from "./ContextMenu";
import type { ContextItem, ContextSource } from "./contextSources";
import { insertSlash, openedSlash, replaceSlashQuery, type SlashQuery, slashQueryAt } from "./slashQuery";
import classes from "./Composer.module.css";

/** Shown under the message box. */
export const AI_DISCLAIMER =
  "AI-generated content may be incorrect. Please check for mistakes. Do not enter Strictly Confidential Data.";

/** The "/" menu opens on the tab used last in this browser tab. */
const TAB_KEY = "chat.contextTab";

function savedTab(): string {
  try {
    return sessionStorage.getItem(TAB_KEY) ?? "skills";
  } catch {
    return "skills";
  }
}

const sameReference = (a: MessageReference, b: MessageReference) => a.kind === b.kind && a.id === b.id;

interface ComposerProps {
  running: boolean;
  blocked: boolean;
  placeholder?: string;
  /** The text and the references whose name is still in it. */
  onSend: (text: string, references: MessageReference[]) => void;
  onStop: () => void;
  agent: AgentInfo;
  /** The "/" menu's tabs for this agent. */
  sources: readonly ContextSource[];
  /** The conversation's skill chips; null for an agent without skills. */
  skills: SkillControls | null;
}

/**
 * Message box: the context chips, a field that grows with the text, the toolbar ("/" on the
 * left, send / stop on the right) and the AI disclaimer below the box. Enter sends, Shift+Enter
 * adds a line. Typing "/" at the start or after a space opens the "/" menu above the box; focus
 * stays in the field, which forwards ↑ ↓ Enter Tab Esc to the menu.
 * Memoised so streamed tokens do not re-render it: the autosizing textarea measures
 * itself on every render, which forces a layout of the page.
 */
export const Composer = memo(function Composer({
  running, blocked, placeholder = "Send a Message", onSend, onStop, agent, sources, skills,
}: ComposerProps) {
  const [text, setText] = useState("");
  const [references, setReferences] = useState<MessageReference[]>([]);
  /** The open menu's "/query"; null when closed. */
  const [menu, setMenu] = useState<SlashQuery | null>(null);
  const [tab, setTab] = useState(savedTab);
  const input = useRef<HTMLTextAreaElement>(null);
  const menuHandle = useRef<ContextMenuHandle>(null);
  const pasted = useRef(false);
  const caretAfter = useRef<number | null>(null);
  const menuId = useId();
  const canSend = text.trim().length > 0 && !running && !blocked;
  const activeTab = sources.some((s) => s.key === tab) ? tab : sources[0]?.key;
  const menuOpen = !!menu && !!activeTab;

  // Put the caret where an edit made by code (a pick, the "/" button) says.
  useLayoutEffect(() => {
    const el = input.current;
    if (el && caretAfter.current !== null) {
      el.focus();
      el.setSelectionRange(caretAfter.current, caretAfter.current);
      caretAfter.current = null;
    }
  }, [text]);

  const edit = (next: { text: string; caret: number }) => {
    caretAfter.current = next.caret;
    setText(next.text);
  };

  // The menu stays open while the "/query" before the caret is the one it opened with.
  const follow = (value: string, caret: number) =>
    setMenu((open) => {
      if (!open) return open;
      const query = slashQueryAt(value, caret);
      return query && query.start === open.start ? query : null;
    });

  const chooseTab = (key: string) => {
    setTab(key);
    try {
      sessionStorage.setItem(TAB_KEY, key);
    } catch {
      // Storage may be off; the tab is then remembered until reload only.
    }
  };

  const stepTab = (step: 1 | -1) => {
    const index = sources.findIndex((s) => s.key === activeTab);
    chooseTab(sources[(index + step + sources.length) % sources.length].key);
  };

  const isAdded = (source: ContextSource, item: ContextItem) =>
    source.scope === "conversation"
      ? !!skills?.row.chips.some((c) => c.name === item.id)
      : !!item.reference && references.some((r) => sameReference(r, item.reference!));

  const pick = (source: ContextSource, item: ContextItem) => {
    if (!menu) return;
    if (source.scope === "conversation") {
      // A skill: a chip (or no more chip, if it was there); the "/query" goes.
      skills?.toggle(item.id);
      edit(replaceSlashQuery(text, menu, ""));
    } else {
      const reference = item.reference;
      if (!reference || references.some((r) => sameReference(r, reference))) return;
      // A person: the name goes in the sentence, and a chip says exactly who it is.
      setReferences([...references, reference]);
      edit(replaceSlashQuery(text, menu, item.title));
    }
    setMenu(null);
  };

  const openFromButton = () => {
    const el = input.current;
    const caret = el && document.activeElement === el ? el.selectionStart : text.length;
    const next = insertSlash(text, caret);
    edit(next);
    setMenu({ start: next.caret - 1, end: next.caret, query: "" });
  };

  const submit = () => {
    if (!canSend) return;
    // A reference whose name was edited out of the text no longer belongs to the message.
    onSend(text, references.filter((r) => text.includes(r.displayName)));
    setText("");
    setReferences([]);
    setMenu(null);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (menuOpen) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        menuHandle.current?.move(e.key === "ArrowDown" ? 1 : -1);
        return;
      }
      if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
        e.preventDefault();
        menuHandle.current?.pick();
        return;
      }
      if (e.key === "Tab") {
        e.preventDefault();
        stepTab(e.shiftKey ? -1 : 1);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setMenu(null);
        return;
      }
    }
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <div className={classes.root}>
      {menuOpen && activeTab && (
        <ContextMenu ref={menuHandle} id={menuId} sources={sources} tab={activeTab} query={menu.query} agent={agent}
          isAdded={isAdded} onTab={chooseTab} onPick={pick} />
      )}
      <div
        className={classes.composer}
        data-blocked={blocked || undefined}
        // Clicking the padding or the toolbar background puts the cursor in the field.
        onMouseDown={(e) => {
          const target = e.target as HTMLElement;
          if (!blocked && (target === e.currentTarget || target.dataset.toolbar !== undefined)) {
            e.preventDefault();
            input.current?.focus();
          }
        }}
      >
        <ContextChips skills={skills} references={references}
          onRemoveReference={(reference) => setReferences(references.filter((r) => r !== reference))} />
        <Textarea
          ref={input}
          value={text}
          onChange={(e) => {
            const value = e.currentTarget.value;
            const caret = e.currentTarget.selectionStart;
            const opened = sources.length > 0 ? openedSlash(text, value, caret, pasted.current) : null;
            pasted.current = false;
            setText(value);
            if (opened) setMenu(opened);
            else follow(value, caret);
          }}
          onPaste={() => {
            pasted.current = true;
          }}
          onSelect={(e) => follow(e.currentTarget.value, e.currentTarget.selectionStart)}
          onBlur={() => setMenu(null)}
          onKeyDown={onKeyDown}
          placeholder={blocked ? "Answer the request above to continue" : placeholder}
          disabled={blocked}
          autosize
          minRows={1}
          maxRows={12}
          variant="unstyled"
          classNames={{ input: classes.input }}
          aria-label="Message"
          aria-haspopup="listbox"
          aria-expanded={menuOpen}
          aria-controls={menuOpen ? menuId : undefined}
        />
        <Group className={classes.toolbar} justify="space-between" wrap="nowrap" data-toolbar="">
          {sources.length > 0 ? (
            <Tooltip label="Add skills and people · /">
              <ActionIcon size={28} radius="sm" variant="subtle" color="gray" disabled={blocked} aria-label="Add skills and people"
                onMouseDown={(e) => e.preventDefault()} onClick={openFromButton}>
                <IconSlash size={16} />
              </ActionIcon>
            </Tooltip>
          ) : <span />}
          {running ? (
            <Tooltip label="Stop">
              <ActionIcon size={32} radius="xl" variant="filled" onClick={onStop} aria-label="Stop">
                <IconPlayerStopFilled size={14} />
              </ActionIcon>
            </Tooltip>
          ) : (
            <ActionIcon className={classes.send} size={32} radius="sm" variant="filled" onClick={submit} disabled={!canSend}
              aria-label="Send">
              <IconArrowUp size={18} stroke={2} />
            </ActionIcon>
          )}
        </Group>
      </div>
      <Text className={classes.disclaimer} size="xs" c="dimmed" ta="center">
        {AI_DISCLAIMER}
      </Text>
    </div>
  );
});
