import { ActionIcon, Box, Button, Center, Group, Loader, ScrollArea, Stack, Text, Tooltip, UnstyledButton } from "@mantine/core";
import { IconArrowsDiagonal, IconArrowsDiagonalMinimize2, IconArrowsExchange, IconFolder, IconX } from "@tabler/icons-react";
import { type RefObject, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/auth/AuthContext";
import { AgentAvatar } from "@/features/agents/AgentAvatar";
import type { AgentInfo } from "@/features/agents/useAssistants";
import { DocumentPanel } from "@/features/rich-content/document/DocumentPanel";
import { DocumentPreviewContext, type HtmlDocument } from "@/features/rich-content/document/documentPreview";
import { usePublishedSkills } from "@/features/skills/useSkills";
import { ChatActionsContext } from "@/features/tool-ui/ChatActions";
import { useAgentClient } from "@/lib/agent-server/AgentClientContext";
import type { MessageReference, TranscriptItem } from "@/lib/agent-server/agentTypes";
import { Composer } from "./Composer";
import type { SkillControls } from "./ContextChips";
import { CONTEXT_SOURCES } from "./contextSources";
import { EmptyState } from "./EmptyState";
import { type SkillChange, selectionToSend, skillRow, toggleSkill, updateSkills } from "./skillSelection";
import { lastTurnId } from "./transcript";
import { Transcript } from "./Transcript";
import { type AgentChat, useAgentChat } from "./useAgentChat";
import classes from "./ChatView.module.css";

/** Narrower than this, a document covers the conversation instead of sharing the width with it. */
const SPLIT_WIDTH = 960;

interface ChatViewProps {
  agent: AgentInfo;
  /** null for a new conversation; the server assigns the id on the first message. */
  threadId: string | null;
  onThreadId: (threadId: string) => void;
  onSwitchAgent: () => void;
  /** Called after a run settles so the conversation list can refresh. */
  onSettled: () => void;
  /** The project the chat is in (shown as a link to the project page). */
  project?: { id: string; name: string };
  onOpenProject?: () => void;
  /**
   * The chat window: "full" covers the page, "side" is docked beside it, "bar" is the docked
   * window where there is no room beside the page (a phone): only its header shows.
   */
  view: "full" | "side" | "bar";
  /** Still mounted so its answer keeps streaming, but another chat (or none) is shown. */
  hidden?: boolean;
  /** Between "full" and docked. */
  onToggleView: () => void;
  onClose: () => void;
  /** Tells the shell whether the agent is answering: an answering chat is kept mounted. */
  onRunningChange?: (running: boolean) => void;
}

export function ChatView({ agent, threadId, onThreadId, onSwitchAgent, onSettled, project, onOpenProject, view, hidden = false, onToggleView, onClose, onRunningChange }: ChatViewProps) {
  const { getApiToken } = useAuth();
  const { client } = useAgentClient();
  const chat = useAgentChat({ client, assistantId: agent.id, threadId, onThreadId });
  const root = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const pinnedToBottom = useRef(true);
  const savedTop = useRef(0);
  const docked = view !== "full";

  // An HTML document of the answer, opened from its card: beside the conversation, or over
  // it where there is no room. Shown only while the window is full.
  const [preview, setPreview] = useState<HtmlDocument | null>(null);
  const [maximised, setMaximised] = useState(false);
  const narrow = useNarrow(root, SPLIT_WIDTH, view);
  const panelShown = preview !== null && view === "full";
  const layout = !panelShown ? "none" : narrow || maximised ? "cover" : "split";
  // The conversation shares the width: its header is the docked one.
  const compact = docked || layout === "split";
  // The conversation is on screen (not a hidden chat, not the bar, not under a document).
  const shown = !hidden && view !== "bar" && layout !== "cover";

  // A document opened from the docked window expands it; closing the document docks it again.
  const dockOnClose = useRef(false);
  const latest = useRef({ view, onToggleView });
  useLayoutEffect(() => {
    latest.current = { view, onToggleView };
  });
  const openDocument = useCallback((doc: HtmlDocument) => {
    setPreview(doc);
    if (latest.current.view !== "full") {
      dockOnClose.current = true;
      latest.current.onToggleView();
    }
  }, []);
  const closeDocument = useCallback(() => {
    setPreview(null);
    setMaximised(false);
    if (dockOnClose.current && latest.current.view === "full") latest.current.onToggleView();
    dockOnClose.current = false;
  }, []);
  // The user docks or expands the window: the document stays for the next Expand, and is
  // no longer a reason to dock.
  const toggleView = () => {
    dockOnClose.current = false;
    onToggleView();
  };
  const documentPreview = useMemo(
    () => ({ open: openDocument, shown: panelShown && preview ? preview.source : null, writing: chat.running }),
    [openDocument, panelShown, preview, chat.running],
  );

  const actions = useMemo(
    () => ({ send: chat.send, running: chat.running, getApiToken }),
    [chat.send, chat.running, getApiToken],
  );

  // The "/" menu's tabs for this agent.
  const sources = useMemo(() => CONTEXT_SOURCES.filter((s) => s.availableFor(agent)), [agent]);
  const skills = useConversationSkills(agent, chat.skills);

  const { send } = chat;
  const onSend = useCallback(
    (text: string, references: MessageReference[]) => {
      pinnedToBottom.current = true;
      void send(text, { references, skillSelection: skills.takeSelection() });
    },
    [send, skills.takeSelection],
  );
  const onFollowUp = useCallback((text: string) => onSend(text, []), [onSend]);

  // Follow new content only while the user is at the bottom.
  useLayoutEffect(() => {
    const el = viewport.current;
    if (el && shown && pinnedToBottom.current) el.scrollTop = el.scrollHeight;
  }, [chat.transcript, chat.running, chat.error, chat.interrupts, shown, view, layout]);

  // A box that was not on screen has lost its scroll position: put it back.
  useLayoutEffect(() => {
    const el = viewport.current;
    if (el && shown && !pinnedToBottom.current) el.scrollTop = savedTop.current;
  }, [shown]);

  const wasRunning = useRef(false);
  useEffect(() => {
    if (wasRunning.current && !chat.running) onSettled();
    wasRunning.current = chat.running;
  }, [chat.running, onSettled]);

  // Reported only when it changes, whatever callback the shell passes on each render.
  const reportRunning = useRef(onRunningChange);
  useLayoutEffect(() => {
    reportRunning.current = onRunningChange;
  });
  useEffect(() => reportRunning.current?.(chat.running), [chat.running]);
  useEffect(() => () => reportRunning.current?.(false), []);

  const durations = useTurnDurations(chat.running, chat.transcript);
  const empty = chat.transcript.length === 0 && !chat.running;
  // Docked, the header is all a phone shows: it says what the agent is doing.
  const status = chat.blockedByInterrupt ? "Waiting for you" : chat.running ? "Answering…" : null;

  return (
    <ChatActionsContext.Provider value={actions}>
      <DocumentPreviewContext.Provider value={documentPreview}>
        <div ref={root} className={classes.root} data-preview={layout} style={{ display: hidden ? "none" : undefined }}>
          <Stack gap={0} className={classes.conversation}>
            <Group px={compact ? "sm" : { base: "sm", sm: "lg" }} py={8} gap="sm" wrap="nowrap" justify="space-between"
              style={{ borderBottom: "1px solid var(--mantine-color-default-border)" }}>
              <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }}>
                {project && !compact && (
                  <Group gap={6} wrap="nowrap" style={{ minWidth: 0, flexShrink: 1, maxWidth: "40%" }}>
                    <UnstyledButton onClick={onOpenProject} aria-label={`Open project ${project.name}`}
                      style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                      <IconFolder size={16} style={{ flexShrink: 0 }} />
                      <Text size="sm" c="dimmed" truncate>
                        {project.name}
                      </Text>
                    </UnstyledButton>
                    <Text size="sm" c="dimmed" aria-hidden>
                      /
                    </Text>
                  </Group>
                )}
                <AgentAvatar agent={agent} size={30} />
                <Box style={{ minWidth: 0 }}>
                  <Text size="sm" fw={600} truncate data-testid="chat-agent-name">
                    {agent.name}
                  </Text>
                  {compact
                    ? status && (
                        <Text size="xs" c="dimmed" truncate>
                          {status}
                        </Text>
                      )
                    : agent.description && (
                        <Text size="xs" c="dimmed" truncate visibleFrom="sm">
                          {agent.description}
                        </Text>
                      )}
                </Box>
              </Group>
              <Group gap={4} wrap="nowrap" style={{ flexShrink: 0 }}>
                <Tooltip label="Start a new chat with another agent">
                  {compact ? (
                    <ActionIcon variant="subtle" color="gray" onClick={onSwitchAgent} aria-label="Switch agent">
                      <IconArrowsExchange size={18} />
                    </ActionIcon>
                  ) : (
                    <Button size="xs" variant="default" leftSection={<IconArrowsExchange size={14} />} onClick={onSwitchAgent} mr={4}>
                      Switch agent
                    </Button>
                  )}
                </Tooltip>
                <Tooltip label={docked ? "Expand the chat" : "Minimise: keep the chat beside the other pages"}>
                  <ActionIcon variant="subtle" color="gray" onClick={toggleView} aria-label={docked ? "Expand the chat" : "Minimise the chat"}>
                    {docked ? <IconArrowsDiagonal size={18} /> : <IconArrowsDiagonalMinimize2 size={18} />}
                  </ActionIcon>
                </Tooltip>
                <Tooltip label={chat.running ? "Close the chat: the answer goes on in the background" : "Close the chat"}>
                  <ActionIcon variant="subtle" color="gray" onClick={onClose} aria-label="Close the chat">
                    <IconX size={18} />
                  </ActionIcon>
                </Tooltip>
              </Group>
            </Group>
            <ScrollArea
              viewportRef={viewport}
              style={{ flex: 1, display: view === "bar" ? "none" : undefined }}
              onScrollPositionChange={() => {
                const el = viewport.current;
                // No height: it is not on screen, and what was kept stays.
                if (!el || el.clientHeight === 0) return;
                pinnedToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
                savedTop.current = el.scrollTop;
              }}
            >
              <Box px={compact ? "sm" : { base: "sm", sm: "lg" }} py="lg">
                {chat.loadingThread ? (
                  <Center py="xl">
                    <Loader size="sm" aria-label="Loading conversation" />
                  </Center>
                ) : empty && !chat.error ? (
                  <EmptyState agent={agent} onPick={(text) => onSend(text, [])} disabled={chat.running} />
                ) : (
                  <Transcript chat={chat} durations={durations} onFollowUp={onFollowUp} />
                )}
              </Box>
            </ScrollArea>
            <Box px={compact ? "sm" : { base: "sm", sm: "lg" }} pb={compact ? "sm" : { base: "sm", sm: "lg" }} pt="xs" display={view === "bar" ? "none" : undefined}>
              <Box maw={860} mx="auto">
                <Composer
                  running={chat.running}
                  blocked={chat.blockedByInterrupt}
                  onSend={onSend}
                  onStop={chat.stop}
                  agent={agent}
                  sources={sources}
                  skills={skills.controls}
                />
              </Box>
            </Box>
          </Stack>
          {panelShown && preview && (
            <div className={classes.document}>
              <DocumentPanel key={preview.source} doc={preview} onClose={closeDocument} back={narrow} maximised={maximised}
                onToggleMaximised={narrow ? undefined : () => setMaximised((m) => !m)} />
            </div>
          )}
        </div>
      </DocumentPreviewContext.Provider>
    </ChatActionsContext.Provider>
  );
}

/**
 * Whether the element is narrower than `width`. Set only when that changes, not on every
 * pixel; measured again before paint when the window changes `view`, so a document opened
 * from the docked window does not flash over the conversation first.
 */
function useNarrow(ref: RefObject<HTMLElement | null>, width: number, view: string): boolean {
  const [narrow, setNarrow] = useState(false);
  useLayoutEffect(() => {
    const measured = ref.current?.getBoundingClientRect().width ?? 0;
    // No width: the chat is not on screen, and what was measured stays.
    if (measured > 0) setNarrow(measured < width);
  }, [ref, width, view]);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0) setNarrow(entry.contentRect.width < width);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, width]);
  return narrow;
}

/**
 * The conversation's skill chips: the user's change not sent yet, else the pins the agent
 * streamed, else its defaults. `takeSelection` gives the `skill_selection` for the message being
 * sent (or none) and marks the change sent; the agent's next streamed state replaces it.
 */
function useConversationSkills(agent: AgentInfo, streamed: AgentChat["skills"]) {
  const published = usePublishedSkills(agent.skillsAgentId);
  const [change, setChange] = useState<SkillChange | null>(null);
  const row = useMemo(() => skillRow(change, streamed, published.data), [change, streamed, published.data]);

  // The agent's answer replaces a change that went with a message.
  useEffect(() => setChange((c) => (c?.sent ? null : c)), [streamed]);

  const takeSelection = useCallback(() => {
    const selection = selectionToSend(change, streamed);
    setChange(change && selection ? { ...change, sent: true } : null);
    return selection;
  }, [change, streamed]);

  const controls = useMemo<SkillControls | null>(
    () =>
      agent.skillsAgentId
        ? {
            row,
            toggle: (name) => setChange({ selection: toggleSkill(row, name), sent: false }),
            resetToDefaults: () => setChange({ selection: { mode: "defaults" }, sent: false }),
            update: () => setChange({ selection: updateSkills(row), sent: false }),
          }
        : null,
    [agent.skillsAgentId, row],
  );

  return { controls, takeSelection };
}

/**
 * How long the agent worked on each turn, in seconds, keyed by turn id (see groupTurns).
 * Only runs watched in this view are timed; a run resumed after an approval adds to its
 * turn's total.
 */
function useTurnDurations(running: boolean, transcript: TranscriptItem[]): Record<string, number> {
  const [durations, setDurations] = useState<Record<string, number>>({});
  const startedAt = useRef<number | null>(null);
  const latestTranscript = useRef(transcript);
  useLayoutEffect(() => {
    latestTranscript.current = transcript;
  });

  useEffect(() => {
    if (running) {
      startedAt.current = Date.now();
      return;
    }
    if (startedAt.current === null) return;
    const seconds = (Date.now() - startedAt.current) / 1000;
    startedAt.current = null;
    // The turn is read when the run ends: the new user message is in the transcript by then.
    const turnId = lastTurnId(latestTranscript.current);
    if (turnId) setDurations((prev) => ({ ...prev, [turnId]: (prev[turnId] ?? 0) + seconds }));
  }, [running]);

  return durations;
}
