import { useDebouncedValue } from "@mantine/hooks";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { useAuth } from "@/auth/AuthContext";
import { config } from "@/config";
import type { CatalogEntry, CatalogKind, OpenApiOperations, PublishedCatalog } from "@/features/catalog/spec/catalogSchema";
import * as api from "./catalogApi";
import { getMcpHealth } from "./mcpApi";

/*
 * Server data of the catalog pages (TanStack Query). Components never see the cache keys.
 * After a change the entry's cache is set from the server's answer and its list is reloaded.
 */

const KEY = {
  access: ["catalog", "access"],
  list: (kind: CatalogKind) => ["catalog", kind, "list"],
  entry: (kind: CatalogKind, name: string) => ["catalog", kind, "entry", name],
  revisions: (kind: CatalogKind, name: string) => ["catalog", kind, "revisions", name],
  published: ["catalog", "published"],
  options: ["catalog", "options"],
  toolChecks: ["catalog", "tool-check"],
  toolCheck: (specJson: string) => ["catalog", "tool-check", specJson],
  skillLinks: ["catalog", "skill-links"],
  health: ["mcp", "health"],
  openApiTool: (source: string, operation: string) => ["catalog", "openapi", source, operation],
};

/** Why the signed-in user may not edit, for the disabled controls (the API's own words). */
export function useReadOnlyReason(): string {
  const access = useCatalogAccess();
  return access.data?.reason || "You may not edit the catalog.";
}

/** Whether the catalog is there and the user may change it; an error hides the pages. */
export function useCatalogAccess() {
  const { getApiToken } = useAuth();
  return useQuery({
    queryKey: KEY.access,
    queryFn: ({ signal }) => api.getCatalogAccess(getApiToken, signal),
    staleTime: 5 * 60_000,
    retry: false,
  });
}

export function useCatalogList(kind: CatalogKind) {
  const { getApiToken } = useAuth();
  return useQuery({
    queryKey: KEY.list(kind),
    queryFn: ({ signal }) => api.listEntries(kind, getApiToken, signal),
    staleTime: 10_000,
  });
}

export function useCatalogEntry(kind: CatalogKind, name: string | null) {
  const { getApiToken } = useAuth();
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: KEY.entry(kind, name ?? ""),
    queryFn: ({ signal }) => api.getEntry(kind, name!, getApiToken, signal),
    enabled: !!name,
    // Coming from the list, show its copy at once while the entry loads.
    placeholderData: () => queryClient.getQueryData<CatalogEntry[]>(KEY.list(kind))?.find((e) => e.name === name),
    staleTime: 5_000,
  });
}

/** The choices of a tool's action type and sensitivity (they change with the API's config only). */
export function useCatalogOptions(enabled = true) {
  const { getApiToken } = useAuth();
  return useQuery({
    queryKey: KEY.options,
    queryFn: ({ signal }) => api.getOptions(getApiToken, signal),
    enabled,
    staleTime: 10 * 60_000,
  });
}

/**
 * The tool draft as the API sees it, asked again shortly after the draft stops changing: what the
 * agent would read, and what publishing would refuse. While the next answer is on its way the
 * last one stays (`stale` says so). `error` is set when the API cannot read the draft at all.
 */
export function useToolCheck(spec: Record<string, unknown>, enabled = true) {
  const { getApiToken } = useAuth();
  const [settled] = useDebouncedValue(spec, 400);
  const key = useMemo(() => JSON.stringify(settled), [settled]);
  const query = useQuery({
    queryKey: KEY.toolCheck(key),
    queryFn: ({ signal }) => api.checkTool(settled, getApiToken, signal),
    enabled,
    placeholderData: keepPreviousData,
    retry: false,
    staleTime: 30_000,
  });
  return { data: query.data, error: query.error, stale: settled !== spec || query.isFetching };
}

/** Every skill with the tools it links (for "Used by skills"); off when `enabled` is false. */
export function useSkillLinks(enabled = true) {
  const { getApiToken } = useAuth();
  return useQuery({
    queryKey: KEY.skillLinks,
    queryFn: ({ signal }) => api.listSkillLinks(getApiToken, signal),
    enabled,
    staleTime: 10_000,
  });
}

export function useRevisions(kind: CatalogKind, name: string | null, enabled = true) {
  const { getApiToken } = useAuth();
  return useQuery({
    queryKey: KEY.revisions(kind, name ?? ""),
    queryFn: ({ signal }) => api.listRevisions(kind, name!, getApiToken, signal),
    enabled: !!name && enabled,
  });
}

/** The MCP server's /health; polled every `interval` ms while a page shows it. */
export function useMcpHealth(interval: number | false = 30_000) {
  return useQuery({
    queryKey: KEY.health,
    queryFn: ({ signal }) => getMcpHealth(signal),
    enabled: !!config.mcpServerUrl,
    refetchInterval: interval,
    retry: false,
    staleTime: 0,
  });
}

/** Changing actions; each resolves with the server's entry (or rejects with an ApiError). */
export function useCatalogActions(kind: CatalogKind) {
  const { getApiToken } = useAuth();
  const queryClient = useQueryClient();

  const settle = useCallback(
    (entry: CatalogEntry) => {
      queryClient.setQueryData(KEY.entry(kind, entry.name), entry);
      queryClient.setQueryData<CatalogEntry[]>(KEY.list(kind), (list) => {
        if (!list) return list;
        const others = list.filter((e) => e.name !== entry.name);
        return [...others, entry].sort((a, b) => a.name.localeCompare(b.name));
      });
      void queryClient.invalidateQueries({ queryKey: KEY.list(kind) });
      void queryClient.invalidateQueries({ queryKey: KEY.revisions(kind, entry.name) });
      // A backend's or app's state shows in the tool editor and lists.
      if (kind !== "tools") void queryClient.invalidateQueries({ queryKey: KEY.list("tools") });
      void queryClient.invalidateQueries({ queryKey: KEY.published });
      // What publishing a tool would refuse depends on its backend's and app's state.
      void queryClient.invalidateQueries({ queryKey: KEY.toolChecks });
      return entry;
    },
    [kind, queryClient],
  );

  const save = useMutation({
    mutationFn: ({ name, spec }: { name: string; spec: Record<string, unknown> }) => api.saveDraft(kind, name, spec, getApiToken),
    onSuccess: settle,
  });
  const publish = useMutation({ mutationFn: (name: string) => api.publishEntry(kind, name, getApiToken), onSuccess: settle });
  const unpublish = useMutation({ mutationFn: (name: string) => api.unpublishEntry(kind, name, getApiToken), onSuccess: settle });
  const restore = useMutation({
    mutationFn: ({ name, version }: { name: string; version: number }) => api.restoreRevision(kind, name, version, getApiToken),
    onSuccess: settle,
  });
  const remove = useMutation({
    mutationFn: (name: string) => api.deleteEntry(kind, name, getApiToken),
    onSuccess: (_, name) => {
      queryClient.removeQueries({ queryKey: KEY.entry(kind, name) });
      queryClient.setQueryData<CatalogEntry[]>(KEY.list(kind), (list) => list?.filter((e) => e.name !== name));
      void queryClient.invalidateQueries({ queryKey: KEY.list(kind) });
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

/** A spec the API has read: its text and its endpoints. `id` stands for it in the cache, since the text can be megabytes. */
export interface OpenApiSource {
  id: string;
  spec: string;
  doc: OpenApiOperations;
}

/** Reads the endpoints of an OpenAPI spec (the API parses it; nothing is stored). */
export function useReadOpenApi() {
  const { getApiToken } = useAuth();
  return useMutation({ mutationFn: (spec: string) => api.listOpenApiOperations(spec, getApiToken) });
}

/**
 * One endpoint of a read spec as a tool spec. The API needs a backend name, so it gets the spec's
 * suggested one; the page puts the name from its Backend field in its place.
 */
export function useOpenApiTool(source: OpenApiSource | null, operation: string | null) {
  const { getApiToken } = useAuth();
  return useQuery({
    queryKey: KEY.openApiTool(source?.id ?? "", operation ?? ""),
    queryFn: ({ signal }) =>
      api.convertOpenApiOperation(source!.spec, operation!, source!.doc.suggestedBackend, getApiToken, signal),
    enabled: !!source && !!operation,
    staleTime: Infinity,
    gcTime: 10 * 60_000,
    retry: false,
  });
}

/** What the MCP server should serve now (null if the API cannot be asked). */
export function usePublishedNow() {
  const { getApiToken } = useAuth();
  const queryClient = useQueryClient();
  return useCallback(async (): Promise<PublishedCatalog | null> => {
    try {
      const published = await api.getPublished(getApiToken);
      queryClient.setQueryData(KEY.published, published);
      return published;
    } catch {
      return null;
    }
  }, [getApiToken, queryClient]);
}

/** The lists as cached right now (they are updated as soon as an action succeeds). */
export function useCachedLists() {
  const queryClient = useQueryClient();
  return useCallback(
    () => ({
      tools: queryClient.getQueryData<CatalogEntry[]>(KEY.list("tools")) ?? [],
      backends: queryClient.getQueryData<CatalogEntry[]>(KEY.list("backends")) ?? [],
      apps: queryClient.getQueryData<CatalogEntry[]>(KEY.list("apps")) ?? [],
    }),
    [queryClient],
  );
}

/** Fetches /health once now (bypassing the poll interval). */
export function useRefreshHealth() {
  const queryClient = useQueryClient();
  return useCallback(() => queryClient.fetchQuery({ queryKey: KEY.health, queryFn: ({ signal }) => getMcpHealth(signal), staleTime: 0 }), [queryClient]);
}

/** GET /api/catalog/published (any signed-in user), to tell whether the MCP server is current. */
export function usePublishedCatalog(enabled: boolean) {
  const { getApiToken } = useAuth();
  return useQuery({
    queryKey: KEY.published,
    queryFn: ({ signal }) => api.getPublished(getApiToken, signal),
    enabled,
    retry: false,
    refetchInterval: 30_000,
  });
}
