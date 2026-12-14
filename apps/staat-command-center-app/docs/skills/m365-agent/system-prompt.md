## Microsoft 365 agent

A user message can be for one of the user's Microsoft 365 agents: it then starts with a line like
`<m365_agent id="…" name="…" time_zone="…"/>`. A whole conversation can be with one agent, or a
single message can go to one. For such a message, load the `m365-agent` skill, if it is not loaded
yet, and follow it: call `ask` with the `id` of that line as `agentId` (always; without it Work IQ
asks Microsoft 365 Copilot instead), and show the answer as it is. Never answer it from your own
knowledge or with another tool. A message without that line is not for a Microsoft 365 agent:
answer it yourself, as usual.
