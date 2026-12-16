import { ActionIcon, Box, Button, Center, Group, Loader, ScrollArea, Stack, Text, Tooltip, UnstyledButton } from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import { IconArrowsDiagonal, IconArrowsDiagonalMinimize2, IconArrowsExchange, IconFolder, IconX } from "@tabler/icons-react";
import { type CSSProperties, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/auth/AuthContext";
import { AgentAvatar, M365AgentAvatar } from "@/features/agents/AgentAvatar";
import type { M365Agent } from "@/features/agents/m365AgentsApi";
import type { AgentInfo } from "@/features/agents/useAssistants";
import { useM365Agents } from "@/features/agents/useM365Agents";
import { AppPanelContext, useAppPanelState } from "@/features/mcp-apps/appPanel";
import { AppPanelView } from "@/features/mcp-apps/AppPanelView";
import { DocumentPanel } from "@/features/rich-content/document/DocumentPanel";
import { DocumentPreviewContext, type HtmlDocument } from "@/features/rich-content/document/documentPreview";
import { usePublishedSkills } from "@/features/skills/useSkills";
import { ChatActionsContext } from "@/features/tool-ui/ChatActions";
import { useAgentClient } from "@/lib/agent-server/AgentClientContext";
import type { MessageReference, TranscriptItem } from "@/lib/agent-server/agentTypes";
import type { M365Mentions } from "./AgentChooser";
import { Composer } from "./Composer";
import { DocumentDivider, storedDocumentWidth } from "./DocumentDivider";
import type { SkillControls } from "./ContextChips";
import { CONTEXT_SOURCES } from "./contextSources";
import { EmptyState } from "./EmptyState";
import { M365_AGENT_SKILL, m365SkillSelection } from "./m365Message";
import { type SkillChange, selectionToSend, selectionWith, skillRow, toggleSkill, updateSkills } from "./skillSelection";
import { lastTurnId } from "./transcript";
import { Transcript } from "./Transcript";
import { type AgentChat, type SendOptions, useAgentChat } from "./useAgentChat";
import classes from "./ChatView.module.css";

/** A window this wide leaves room for a document beside the conversation (and the sidebar); narrower, it covers it. */
const ROOM_FOR_SPLIT = "(min-width: 75em)";
const NO_SUGGESTIONS: AgentInfo["suggestions"] = [];

/** The Microsoft 365 agent of a chat: its id, and what is known of it (the list may not have it yet). */
export type ChatM365Agent = Pick<M365Agent, "id"> & Partial<M365Agent>;

interface ChatViewProps {
  agent: AgentInfo;
  /**
   * A chat with a Microsoft 365 agent: `agent` is the assistant that relays every message to it,
   * word for word, following the `m365-agent` skill (so no "/" menu and no skill chips).
   */
  m365Agent?: ChatM365Agent;
  /**
   * "@" in the message box: starts a new chat with a Microsoft 365 agent, its box holding `draft`.
   * Without it there is no "@" (no relay assistant, or Microsoft 365 is off).
   */
  onNewM365Chat?: (agent: M365Agent, draft: string) => void;
  /** A message here can go to a Microsoft 365 agent ("@", ask here): `agent` is the relay assistant. */
  askM365Here?: boolean;
  /** What the message box starts with (see onNewM365Chat). */
  draft?: string;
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

export function ChatView({ agent, m365Agent, onNewM365Chat, askM365Here = false, draft, threadId, onThreadId, onSwitchAgent, onSettled, project, onOpenProject, view, hidden = false, onToggleView, onClose, onRunningChange }: ChatViewProps) {
  const { getApiToken } = useAuth();
  const { client } = useAgentClient();
  const chat = useAgentChat({ client, assistantId: agent.id, threadId, onThreadId });
  const viewport = useRef<HTMLDivElement>(null);
  const pinnedToBottom = useRef(true);
  const savedTop = useRef(0);
  const docked = view !== "full";

  // Who the user talks to: the agent, or the Microsoft 365 agent it relays to. The relay needs the
  // id only; a name is sent once known, never the placeholder shown meanwhile (it would be kept).
  const m365Id = m365Agent?.id;
  const m365Name = m365Agent?.name || undefined;
  const relayTo = useMemo(() => (m365Id ? { id: m365Id, name: m365Name } : undefined), [m365Id, m365Name]);
  const who: Pick<AgentInfo, "name" | "description" | "color" | "suggestions"> = m365Agent
    ? {
        name: m365Name ?? "Microsoft 365 agent",
        description: m365Agent.description ?? (m365Agent.provider ? `Microsoft 365 agent by ${m365Agent.provider}` : "Microsoft 365 agent"),
        color: "blue",
        suggestions: NO_SUGGESTIONS,
      }
    : agent;
  const avatar = (size: number) =>
    m365Agent ? <M365AgentAvatar agent={m365Agent} size={size} /> : <AgentAvatar agent={agent} size={size} />;

  // An HTML document of the answer, opened from its card: beside the conversation, or over
  // it where there is no room. Shown only while the window is full.
  const [preview, setPreview] = useState<HtmlDocument | null>(null);
  // An MCP app opened from its tool call shows in the same panel, in place of a document.
  const appPanel = useAppPanelState({
    visible: view === "full",
    inFront: !hidden,
    onOpen: () => {
      setPreview(null);
      makeRoom();
    },
  });
  const { close: closeApp } = appPanel;
  const [maximised, setMaximised] = useState(false);
  const [documentWidth, setDocumentWidth] = useState(storedDocumentWidth);
  const [resizing, setResizing] = useState(false);
  const narrow = !useMediaQuery(ROOM_FOR_SPLIT, true, { getInitialValueInEffect: false });
  const panelShown = (preview !== null || appPanel.opened !== null) && view === "full";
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
  const makeRoom = useCallback(() => {
    if (latest.current.view !== "full") {
      dockOnClose.current = true;
      latest.current.onToggleView();
    }
  }, []);
  const openDocument = useCallback((doc: HtmlDocument) => {
    setPreview(doc);
    closeApp();
    makeRoom();
  }, [closeApp, makeRoom]);
  const closeDocument = useCallback(() => {
    setPreview(null);
    closeApp();
    setMaximised(false);
    if (dockOnClose.current && latest.current.view === "full") latest.current.onToggleView();
    dockOnClose.current = false;
  }, [closeApp]);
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
  const sources = useMemo(() => (relayTo ? [] : CONTEXT_SOURCES.filter((s) => s.availableFor(agent))), [agent, relayTo]);
  const skills = useConversationSkills(agent, chat.skills);

  // The "@" chooser: the list App asked for at start (the query is shared, so this asks nothing new).
  const m365List = useM365Agents();
  const m365Error = m365List.error ? `Couldn't get your Microsoft 365 agents: ${m365List.error.message}` : undefined;
  // One Microsoft 365 agent per chat: the one it was opened with, else the first one asked here.
  // In a chat opened with one, every message goes to it already: "@" only opens new chats.
  const chatM365Id = relayTo?.id ?? chat.turns.find((t) => t.user?.m365Agent)?.user?.m365Agent?.id;
  const askHere = askM365Here && !relayTo;
  const mentions = useMemo<M365Mentions | undefined>(
    () => (onNewM365Chat
      ? { agents: m365List.data, loading: m365List.isLoading, error: m365Error, askHere, chatAgentId: chatM365Id, onNewChat: onNewM365Chat }
      : undefined),
    [onNewM365Chat, askHere, chatM365Id, m365List.data, m365List.isLoading, m365Error],
  );

  // The message goes to the agent chosen with "@", else (a chat with a Microsoft 365 agent) to the
  // chat's agent, else to `agent` itself. A chat with one keeps that agent in its metadata.
  const { send, skills: streamedSkills } = chat;
  const { takeSelection, takeSelectionWith } = skills;
  const onSend = useCallback(
    (text: string, references: MessageReference[], to?: M365Agent) => {
      pinnedToBottom.current = true;
      let options: SendOptions;
      if (relayTo) options = { m365Agent: to ?? relayTo, m365Chat: relayTo, skillSelection: m365SkillSelection(streamedSkills) };
      else if (to) options = { references, m365Agent: to, skillSelection: takeSelectionWith(M365_AGENT_SKILL) };
      else options = { references, skillSelection: takeSelection() };
      void send(text, options);
    },
    [send, takeSelection, takeSelectionWith, relayTo, streamedSkills],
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
  // Docked, the header is all a phone shows: it says what the agent is doing, and whom it asks.
  const asking = chat.turns.at(-1)?.user?.m365Agent?.name ?? (relayTo && who.name);
  const status = chat.blockedByInterrupt ? "Waiting for you" : chat.running ? (asking ? `Asking ${asking}…` : "Answering…") : null;

  return (
    <ChatActionsContext.Provider value={actions}>
      <DocumentPreviewContext.Provider value={documentPreview}>
      <AppPanelContext.Provider value={appPanel.value}>
        <div className={classes.root} data-preview={layout} data-resizing={resizing || undefined} style={{ display: hidden ? "none" : undefined }}>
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
                {avatar(30)}
                <Box style={{ minWidth: 0 }}>
                  <Text size="sm" fw={600} truncate data-testid="chat-agent-name">
                    {who.name}
                  </Text>
                  {compact
                    ? status && (
                        <Text size="xs" c="dimmed" truncate>
                          {status}
                        </Text>
                      )
                    : who.description && (
                        <Text size="xs" c="dimmed" truncate visibleFrom="sm">
                          {who.description}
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
                  <EmptyState agent={who} avatar={avatar(56)} onPick={(text) => onSend(text, [])} disabled={chat.running} />
                ) : (
                  <Transcript chat={chat} durations={durations} onFollowUp={onFollowUp} askingAgent={relayTo && who.name} chatAgentId={relayTo?.id} />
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
                  placeholder={relayTo ? `Message ${who.name}` : undefined}
                  agent={agent}
                  sources={sources}
                  skills={relayTo ? null : skills.controls}
                  mentions={mentions}
                  initialText={draft}
                />
              </Box>
            </Box>
          </Stack>
          {panelShown && (
            <div className={classes.document} style={documentWidth ? ({ "--document-width": `${documentWidth}px` } as CSSProperties) : undefined}>
              {layout === "split" && <DocumentDivider className={classes.divider} onResize={setDocumentWidth} onDragging={setResizing} />}
              {preview ? (
                <DocumentPanel key={preview.source} doc={preview} onClose={closeDocument} back={narrow} maximised={maximised}
                  onToggleMaximised={narrow ? undefined : () => setMaximised((m) => !m)} />
              ) : appPanel.opened && (
                <AppPanelView key={appPanel.opened.call.id} app={appPanel.opened} onClose={closeDocument} back={narrow} maximised={maximised}
                  onShowInline={() => {
                    if (appPanel.opened) appPanel.value.showInline(appPanel.opened.call.id);
                    closeDocument();
                  }}
                  onToggleMaximised={narrow ? undefined : () => setMaximised((m) => !m)} />
              )}
            </div>
          )}
        </div>
      </AppPanelContext.Provider>
      </DocumentPreviewContext.Provider>
    </ChatActionsContext.Provider>
  );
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

  /** As takeSelection, with the skill `name` added (a message to a Microsoft 365 agent needs its skill). */
  const takeSelectionWith = useCallback((name: string) => {
    const selection = selectionWith(name, row, selectionToSend(change, streamed), streamed);
    setChange(selection ? { selection, sent: true } : null);
    return selection;
  }, [row, change, streamed]);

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

  return { controls, takeSelection, takeSelectionWith };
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
