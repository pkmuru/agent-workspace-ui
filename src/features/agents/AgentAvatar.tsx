import { Avatar } from "@mantine/core";
import agentLogo from "@/assets/agent.svg";
import copilotLogo from "@/assets/copilot.svg";
import microsoftLogo from "@/assets/microsoft.svg";
import { isMicrosoftCopilot, type M365Agent } from "./m365AgentsApi";
import type { AgentInfo } from "./useAssistants";

/** The agent's logo: its own from agents.config.ts, else src/assets/agent.svg. */
export function AgentAvatar({ agent, size = 40 }: { agent: Pick<AgentInfo, "logo">; size?: number }) {
  // Decorative: the agent's name is always shown next to it.
  return (
    <img src={agent.logo ?? agentLogo} width={size} height={size} alt=""
      style={{ display: "block", flexShrink: 0, objectFit: "contain" }} />
  );
}

/** The Microsoft logo: marks what comes from Microsoft 365. Decorative. */
export function MicrosoftLogo({ size = 14 }: { size?: number }) {
  return <img src={microsoftLogo} width={size} height={size} alt="" style={{ display: "block", flexShrink: 0 }} />;
}

/**
 * The My Agents icon (sidebar and page header): a Copilot-style sparkle. To show the official
 * Microsoft Copilot logo instead, replace src/assets/copilot.svg (square). Decorative.
 */
export function CopilotIcon({ size = 18 }: { size?: number }) {
  return <img src={copilotLogo} width={size} height={size} alt="" style={{ display: "block", flexShrink: 0 }} />;
}

/**
 * A Microsoft 365 agent's picture. Work IQ gives no icons: Microsoft 365 Copilot gets the Microsoft
 * logo, the others their initials on a colour that comes from the name.
 */
export function M365AgentAvatar({ agent, size = 40 }: { agent: Pick<M365Agent, "id" | "name">; size?: number }) {
  // Decorative, as AgentAvatar.
  return isMicrosoftCopilot(agent) ? (
    <Avatar size={size} radius="md" variant="default" aria-hidden>
      <MicrosoftLogo size={Math.round(size / 2)} />
    </Avatar>
  ) : (
    <Avatar name={agent.name} color="initials" size={size} radius="md" aria-hidden />
  );
}
