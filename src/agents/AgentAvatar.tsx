import agentLogo from "@/assets/agent.svg";
import type { AgentInfo } from "./useAssistants";

/** The agent's logo: its own from agents.config.ts, else web/src/assets/agent.svg. */
export function AgentAvatar({ agent, size = 40 }: { agent: Pick<AgentInfo, "logo">; size?: number }) {
  // Decorative: the agent's name is always shown next to it.
  return (
    <img src={agent.logo ?? agentLogo} width={size} height={size} alt=""
      style={{ display: "block", flexShrink: 0, objectFit: "contain" }} />
  );
}
