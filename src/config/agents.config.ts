import type { MantineColor } from "@mantine/core";
import { type Icon, IconInbox, IconKey, IconMailForward, IconUserSearch, IconWifi } from "@tabler/icons-react";

/**
 * How agents look in the chooser and the empty chat. The list of agents comes
 * from the server (GET /assistants); this file only adds presentation.
 * Keys are graph ids or assistant ids (an assistant id wins over its graph id).
 */
export interface AgentPresentation {
  /**
   * The agent's own logo: an imported SVG, e.g. `import helpdeskLogo from "@/assets/helpdesk.svg"`.
   * Default: src/assets/agent.svg.
   */
  logo?: string;
  color: MantineColor;
  /** Starter prompts on an empty chat. */
  suggestions: { text: string; hint?: string; icon?: Icon }[];
  /**
   * The id this agent sends to the skills catalogue as agentId; set it only for agents whose
   * server has the skills middleware.
   */
  skillsAgentId?: string;
}

export const agentPresentation: Record<string, AgentPresentation> = {
  workspace: {
    color: "red",
    skillsAgentId: "workspace",
    suggestions: [
      { text: "Show my recent emails", hint: "Inbox with reading pane", icon: IconInbox },
      { text: "Email the Q3 summary to Anna", hint: "People picker, then approval", icon: IconMailForward },
      { text: "Find Ben", hint: "Directory lookup", icon: IconUserSearch },
    ],
  },
  helpdesk: {
    color: "teal",
    suggestions: [
      { text: "How do I connect to the VPN?", hint: "Knowledge base search", icon: IconWifi },
      { text: "I forgot my password", hint: "Accounts", icon: IconKey },
      { text: "I need a new laptop", hint: "Hardware requests" },
    ],
  },
};

/** Used for agents not listed above. */
export const defaultAgentPresentation: AgentPresentation = {
  color: "gray",
  suggestions: [],
};
