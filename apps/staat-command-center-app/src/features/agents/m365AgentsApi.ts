import { z } from "zod";
import { apiFetch } from "@/api/http";

/** A Microsoft 365 (Copilot) agent, as GET /api/m365-agents lists it. `id` is Work IQ's agent id. */
const M365AgentSchema = z.object({
  id: z.string(),
  name: z.string(),
  provider: z.string().nullish(),
  description: z.string().nullish(),
});

const M365AgentListSchema = z.object({ items: z.array(M365AgentSchema) });

export type M365Agent = z.infer<typeof M365AgentSchema>;

/** Work IQ always lists Microsoft 365 Copilot itself, under this id. */
export const isMicrosoftCopilot = (agent: Pick<M365Agent, "id">) => agent.id === "bizchat-as-gpt-scenario";

/**
 * The user's Microsoft 365 agents, by name. Work IQ is slow: this can take up to a minute. It
 * rejects with ApiError: 502 Work IQ refused (its reason is the message), 503 not set up on the
 * API, 504 Work IQ took too long.
 */
export async function listM365Agents(getToken: () => Promise<string | undefined>, signal?: AbortSignal): Promise<M365Agent[]> {
  return M365AgentListSchema.parse(await apiFetch<unknown>("/api/m365-agents", getToken, { signal })).items;
}
