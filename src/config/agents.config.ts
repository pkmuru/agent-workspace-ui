import type { MantineColor } from "@mantine/core";
import { type Icon, IconInbox, IconKey, IconLifebuoy, IconMailForward, IconMailbox, IconRobot, IconUserSearch, IconWifi } from "@tabler/icons-react";

/**
 * How agents look in the chooser and the empty chat. The list of agents comes
 * from the server (GET /assistants); this file only adds presentation.
 * Keys are graph ids or assistant ids (an assistant id wins over its graph id).
 */
export interface AgentPresentation {
  icon: Icon;
  color: MantineColor;
  /** Starter prompts on an empty chat. */
  suggestions: { text: string; hint?: string; icon?: Icon }[];
}

export const agentPresentation: Record<string, AgentPresentation> = {
  workspace: {
    icon: IconMailbox,
    color: "blue",
    suggestions: [
      { text: "Show my recent emails", hint: "Inbox with reading pane", icon: IconInbox },
      { text: "Email the Q3 summary to Anna", hint: "People picker, then approval", icon: IconMailForward },
      { text: "Find Ben", hint: "Directory lookup", icon: IconUserSearch },
    ],
  },
  helpdesk: {
    icon: IconLifebuoy,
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
  icon: IconRobot,
  color: "gray",
  suggestions: [],
};
