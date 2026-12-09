import { describe, expect, it } from "vitest";
import { type LiveChat, nextLiveChats } from "./liveChats";

const none: ReadonlySet<number> = new Set();
const noChat = { agentId: null, threadId: null, m365AgentId: null, projectId: null, session: 9 };
const t1: LiveChat = { session: 1, agentId: "a1", threadId: "t1", m365AgentId: null, projectId: null };

describe("the chats kept mounted", () => {
  it("mounts the chat the route opens", () => {
    const { chats, active } = nextLiveChats([], { agentId: "a1", threadId: "t1", m365AgentId: null, projectId: null, session: 1 }, none);
    expect(active).toEqual(t1);
    expect(chats).toEqual([t1]);
  });

  it("returns the same list when nothing changed", () => {
    const prev = [t1];
    const next = nextLiveChats(prev, { agentId: "a1", threadId: "t1", m365AgentId: null, projectId: null, session: 1 }, none);
    expect(next.chats).toBe(prev);
    expect(next.active).toBe(t1);
  });

  it("keeps an answering chat when another is opened, and lets it go once it settles", () => {
    const route = { agentId: "a2", threadId: "t2", m365AgentId: null, projectId: null, session: 2 };
    const answering = nextLiveChats([t1], route, new Set([1]));
    expect(answering.chats.map((c) => c.session)).toEqual([1, 2]);
    expect(answering.active?.threadId).toBe("t2");
    const settled = nextLiveChats(answering.chats, route, none);
    expect(settled.chats.map((c) => c.session)).toEqual([2]);
  });

  it("keeps an answering chat when the window is closed", () => {
    expect(nextLiveChats([t1], noChat, new Set([1]))).toEqual({ chats: [t1], active: null });
    expect(nextLiveChats([t1], noChat, none)).toEqual({ chats: [], active: null });
  });

  it("opens the chat that answers in the background again, not a second copy", () => {
    const t2: LiveChat = { session: 2, agentId: "a2", threadId: "t2", m365AgentId: null, projectId: null };
    const { chats, active } = nextLiveChats([t1, t2], { agentId: "a1", threadId: "t1", m365AgentId: null, projectId: null, session: 3 }, new Set([1]));
    expect(active).toBe(t1);
    expect(chats).toEqual([t1]);
  });

  it("keeps a new chat's entry when the server creates its thread", () => {
    const fresh = nextLiveChats([], { agentId: "a1", threadId: null, m365AgentId: null, projectId: "p1", session: 4 }, none);
    expect(fresh.active).toEqual({ session: 4, agentId: "a1", threadId: null, m365AgentId: null, projectId: "p1" });
    // The route has the thread a moment before the entry: still the chat of this session.
    const created = nextLiveChats(fresh.chats, { agentId: "a1", threadId: "t4", m365AgentId: null, projectId: "p1", session: 4 }, new Set([4]));
    expect(created.chats).toBe(fresh.chats);
    expect(created.active).toBe(fresh.active);
  });

  it("keeps the Microsoft 365 agent a chat relays to", () => {
    const { active } = nextLiveChats([], { agentId: "relay", threadId: null, m365AgentId: "T_1", projectId: null, session: 5 }, none);
    expect(active?.m365AgentId).toBe("T_1");
  });

  it("files only a new chat in the page's project", () => {
    const { active } = nextLiveChats([], { agentId: "a1", threadId: "t1", m365AgentId: null, projectId: "p1", session: 1 }, none);
    expect(active?.projectId).toBeNull();
  });
});
