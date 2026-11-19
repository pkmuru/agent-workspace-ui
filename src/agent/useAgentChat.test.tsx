import { act, renderHook, waitFor } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { fakeAgentServer, flows } from "@/test/fakeAgentServer";
import { createAgentClient } from "./client";
import { EventLog } from "./eventLog";
import { useAgentChat } from "./useAgentChat";

/** Mounts the hook the way ChatView does: the thread id comes back through onThreadId. */
function setup() {
  const server = fakeAgentServer(flows.sendEmail);
  const log = new EventLog();
  const getAccessToken = vi.fn(async () => "token-abc");
  const client = createAgentClient({ getAccessToken, log, apiUrl: "http://agent.test", fetch: server.fetch });
  const onThreadId = vi.fn();
  const hook = renderHook(() => {
    const [threadId, setThreadId] = useState<string | null>(null);
    return useAgentChat({
      client,
      assistantId: flows.sendEmail.assistant.assistant_id,
      threadId,
      onThreadId: (id) => {
        onThreadId(id);
        setThreadId(id);
      },
    });
  });
  return { ...hook, server, log, getAccessToken, onThreadId };
}

describe("useAgentChat against recorded Agent Server responses", () => {
  it("runs the people picker and approval flow end to end", async () => {
    const { result, server, log, getAccessToken, onThreadId } = setup();

    // 1. First message creates the thread (with a title) and pauses on the people picker.
    await act(() => result.current.send("Email the Q3 summary to Anna"));
    await waitFor(() => expect(result.current.interrupts).toHaveLength(1));
    expect(onThreadId).toHaveBeenCalledWith(flows.sendEmail.thread.thread_id);

    const [first] = server.runRequests();
    expect(first.body).toMatchObject({
      assistant_id: flows.sendEmail.assistant.assistant_id,
      input: { messages: [{ type: "human", content: "Email the Q3 summary to Anna" }] },
      metadata: { title: "Email the Q3 summary to Anna" },
    });
    expect(first.headers.get("Authorization")).toBe("Bearer token-abc");
    expect(getAccessToken).toHaveBeenCalled();

    const picker = result.current.interrupts[0];
    expect(picker).toMatchObject({ kind: "input", toolName: "select_person" });
    const pickerCall = result.current.transcript.flatMap((i) => (i.kind === "assistant" ? i.toolCalls : [])).find((c) => c.name === "select_person");
    expect(pickerCall).toMatchObject({ id: picker.toolCallId, status: "awaiting_input", args: { query: "Anna" } });
    expect(result.current.blockedByInterrupt).toBe(true);

    // Sending while paused is ignored (the interrupt must be answered first).
    await act(() => result.current.send("something else"));
    expect(server.runRequests()).toHaveLength(1);

    // 2. Answering the picker resumes the run, which pauses again for approval.
    const anna = { id: "p-001", displayName: "Anna Keller", email: "anna.keller@example.com", jobTitle: "Finance Business Partner", department: "Group Finance" };
    await act(() => result.current.respondToTool(picker.toolCallId!, { selected: [anna] }));
    await waitFor(() => expect(result.current.interrupts[0]?.kind).toBe("approval"));
    expect(server.runRequests()[1].body).toMatchObject({ command: { resume: { selected: [anna] } } });

    const approval = result.current.interrupts[0];
    const sendCall = result.current.transcript.flatMap((i) => (i.kind === "assistant" ? i.toolCalls : [])).find((c) => c.name === "send_email");
    expect(sendCall).toMatchObject({ id: approval.toolCallId, status: "awaiting_approval", args: { to: ["anna.keller@example.com"] } });

    // 3. Approving resumes again; the email is sent and the agent confirms.
    await act(() => result.current.answerInterrupt(approval.id, { status: "resolved", payload: { type: "approve" } }));
    await waitFor(() => expect(result.current.running).toBe(false));
    await waitFor(() => expect(result.current.interrupts).toHaveLength(0));
    expect(server.runRequests()[2].body).toMatchObject({ command: { resume: { type: "approve" } } });

    const sent = result.current.transcript.flatMap((i) => (i.kind === "assistant" ? i.toolCalls : [])).find((c) => c.name === "send_email");
    expect(sent).toMatchObject({ status: "complete", result: { status: "sent", to: ["anna.keller@example.com"] } });
    const last = result.current.transcript.at(-1);
    expect(last?.kind === "assistant" && last.text).toMatch(/^Done\./);
    expect(result.current.error).toBeUndefined();

    // The inspector saw the raw stream.
    const kinds = new Set(log.getSnapshot().map((e) => e.event.event));
    expect(kinds).toContain("metadata");
    expect(kinds).toContain("values");
    expect(kinds).toContain("request");
  });

  it("reports HTTP errors in plain language", async () => {
    const failing = (async () => new Response("nope", { status: 403 })) as typeof fetch;
    const client = createAgentClient({ getAccessToken: async () => undefined, apiUrl: "http://agent.test", fetch: failing });
    const { result } = renderHook(() =>
      useAgentChat({ client, assistantId: "a-1", threadId: null, onThreadId: () => {} }),
    );
    await act(() => result.current.send("hello"));
    await waitFor(() => expect(result.current.error?.status).toBe(403));
    expect(result.current.error?.message).toMatch(/don't have access/);
  });
});
