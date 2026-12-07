import type { AgentInfo } from "@/features/agents/useAssistants";
import { type ProjectRef, ThreadLink } from "./ThreadLink";
import type { ThreadSummary } from "./useThreads";

/** What a chat's row can do; shared by the sidebar and the project page. */
export interface ThreadActions {
  open: (thread: ThreadSummary) => void;
  remove: (thread: ThreadSummary) => void;
  move: (thread: ThreadSummary, projectId: string | null) => void;
  /** Create a project and move the chat into it. */
  newProjectFor: (thread: ThreadSummary) => void;
}

export interface ThreadRowContext {
  projects: readonly ProjectRef[];
  projectOf: (threadId: string) => ProjectRef | undefined;
  agentForThread: (thread: ThreadSummary) => AgentInfo | undefined;
  activeThreadId: string | null;
  /** The chats whose agent is answering right now, open or in the background. */
  busyThreadIds: ReadonlySet<string>;
  actions: ThreadActions;
}

/** A chat row wired to its actions (sidebar and project page). */
export function threadRow(thread: ThreadSummary, ctx: ThreadRowContext) {
  return (
    <ThreadLink
      key={thread.id}
      thread={thread}
      agent={ctx.agentForThread(thread)}
      active={thread.id === ctx.activeThreadId}
      busy={ctx.busyThreadIds.has(thread.id)}
      project={ctx.projectOf(thread.id)}
      projects={ctx.projects}
      onOpen={() => ctx.actions.open(thread)}
      onDelete={() => ctx.actions.remove(thread)}
      onMove={(projectId) => ctx.actions.move(thread, projectId)}
      onNewProject={() => ctx.actions.newProjectFor(thread)}
    />
  );
}
