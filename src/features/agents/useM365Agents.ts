import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/auth/AuthContext";
import { config } from "@/config";
import { listM365Agents } from "./m365AgentsApi";

/**
 * The user's Microsoft 365 agents. Work IQ can take a minute to list them, so the app asks once at
 * start (App mounts this hook), keeps the list for 10 minutes and never retries on its own: the
 * My Agents page has Try again and Refresh. Off when config.m365Agents.enabled is false.
 */
export function useM365Agents() {
  const { getApiToken } = useAuth();
  return useQuery({
    queryKey: ["m365-agents"],
    queryFn: ({ signal }) => listM365Agents(getApiToken, signal),
    enabled: config.m365Agents.enabled,
    staleTime: 10 * 60_000,
    gcTime: 60 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
}
