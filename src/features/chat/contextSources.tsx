import { useDebouncedValue } from "@mantine/hooks";
import { type Icon, IconSparkles, IconUser } from "@tabler/icons-react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { type ReactNode, useMemo } from "react";
import { useAuth } from "@/auth/AuthContext";
import type { AgentInfo } from "@/features/agents/useAssistants";
import { usePublishedSkills } from "@/features/skills/useSkills";
import { searchPeople } from "@/features/tool-ui/people/peopleApi";
import { PersonAvatar } from "@/features/tool-ui/PersonAvatar";
import type { MessageReference } from "@/lib/agent-server/agentTypes";

/** One entry of a "/" menu tab. */
export interface ContextItem {
  id: string;
  title: string;
  detail?: string;
  avatar?: ReactNode;
  /** For a message-scope tab: what the message points at once the item is added. */
  reference?: MessageReference;
}

/** What a tab shows for the query: its items, or why there are none. */
export interface ContextItems {
  items: ContextItem[];
  loading: boolean;
  /** Shown inside the tab, never as a toast. */
  error?: string;
  /** Shown when there are no items (and no error). */
  empty: string;
}

/** One tab of the "/" menu. A new tab (files, emails, …) is a new object in CONTEXT_SOURCES. */
export interface ContextSource {
  /** "skills", "contacts". */
  key: string;
  label: string;
  icon: Icon;
  /** Conversation: added to the sticky skill chips. Message: added to this message only. */
  scope: "conversation" | "message";
  /** Whether the tab shows in a chat with this agent. */
  availableFor: (agent: AgentInfo) => boolean;
  /** The tab's items for what the user typed after "/"; a React hook. */
  useItems: (query: string, agent: AgentInfo) => ContextItems;
}

const NO_ITEMS: ContextItem[] = [];

/** The published skills the agent may load, filtered by name and description. */
function useSkillItems(query: string, agent: AgentInfo): ContextItems {
  const published = usePublishedSkills(agent.skillsAgentId);
  const items = useMemo(() => {
    const q = query.toLowerCase();
    return (published.data?.items ?? [])
      .filter((s) => s.name.includes(q) || s.description.toLowerCase().includes(q))
      .map((s): ContextItem => ({ id: s.name, title: s.name, detail: s.description, avatar: <IconSparkles size={16} /> }));
  }, [published.data, query]);
  return {
    items,
    loading: published.isPending,
    error: published.error ? `Couldn't load the skills: ${published.error.message}` : undefined,
    empty: query ? `No published skill matches “${query}”.` : "No skills are published for this agent yet.",
  };
}

/** People from the directory: from 2 characters, 200 ms after typing stops (searchPeople returns at most 8). */
function useContactItems(query: string): ContextItems {
  const { getApiToken } = useAuth();
  const typed = query.trim();
  const [debounced] = useDebouncedValue(typed, 200);
  const search = useQuery({
    queryKey: ["people", debounced],
    queryFn: ({ signal }) => searchPeople(debounced, getApiToken, signal),
    enabled: debounced.length >= 2,
    placeholderData: keepPreviousData,
    retry: false,
  });
  const people = search.data;
  const items = useMemo(
    () =>
      (people ?? []).map((p): ContextItem => ({
        id: p.id,
        title: p.displayName,
        detail: [p.department, p.officeLocation, p.email].filter(Boolean).join(" · "),
        avatar: <PersonAvatar name={p.displayName} size={24} />,
        reference: { kind: "person", id: p.id, displayName: p.displayName, email: p.email },
      })),
    [people],
  );
  if (typed.length < 2) return { items: NO_ITEMS, loading: false, empty: "Type 2 letters or more to search people." };
  return {
    items,
    loading: typed !== debounced || search.isFetching,
    error: search.error ? `Couldn't search people: ${search.error.message}` : undefined,
    empty: `No one found for “${typed}”.`,
  };
}

/** The tabs of the "/" menu, in order. */
export const CONTEXT_SOURCES: readonly ContextSource[] = [
  {
    key: "skills",
    label: "Skills",
    icon: IconSparkles,
    scope: "conversation",
    // The agent's server must have the skills middleware (agents.config.ts: skillsAgentId).
    availableFor: (agent) => !!agent.skillsAgentId,
    useItems: useSkillItems,
  },
  {
    key: "contacts",
    label: "Client Contacts",
    icon: IconUser,
    scope: "message",
    availableFor: () => true,
    useItems: useContactItems,
  },
];
