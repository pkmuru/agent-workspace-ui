/** How many follow-ups an answer shows, and how long one may be. */
export const MAX_FOLLOW_UPS = 4;
export const MAX_FOLLOW_UP_CHARS = 120;

/**
 * The follow-ups of a ```followups fence: one per line, as the user would type it.
 * A model may write them as a list or in quotes; both are read. Lines that are too
 * long to be a button, and repeats, are left out.
 */
export function followUpLines(body: string): string[] {
  const lines: string[] = [];
  for (const raw of body.split("\n")) {
    const line = raw
      .trim()
      .replace(/^(?:[-*•]|\d+[.)])\s+/, "")
      .replace(/^["'“‘](.*)["'”’]$/, "$1")
      .trim();
    if (!line || line.length > MAX_FOLLOW_UP_CHARS || lines.includes(line)) continue;
    lines.push(line);
    if (lines.length === MAX_FOLLOW_UPS) break;
  }
  return lines;
}
