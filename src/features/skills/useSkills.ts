import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { useAuth } from "@/auth/AuthContext";
import type { SkillEntry, SkillSpec, SkillSummary } from "./skillSchema";
import * as api from "./skillsApi";

/*
 * Server data of the Skills pages (TanStack Query). Components never see the cache keys. After a
 * change the skill's cache is set from the server's answer, and its list and revisions reload.
 */

const KEY = {
  list: ["skills", "list"],
  deleted: ["skills", "deleted"],
  skill: (name: string) => ["skills", "skill", name],
  revisions: (name: string) => ["skills", "revisions", name],
  revision: (name: string, version: number) => ["skills", "revision", name, version],
  agents: ["skills", "agents"],
  published: (agentId: string) => ["skills", "published", agentId],
  catalogTools: ["skills", "catalog-tools"],
  classification: (tools: string[]) => ["skills", "classification", [...tools].sort().join(",")],
};

/** Every skill (summaries). */
export function useSkillList() {
  const { getApiToken } = useAuth();
  return useQuery({
    queryKey: KEY.list,
    queryFn: ({ signal }) => api.listSkills(getApiToken, signal),
    staleTime: 10_000,
  });
}

/** Deleted skills that can be restored. */
export function useDeletedSkills() {
  const { getApiToken } = useAuth();
  return useQuery({
    queryKey: KEY.deleted,
    queryFn: ({ signal }) => api.listDeletedSkills(getApiToken, signal),
    staleTime: 10_000,
  });
}

/** One skill. Coming from the list, its summary shows at once while the skill loads (no draft yet). */
export function useSkill(name: string | null) {
  const { getApiToken } = useAuth();
  const queryClient = useQueryClient();
  return useQuery<SkillEntry | SkillSummary, Error, SkillEntry | SkillSummary>({
    queryKey: KEY.skill(name ?? ""),
    queryFn: ({ signal }) => api.getSkill(name!, getApiToken, signal),
    enabled: !!name,
    placeholderData: () => queryClient.getQueryData<SkillSummary[]>(KEY.list)?.find((s) => s.name === name),
    staleTime: 5_000,
  });
}

/** True when a skill from useSkill is the full entry, not the list's placeholder summary. */
export function isFullEntry(skill: SkillEntry | SkillSummary | undefined): skill is SkillEntry {
  return !!skill && "draft" in skill;
}

/** A skill's revisions, newest first. */
export function useRevisions(name: string | null) {
  const { getApiToken } = useAuth();
  return useQuery({
    queryKey: KEY.revisions(name ?? ""),
    queryFn: ({ signal }) => api.listRevisions(name!, getApiToken, signal),
    enabled: !!name,
  });
}

/** One revision with its bundle; a revision never changes, so it is fetched once. */
export function useRevision(name: string | null, version: number | null) {
  const { getApiToken } = useAuth();
  return useQuery({
    queryKey: KEY.revision(name ?? "", version ?? 0),
    queryFn: ({ signal }) => api.getRevision(name!, version!, getApiToken, signal),
    enabled: !!name && !!version,
    staleTime: Infinity,
  });
}

/** Every agent's default skills. */
export function useAgentDefaults() {
  const { getApiToken } = useAuth();
  return useQuery({
    queryKey: KEY.agents,
    queryFn: ({ signal }) => api.listAgentDefaults(getApiToken, signal),
    staleTime: 10_000,
  });
}

/** The skills an agent may load and its defaults (the chat's "/" menu); off without an agent id. */
export function usePublishedSkills(agentId: string | undefined) {
  const { getApiToken } = useAuth();
  return useQuery({
    queryKey: KEY.published(agentId ?? ""),
    queryFn: ({ signal }) => api.getPublishedSkills(agentId!, getApiToken, signal),
    enabled: !!agentId,
    staleTime: 60_000,
  });
}

/** The tool catalog's tools, to link them to a skill and check the links. */
export function useCatalogTools() {
  const { getApiToken } = useAuth();
  return useQuery({
    queryKey: KEY.catalogTools,
    queryFn: ({ signal }) => api.listCatalogTools(getApiToken, signal),
    staleTime: 60_000,
  });
}

/** How a skill's tools classify it (the highest action type and sensitivity among them); off without tools. */
export function useClassification(tools: string[]) {
  const { getApiToken } = useAuth();
  return useQuery({
    queryKey: KEY.classification(tools),
    queryFn: ({ signal }) => api.classifyTools(tools, getApiToken, signal),
    enabled: tools.length > 0,
    staleTime: 60_000,
  });
}

/** Changing actions; each resolves with the server's answer (or rejects with an ApiError). */
export function useSkillActions() {
  const { getApiToken } = useAuth();
  const queryClient = useQueryClient();

  const settle = useCallback(
    (entry: SkillEntry) => {
      queryClient.setQueryData(KEY.skill(entry.name), entry);
      void queryClient.invalidateQueries({ queryKey: KEY.list });
      void queryClient.invalidateQueries({ queryKey: KEY.revisions(entry.name) });
      return entry;
    },
    [queryClient],
  );
  const settleAgents = useCallback(() => void queryClient.invalidateQueries({ queryKey: KEY.agents }), [queryClient]);
  const settleDeleted = () => void queryClient.invalidateQueries({ queryKey: KEY.deleted });

  const save = useMutation({ mutationFn: (spec: SkillSpec) => api.saveSkill(spec, getApiToken), onSuccess: settle });
  const publish = useMutation({ mutationFn: (name: string) => api.publishSkill(name, getApiToken), onSuccess: settle });
  const unpublish = useMutation({ mutationFn: (name: string) => api.unpublishSkill(name, getApiToken), onSuccess: settle });
  const restore = useMutation({
    mutationFn: ({ name, version }: { name: string; version: number }) => api.restoreRevision(name, version, getApiToken),
    onSuccess: (entry) => {
      settleDeleted();
      return settle(entry);
    },
  });
  const remove = useMutation({
    mutationFn: (name: string) => api.deleteSkill(name, getApiToken),
    onSuccess: (_, name) => {
      queryClient.removeQueries({ queryKey: KEY.skill(name) });
      queryClient.setQueryData<SkillSummary[]>(KEY.list, (list) => list?.filter((s) => s.name !== name));
      void queryClient.invalidateQueries({ queryKey: KEY.list });
      void queryClient.invalidateQueries({ queryKey: KEY.revisions(name) });
      settleDeleted();
    },
  });
  const saveAgent = useMutation({
    mutationFn: ({ agentId, skills }: { agentId: string; skills: string[] }) => api.saveAgentDefaults(agentId, skills, getApiToken),
    onSuccess: settleAgents,
  });
  const removeAgent = useMutation({
    mutationFn: (agentId: string) => api.deleteAgentDefaults(agentId, getApiToken),
    onSuccess: settleAgents,
  });

  return {
    save: save.mutateAsync,
    publish: publish.mutateAsync,
    unpublish: unpublish.mutateAsync,
    restore: restore.mutateAsync,
    remove: remove.mutateAsync,
    saveAgent: saveAgent.mutateAsync,
    removeAgent: removeAgent.mutateAsync,
    busy: save.isPending || publish.isPending || unpublish.isPending || restore.isPending || remove.isPending,
  };
}
