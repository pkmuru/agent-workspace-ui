import { describe, expect, it } from "vitest";
import type { Project } from "@/features/projects/projectSchema";
import type { ThreadSummary } from "@/features/threads/useThreads";
import { groupSidebar } from "./sidebarGroups";

const thread = (id: string, updatedAt: string): ThreadSummary => ({ id, title: id, status: "idle", updatedAt });
const project = (id: string, name: string, threadIds: string[]): Project => ({ id, name, createdAt: "", updatedAt: "", threadIds });

const threads = [
  thread("a", "2026-11-20T10:00:00Z"),
  thread("b", "2026-11-25T10:00:00Z"),
  thread("c", "2026-11-22T10:00:00Z"),
  thread("d", "2026-11-24T10:00:00Z"),
];

describe("groupSidebar", () => {
  it("files chats under their project, newest first, and keeps the rest in Recent", () => {
    const groups = groupSidebar(threads, [project("p1", "Retail", ["a", "c"]), project("p2", "Close", [])], 30);
    expect(groups.projects.map((g) => [g.project.name, g.threads.map((t) => t.id)])).toEqual([
      ["Retail", ["c", "a"]],
      ["Close", []],
    ]);
    expect(groups.recent.map((t) => t.id)).toEqual(["b", "d"]);
  });

  it("caps Recent and skips links to chats the server did not return", () => {
    const groups = groupSidebar(threads, [project("p1", "Retail", ["gone", "a"])], 2);
    expect(groups.projects[0].threads.map((t) => t.id)).toEqual(["a"]);
    expect(groups.recent.map((t) => t.id)).toEqual(["b", "d"]);
  });
});
