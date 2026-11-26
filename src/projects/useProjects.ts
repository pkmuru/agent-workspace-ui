import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";
import * as api from "@/api/projects";
import type { Project } from "@/schemas/project";

export interface ProjectsState {
  /** Sorted by name. */
  projects: Project[];
  loading: boolean;
  /** Loading the list failed (e.g. the server has no projects database). */
  error?: string;
  /** A move or delete failed; the list was reloaded from the server. */
  actionError?: string;
  clearActionError: () => void;
  projectOf: (threadId: string | null | undefined) => Project | undefined;
  refresh: () => void;
  /** Rejects with the server's message (e.g. a duplicate name), for the dialog to show. */
  create: (name: string) => Promise<Project>;
  rename: (id: string, name: string) => Promise<void>;
  remove: (id: string) => void;
  /** Moves a chat into a project, or out of its project with `null`. */
  moveThread: (threadId: string, projectId: string | null) => void;
}

const PROJECTS = ["projects"];
const NONE: Project[] = [];
const message = (error: unknown) => (error instanceof Error ? error.message : String(error));
const byName = (a: Project, b: Project) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" });

/**
 * The user's projects from our API (agent-workspace-api). Moving a chat and deleting a
 * project show at once; if the server refuses, the list is reloaded and `actionError` says why.
 */
export function useProjects(getAccessToken: () => Promise<string | undefined>): ProjectsState {
  const queryClient = useQueryClient();
  const [actionError, setActionError] = useState<string>();

  const query = useQuery({
    queryKey: PROJECTS,
    queryFn: async ({ signal }) => (await api.listProjects(getAccessToken, signal)).sort(byName),
  });
  const projects = query.data ?? NONE;

  /** Changes the cached list. A load in flight is cancelled first, so it can't overwrite the change. */
  const update = async (change: (list: Project[]) => Project[]) => {
    await queryClient.cancelQueries({ queryKey: PROJECTS });
    queryClient.setQueryData<Project[]>(PROJECTS, (prev) => prev && change(prev).sort(byName));
  };

  /** For changes shown before the server answers: on failure, say why and reload. */
  const failed = (what: string) => (err: unknown) => {
    setActionError(`${what}: ${message(err)}`);
    void queryClient.invalidateQueries({ queryKey: PROJECTS });
  };

  const { mutateAsync: create } = useMutation({
    mutationFn: (name: string) => api.createProject(name, getAccessToken),
    onSuccess: (project) => update((list) => [...list, project]),
  });

  const { mutateAsync: rename } = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) => api.renameProject(id, name, getAccessToken),
    onSuccess: (project) => update((list) => list.map((p) => (p.id === project.id ? project : p))),
  });

  const { mutate: remove } = useMutation({
    mutationFn: (id: string) => api.deleteProject(id, getAccessToken),
    onMutate: (id) => update((list) => list.filter((p) => p.id !== id)),
    onError: failed("Couldn't delete the project"),
  });

  const { mutate: moveThread } = useMutation({
    mutationFn: ({ threadId, projectId }: { threadId: string; projectId: string | null }) =>
      api.setThreadProject(threadId, projectId, getAccessToken),
    onMutate: ({ threadId, projectId }) =>
      update((list) =>
        list.map((p) => {
          const without = p.threadIds.filter((id) => id !== threadId);
          return { ...p, threadIds: p.id === projectId ? [...without, threadId] : without };
        }),
      ),
    onError: (err, { projectId }) => failed(`Couldn't ${projectId ? "move" : "remove"} the chat`)(err),
  });

  const byThread = useMemo(() => {
    const map = new Map<string, Project>();
    for (const project of projects) for (const id of project.threadIds) map.set(id, project);
    return map;
  }, [projects]);

  return {
    projects,
    loading: query.isPending,
    error: query.error?.message,
    actionError,
    clearActionError: useCallback(() => setActionError(undefined), []),
    projectOf: useCallback((threadId: string | null | undefined) => (threadId ? byThread.get(threadId) : undefined), [byThread]),
    refresh: query.refetch,
    create,
    rename: useCallback(async (id: string, name: string) => void (await rename({ id, name })), [rename]),
    remove,
    moveThread: useCallback((threadId: string, projectId: string | null) => moveThread({ threadId, projectId }), [moveThread]),
  };
}
