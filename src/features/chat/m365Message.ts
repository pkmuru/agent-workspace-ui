import type { SkillSelection, StreamedSkills } from "./skillSelection";

/*
 * A message to a Microsoft 365 agent, as pure functions. The relay assistant is a ReAct agent that
 * follows the `m365-agent` skill (docs/skills/m365-agent): its model learns which agent to ask
 * from a line the app puts first in every message, and the transcript hides that line again.
 */

/** The skill a chat with a Microsoft 365 agent pins; published on the Skills page. */
export const M365_AGENT_SKILL = "m365-agent";

/** Who the message goes to: Work IQ's agent id, and its name once known. */
export interface M365AgentRef {
  id: string;
  name?: string;
}

const AGENT_LINE = /^<m365_agent\b[^\n]*\/>\n*/;

/** A value in the line, without what would end the value or the line. */
const attribute = (value: string) => value.replace(/["<>\s]+/g, " ").trim();

/** What the model gets: the line naming the agent and the user's time zone (Work IQ answers in it), then the user's text. */
export function withM365Agent(text: string, agent: M365AgentRef, timeZone: string): string {
  const name = agent.name ? ` name="${attribute(agent.name)}"` : "";
  return `<m365_agent id="${attribute(agent.id)}"${name} time_zone="${attribute(timeZone)}"/>\n\n${text}`;
}

/** What the user wrote: the message without that line. */
export function withoutM365Agent(text: string): string {
  return text.replace(AGENT_LINE, "");
}

/** The `skill_selection` that pins the skill to the conversation; none once the agent has pinned it. */
export function m365SkillSelection(streamed: StreamedSkills | undefined): SkillSelection | undefined {
  return streamed?.mode === "custom" && M365_AGENT_SKILL in streamed.pins ? undefined : { mode: "custom", names: [M365_AGENT_SKILL] };
}
