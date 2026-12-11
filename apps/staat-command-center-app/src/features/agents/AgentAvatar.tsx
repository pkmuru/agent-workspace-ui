import { Avatar } from "@mantine/core";
import agentLogo from "@/assets/agent.svg";
import copilotOutline from "@/assets/copilot-bw.svg";
import microsoftCopilotLogo from "@/assets/microsoft-copilot.svg";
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
 * The My Agents icon (sidebar and page header), drawn like the Tabler icons beside it: an outline
 * in the text colour, as Copilot's "Agents". Decorative.
 */
export function AgentsIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ display: "block", flexShrink: 0 }}>
      <path d="M9 4.5 4.3 10.7a2 2 0 0 0 0 2.6L9 19.5" />
      <path d="M15 4.5l4.7 6.2a2 2 0 0 1 0 2.6L15 19.5" />
      <path d="M13.5 5 10.5 19" />
    </svg>
  );
}

/**
 * The outline Copilot logo (src/assets/copilot-bw.svg) in the text colour. The file draws with
 * `currentColor`, which an <img> can't pass in (the outline would be black, even in the dark
 * theme), so it is a mask over the text colour instead. Decorative.
 */
function CopilotOutline({ size }: { size: number }) {
  const mask = `url("${copilotOutline}") center / contain no-repeat`;
  return (
    <span data-icon="copilot-outline" aria-hidden
      style={{ display: "block", flexShrink: 0, width: size, height: size, backgroundColor: "currentColor", mask, WebkitMask: mask }} />
  );
}

/**
 * A Microsoft 365 agent's picture. Work IQ gives no icons: Microsoft 365 Copilot gets its colour
 * logo, every other agent the outline Copilot logo.
 */
export function M365AgentAvatar({ agent, size = 40 }: { agent: Pick<M365Agent, "id">; size?: number }) {
  // Decorative, as AgentAvatar.
  return (
    <Avatar size={size} radius="md" variant="default" aria-hidden>
      {isMicrosoftCopilot(agent) ? (
        <img src={microsoftCopilotLogo} width={Math.round(size * 0.6)} height={Math.round(size * 0.6)} alt=""
          style={{ display: "block", flexShrink: 0, objectFit: "contain" }} />
      ) : (
        <CopilotOutline size={Math.round(size * 0.55)} />
      )}
    </Avatar>
  );
}
