import type { Project } from "@/features/projects/projectSchema";
import type { ThreadSummary } from "@/features/threads/useThreads";

export interface ProjectGroup {
  project: Project;
  /** The project's chats that the Agent Server returned, newest first. */
  threads: ThreadSummary[];
}

export interface SidebarGroups {
  /** In the order given (sorted by name by useProjects). */
  projects: ProjectGroup[];
  /** Chats in no project, newest first, at most `recentLimit`. */
  recent: ThreadSummary[];
}

const newestFirst = (a: ThreadSummary, b: ThreadSummary) => b.updatedAt.localeCompare(a.updatedAt);

/**
 * Splits the chats into projects and Recent. A project link to a chat the server did not
 * return (deleted, expired, or not the user's) is skipped.
 */
export function groupSidebar(threads: readonly ThreadSummary[], projects: readonly Project[], recentLimit: number): SidebarGroups {
  const byId = new Map(threads.map((t) => [t.id, t]));
  const filed = new Set(projects.flatMap((p) => p.threadIds));
  return {
    projects: projects.map((project) => ({
      project,
      threads: project.threadIds.flatMap((id) => byId.get(id) ?? []).sort(newestFirst),
    })),
    recent: threads.filter((t) => !filed.has(t.id)).sort(newestFirst).slice(0, recentLimit),
  };
}
