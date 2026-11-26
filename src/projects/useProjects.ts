import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  remove: (id: string) => Promise<void>;
  /** Moves a chat into a project, or out of its project with `null`. */
  moveThread: (threadId: string, projectId: string | null) => Promise<void>;
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));
const byName = (a: Project, b: Project) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" });

/**
 * The user's projects from our API (server/app/projects.py). Moving a chat and deleting a
 * project show at once; if the server refuses, the list is reloaded and `actionError` says why.
 */
export function useProjects(getAccessToken: () => Promise<string | undefined>): ProjectsState {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [actionError, setActionError] = useState<string>();
  const latest = useRef(0);

  const refresh = useCallback(() => {
    const request = ++latest.current;
    api
      .listProjects(getAccessToken)
      .then((list) => {
        if (request !== latest.current) return;
        setProjects([...list].sort(byName));
        setError(undefined);
      })
      .catch((err: unknown) => {
        if (request === latest.current) setError(message(err));
      })
      .finally(() => {
        if (request === latest.current) setLoading(false);
      });
  }, [getAccessToken]);

  useEffect(refresh, [refresh]);

  const byThread = useMemo(() => {
    const map = new Map<string, Project>();
    for (const project of projects) for (const id of project.threadIds) map.set(id, project);
    return map;
  }, [projects]);

  const projectOf = useCallback((threadId: string | null | undefined) => (threadId ? byThread.get(threadId) : undefined), [byThread]);

  const create = useCallback(
    async (name: string) => {
      const project = await api.createProject(name, getAccessToken);
      setProjects((prev) => [...prev, project].sort(byName));
      return project;
    },
    [getAccessToken],
  );

  const rename = useCallback(
    async (id: string, name: string) => {
      const project = await api.renameProject(id, name, getAccessToken);
      setProjects((prev) => prev.map((p) => (p.id === id ? project : p)).sort(byName));
    },
    [getAccessToken],
  );

  const remove = useCallback(
    async (id: string) => {
      setProjects((prev) => prev.filter((p) => p.id !== id));
      try {
        await api.deleteProject(id, getAccessToken);
      } catch (err) {
        setActionError(`Couldn't delete the project: ${message(err)}`);
        refresh();
      }
    },
    [getAccessToken, refresh],
  );

  const moveThread = useCallback(
    async (threadId: string, projectId: string | null) => {
      setProjects((prev) =>
        prev.map((p) => {
          const without = p.threadIds.filter((id) => id !== threadId);
          return { ...p, threadIds: p.id === projectId ? [...without, threadId] : without };
        }),
      );
      try {
        await api.setThreadProject(threadId, projectId, getAccessToken);
      } catch (err) {
        setActionError(`Couldn't ${projectId ? "move" : "remove"} the chat: ${message(err)}`);
        refresh();
      }
    },
    [getAccessToken, refresh],
  );

  const clearActionError = useCallback(() => setActionError(undefined), []);

  return { projects, loading, error, actionError, clearActionError, projectOf, refresh, create, rename, remove, moveThread };
}
