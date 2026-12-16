import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ToolCallView } from "@/lib/agent-server/agentTypes";
import { useAppPanelState } from "./appPanel";

const call = (id: string): ToolCallView => ({ id, name: "contacts_search", argsText: "{}", args: {}, status: "complete", declined: false });
const app = (id: string) => ({ call: call(id), uri: "ui://staat/contacts", title: "Contacts" });

function panel(props: { visible?: boolean; inFront?: boolean } = {}) {
  const onOpen = vi.fn();
  const hook = renderHook((p: { visible: boolean; inFront: boolean }) => useAppPanelState({ ...p, onOpen }), {
    initialProps: { visible: true, inFront: true, ...props },
  });
  return { hook, onOpen };
}

describe("useAppPanelState", () => {
  it("opens an app, and lets the chat make room", () => {
    const { hook, onOpen } = panel();
    act(() => hook.result.current.value.open(app("c1")));
    expect(hook.result.current.opened?.call.id).toBe("c1");
    expect(hook.result.current.value.shown).toBe("c1");
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("moves the app into the conversation, and back to the panel", () => {
    const { hook } = panel();
    act(() => hook.result.current.value.open(app("c1")));
    act(() => hook.result.current.value.showInline("c1"));
    expect(hook.result.current.opened).toBeNull();
    expect(hook.result.current.value.inline.has("c1")).toBe(true);

    act(() => hook.result.current.value.open(app("c1")));
    expect(hook.result.current.value.shown).toBe("c1");
    expect(hook.result.current.value.inline.has("c1")).toBe(false);
  });

  it("keeps another call's app in the panel when one is moved into the conversation", () => {
    const { hook } = panel();
    act(() => hook.result.current.value.open(app("c1")));
    act(() => hook.result.current.value.showInline("c2"));
    expect(hook.result.current.value.shown).toBe("c1");
  });

  it("shows no app in the panel while the chat is docked, and keeps it for the next Expand", () => {
    const { hook } = panel();
    act(() => hook.result.current.value.open(app("c1")));
    hook.rerender({ visible: false, inFront: true });
    expect(hook.result.current.value.shown).toBeNull();
    expect(hook.result.current.opened?.call.id).toBe("c1");
    hook.rerender({ visible: true, inFront: true });
    expect(hook.result.current.value.shown).toBe("c1");
  });

  it("lets an app open by itself only in a chat that is on screen and full", () => {
    expect(panel().hook.result.current.value.opensItself).toBe(true);
    expect(panel({ visible: false }).hook.result.current.value.opensItself).toBe(false);
    expect(panel({ inFront: false }).hook.result.current.value.opensItself).toBe(false);
  });
});
