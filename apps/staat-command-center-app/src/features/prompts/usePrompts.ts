import { useDebouncedValue } from "@mantine/hooks";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { useAuth } from "@/auth/AuthContext";
import type { PromptEntry, PromptList, PromptSpec } from "./promptSchema";
import * as api from "./promptsApi";

/*
 * Server data of the Agent prompts pages (TanStack Query). Components never see the cache keys.
 * The list holds every template with its draft, so there is no query per template: after a
 * change the list is updated from the server's answer.
 */

const KEY = {
  list: ["prompts", "list"],
  revisions: (name: string) => ["prompts", "revisions", name],
  preview: (agentId: string, template: string) => ["prompts", "preview", agentId, template],
};

/** Every stored template, the built-in one and the fields a template may use. */
export function usePromptList() {
  const { getApiToken } = useAuth();
  return useQuery({
    queryKey: KEY.list,
    queryFn: ({ signal }) => api.listPrompts(getApiToken, signal),
    staleTime: 10_000,
  });
}

/** A template's published versions, newest first. */
export function usePromptRevisions(name: string) {
  const { getApiToken } = useAuth();
  return useQuery({
    queryKey: KEY.revisions(name),
    queryFn: ({ signal }) => api.listRevisions(name, getApiToken, signal),
  });
}

/**
 * The template as the API renders it for that agent, a moment after the typing stops. `stale` is
 * true while the answer shown is of an earlier text.
 */
export function usePromptPreview(template: string, agentId: string, enabled: boolean) {
  const { getApiToken } = useAuth();
  const [settled] = useDebouncedValue(template, 500);
  const query = useQuery({
    queryKey: KEY.preview(agentId, settled),
    queryFn: ({ signal }) => api.previewPrompt(settled, agentId, getApiToken, signal),
    enabled,
    placeholderData: keepPreviousData,
    // The tools and skills it is written from change when someone publishes.
    staleTime: 30_000,
    retry: false,
  });
  return { data: query.data, error: query.error, stale: settled !== template || query.isPlaceholderData || query.isFetching, refetch: query.refetch };
}

/** Changing actions; each resolves with the server's answer (or rejects with an ApiError). */
export function usePromptActions() {
  const { getApiToken } = useAuth();
  const queryClient = useQueryClient();

  const settle = useCallback(
    (entry: PromptEntry) => {
      queryClient.setQueryData<PromptList>(KEY.list, (list) => list && {
        ...list,
        items: [...list.items.filter((item) => item.name !== entry.name), entry].sort((a, b) => a.name.localeCompare(b.name)),
      });
      void queryClient.invalidateQueries({ queryKey: KEY.list });
      void queryClient.invalidateQueries({ queryKey: KEY.revisions(entry.name) });
      return entry;
    },
    [queryClient],
  );

  const save = useMutation({ mutationFn: (spec: PromptSpec) => api.savePrompt(spec, getApiToken), onSuccess: settle });
  const publish = useMutation({ mutationFn: (name: string) => api.publishPrompt(name, getApiToken), onSuccess: settle });
  const unpublish = useMutation({ mutationFn: (name: string) => api.unpublishPrompt(name, getApiToken), onSuccess: settle });
  const restore = useMutation({
    mutationFn: ({ name, version }: { name: string; version: number }) => api.restoreRevision(name, version, getApiToken),
    onSuccess: settle,
  });
  const remove = useMutation({
    mutationFn: (name: string) => api.deletePrompt(name, getApiToken),
    onSuccess: (_, name) => {
      queryClient.setQueryData<PromptList>(KEY.list, (list) => list && { ...list, items: list.items.filter((item) => item.name !== name) });
      void queryClient.invalidateQueries({ queryKey: KEY.list });
    },
  });

  return {
    save: save.mutateAsync,
    publish: publish.mutateAsync,
    unpublish: unpublish.mutateAsync,
    restore: restore.mutateAsync,
    remove: remove.mutateAsync,
    busy: save.isPending || publish.isPending || unpublish.isPending || restore.isPending || remove.isPending,
  };
}
