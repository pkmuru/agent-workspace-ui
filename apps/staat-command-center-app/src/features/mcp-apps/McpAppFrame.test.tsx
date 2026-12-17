import { MantineProvider } from "@mantine/core";
import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ToolCallView } from "@/lib/agent-server/agentTypes";
import McpAppFrame from "./McpAppFrame";

// The bridge's wiring only: a stand-in for the library's AppBridge records what the frame sets up.
const fake = vi.hoisted(() => ({
  bridges: [] as Array<Record<string, any>>,
  callTool: vi.fn(async () => ({ content: [] })),
}));
vi.mock("@modelcontextprotocol/ext-apps/app-bridge", () => ({
  AppBridge: class {
    sendToolInput = vi.fn(async () => {});
    sendToolResult = vi.fn(async () => {});
    setHostContext = vi.fn();
    connect = vi.fn(async () => {});
    close = vi.fn(async () => {});
    constructor() {
      fake.bridges.push(this);
    }
  },
  PostMessageTransport: class {},
}));
vi.mock("./mcpAppsClient", () => ({ callTool: fake.callTool }));
vi.mock("./useMcpApps", () => ({
  useAppTools: () => ({ data: new Map([["show_contacts", "ui://staat/contacts"], ["hello_greet", "ui://staat/hello"]]) }),
}));

const clients = { clients: [], total: 0 };
const call: ToolCallView = {
  id: "c1", name: "contacts_search", argsText: '{"text":"gavinski"}', args: { text: "gavinski" }, status: "complete", declined: false,
  resultText: JSON.stringify(clients), artifact: { structured_content: clients },
};
const page = { uri: "ui://staat/contacts", html: "<html><head></head><body></body></html>", csp: undefined, display: "drawer" as const, tools: ["contacts_search"] };

function frame(onDisplayMode?: (mode: string) => string, onToolCall?: (call: unknown) => void) {
  fake.bridges.length = 0;
  fake.callTool.mockClear();
  const view = render(
    <MantineProvider>
      <McpAppFrame call={call} page={page} title="Contacts" mode="inline" getToken={async () => undefined}
        onDisplayMode={onDisplayMode as never} onToolCall={onToolCall} />
    </MantineProvider>,
  );
  expect(fake.bridges).toHaveLength(1);
  return { bridge: fake.bridges[0]!, view };
}

describe("McpAppFrame", () => {
  it("hands the page the call's arguments and result once it is ready", () => {
    const { bridge } = frame();
    expect(bridge.connect).toHaveBeenCalledTimes(1);
    bridge.oninitialized();
    expect(bridge.sendToolInput).toHaveBeenCalledWith({ arguments: { text: "gavinski" } });
    expect(bridge.sendToolResult).toHaveBeenCalledWith({ content: [{ type: "text", text: JSON.stringify(clients) }], structuredContent: clients });
  });

  it("lets the page call the tools its app lists and the tools that open it, and no other", async () => {
    const { bridge } = frame();
    await bridge.oncalltool({ name: "contacts_search", arguments: { text: "muster" } });
    expect(fake.callTool).toHaveBeenCalledWith(expect.any(Function), { name: "contacts_search", arguments: { text: "muster" } });
    await bridge.oncalltool({ name: "show_contacts", arguments: {} });
    await expect(bridge.oncalltool({ name: "hello_greet", arguments: {} })).rejects.toThrow("hello_greet is not a tool this app may call.");
    expect(fake.callTool).toHaveBeenCalledTimes(2);
  });

  it("reports each call the page makes: allowed, refused or failed", async () => {
    const onToolCall = vi.fn();
    const { bridge } = frame(undefined, onToolCall);
    await bridge.oncalltool({ name: "contacts_search", arguments: { text: "muster" } });
    fake.callTool.mockResolvedValueOnce({ content: [{ type: "text", text: "The service is down." }], isError: true } as never);
    await bridge.oncalltool({ name: "contacts_search", arguments: {} });
    await expect(bridge.oncalltool({ name: "hello_greet", arguments: {} })).rejects.toThrow();
    expect(onToolCall.mock.calls.map(([reported]) => reported)).toEqual([
      { tool: "contacts_search", outcome: "ok", ms: expect.any(Number) },
      { tool: "contacts_search", outcome: "error", ms: expect.any(Number), message: "The service is down." },
      { tool: "hello_greet", outcome: "refused", ms: 0, message: "hello_greet is not a tool this app may call." },
    ]);
  });

  it("answers the page's request for another place with where it is", async () => {
    const onDisplayMode = vi.fn(() => "fullscreen");
    const { bridge } = frame(onDisplayMode);
    expect(await bridge.onrequestdisplaymode({ mode: "fullscreen" })).toEqual({ mode: "fullscreen" });
    expect(onDisplayMode).toHaveBeenCalledWith("fullscreen");
  });

  it("closes the bridge when the frame goes", () => {
    const { bridge, view } = frame();
    view.unmount();
    expect(bridge.close).toHaveBeenCalledTimes(1);
  });
});
