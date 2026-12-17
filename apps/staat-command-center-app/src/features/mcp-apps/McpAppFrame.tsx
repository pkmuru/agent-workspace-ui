import { useComputedColorScheme } from "@mantine/core";
import { AppBridge, type McpUiDisplayMode, type McpUiHostContext, PostMessageTransport } from "@modelcontextprotocol/ext-apps/app-bridge";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ToolCallView } from "@/lib/agent-server/agentTypes";
import { log } from "@/lib/log";
import { type AppPage, errorMessage, mayCall, type PageToolCall, toolResultOf, withCsp } from "./appHosting";
import { callTool } from "./mcpAppsClient";
import { useAppTools } from "./useMcpApps";

const HOST = { name: "agent-workspace-chat", version: "1.0.0" };
/** In the conversation: the page's own height, between these. In the panel it fills the panel. */
const INLINE_MIN_HEIGHT = 80;
const INLINE_MAX_HEIGHT = 720;

export interface McpAppFrameProps {
  call: ToolCallView;
  page: AppPage;
  title: string;
  /** inline: in the conversation; fullscreen: the chat's side panel, which it fills. */
  mode: Extract<McpUiDisplayMode, "inline" | "fullscreen">;
  /** The page asks for another place; the answer is where it is now. Absent: inline only. */
  onDisplayMode?: (mode: McpUiDisplayMode) => McpUiDisplayMode;
  getToken: () => Promise<string | undefined>;
  /** Told of each tool call the page makes (a test of the app lists them). */
  onToolCall?: (call: PageToolCall) => void;
}

/**
 * One MCP app: its page in a sandboxed iframe, and the bridge that talks to it (MCP Apps).
 *
 * The page runs with an origin of its own (`allow-scripts` without `allow-same-origin`), so it
 * cannot reach the chat, its storage or the sign-in, and under the CSP its resource asks for. It
 * gets the call's arguments and result when it is ready; it may call the tools its app lists and
 * the tools that open it (`mayCall`), which go to the MCP server as the user. Loaded on first use (see ToolApp,
 * AppPanelView).
 */
export default function McpAppFrame({ call, page, title, mode, onDisplayMode, getToken, onToolCall }: McpAppFrameProps) {
  const iframe = useRef<HTMLIFrameElement>(null);
  const bridgeRef = useRef<AppBridge | null>(null);
  const [height, setHeight] = useState(INLINE_MIN_HEIGHT);
  const theme = useComputedColorScheme("light");
  const srcDoc = useMemo(() => withCsp(page.html, page.csp), [page.html, page.csp]);
  const appTools = useAppTools().data;

  // The bridge is made once per page; what it reads later comes from here.
  const latest = useRef({ call, page, mode, onDisplayMode, onToolCall, theme, appTools });
  useLayoutEffect(() => {
    latest.current = { call, page, mode, onDisplayMode, onToolCall, theme, appTools };
  });
  const hostContext = (): McpUiHostContext => ({
    theme: latest.current.theme,
    displayMode: latest.current.mode,
    availableDisplayModes: latest.current.onDisplayMode ? ["inline", "fullscreen"] : ["inline"],
    platform: "web",
    locale: navigator.language,
  });

  // A layout effect: the bridge listens before the page can load and say hello.
  useLayoutEffect(() => {
    const frame = iframe.current?.contentWindow;
    if (!frame) return;
    const bridge = new AppBridge(null, HOST, { serverTools: {}, openLinks: {} }, { hostContext: hostContext() });
    bridge.oninitialized = () => {
      const { call: shown } = latest.current;
      void bridge.sendToolInput({ arguments: shown.args ?? {} });
      void bridge.sendToolResult(toolResultOf(shown));
    };
    bridge.oncalltool = async (params) => {
      const { page: shown, appTools: tools, onToolCall: report } = latest.current;
      if (!mayCall(params.name, shown, tools)) {
        const message = `${params.name} is not a tool this app may call.`;
        report?.({ tool: params.name, outcome: "refused", ms: 0, message });
        throw new Error(message);
      }
      const started = performance.now();
      const ms = () => Math.round(performance.now() - started);
      try {
        const result = await callTool(getToken, params);
        report?.({ tool: params.name, outcome: result.isError ? "error" : "ok", ms: ms(), ...(result.isError ? { message: errorMessage(result) } : {}) });
        return result;
      } catch (error) {
        report?.({ tool: params.name, outcome: "error", ms: ms(), message: error instanceof Error ? error.message : String(error) });
        throw error;
      }
    };
    bridge.onopenlink = async ({ url }) => {
      if (/^https?:\/\//i.test(url)) window.open(url, "_blank", "noopener,noreferrer");
      return {};
    };
    bridge.onsizechange = ({ height: wanted }) => {
      if (typeof wanted === "number" && wanted > 0) setHeight(Math.min(Math.max(Math.ceil(wanted), INLINE_MIN_HEIGHT), INLINE_MAX_HEIGHT));
    };
    bridge.onrequestdisplaymode = async ({ mode: wanted }) => ({
      mode: latest.current.onDisplayMode?.(wanted) ?? latest.current.mode,
    });
    bridge.onerror = (error) => log.warn("MCP app bridge", { uri: page.uri, error: String(error) });
    bridgeRef.current = bridge;
    void bridge.connect(new PostMessageTransport(frame, frame)).catch((error: unknown) =>
      log.warn("MCP app could not connect", { uri: page.uri, error: String(error) }));
    return () => {
      bridgeRef.current = null;
      // No ui/resource-teardown: React has removed the frame by now, so the page could not answer.
      void bridge.close();
    };
    // A new page is a new frame: the bridge follows it. getToken is stable for the session.
  }, [srcDoc, getToken]);

  // The chat's theme or the app's place changed: tell the page (only what changed is sent; a page
  // not ready yet gets the context when it initializes).
  useEffect(() => {
    bridgeRef.current?.setHostContext(hostContext());
  }, [theme, mode]);

  return (
    <iframe ref={iframe} title={title} srcDoc={srcDoc} sandbox="allow-scripts" referrerPolicy="no-referrer"
      style={{ display: "block", width: "100%", border: 0, height: mode === "fullscreen" ? "100%" : height }} />
  );
}
