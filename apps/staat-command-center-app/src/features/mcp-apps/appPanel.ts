import { createContext, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ToolCallView } from "@/lib/agent-server/agentTypes";

/** An app opened in the chat's side panel: the call it shows. */
export interface OpenedApp {
  call: ToolCallView;
  uri: string;
  title: string;
}

/** The chat's side panel, as a tool call's app sees it. */
export interface AppPanel {
  /** Shows the call's app in the panel (in place of an HTML preview, or another app). */
  open: (app: OpenedApp) => void;
  /** Takes the call's app out of the panel, into the conversation. */
  showInline: (callId: string) => void;
  /** The call whose app is in the panel, while the panel is on screen; else null. */
  shown: string | null;
  /** The calls whose app the user moved into the conversation. */
  inline: ReadonlySet<string>;
  /**
   * An app may open in the panel by itself: the chat is in front and full screen. Otherwise it
   * waits for a click, so a tool result never resizes the window or covers another chat.
   */
  opensItself: boolean;
}

/** Given by the chat. Without it (no chat around) an app shows in the conversation only. */
export const AppPanelContext = createContext<AppPanel | null>(null);

/**
 * The panel's state, for the chat that shows it. `visible`: the chat is full screen, so its panel
 * shows; `inFront`: the chat is the one on screen. `onOpen` runs when an app opens, so the chat can
 * close an HTML preview and make room.
 */
export function useAppPanelState({ visible, inFront, onOpen }: { visible: boolean; inFront: boolean; onOpen: () => void }) {
  const [opened, setOpened] = useState<OpenedApp | null>(null);
  const [inline, setInline] = useState<ReadonlySet<string>>(new Set());
  const onOpenRef = useRef(onOpen);
  useLayoutEffect(() => {
    onOpenRef.current = onOpen;
  });

  const open = useCallback((app: OpenedApp) => {
    setOpened(app);
    setInline((calls) => (calls.has(app.call.id) ? new Set([...calls].filter((id) => id !== app.call.id)) : calls));
    onOpenRef.current();
  }, []);
  const showInline = useCallback((callId: string) => {
    setOpened((app) => (app?.call.id === callId ? null : app));
    setInline((calls) => new Set(calls).add(callId));
  }, []);
  const close = useCallback(() => setOpened(null), []);

  // A docked chat hides its panel but keeps the app for the next Expand: meanwhile the call
  // shows its app where it is, as an HTML preview's card does.
  const shown = visible ? (opened?.call.id ?? null) : null;
  const opensItself = visible && inFront;
  const value = useMemo<AppPanel>(() => ({ open, showInline, shown, inline, opensItself }), [open, showInline, shown, inline, opensItself]);
  return { value, opened, close };
}
