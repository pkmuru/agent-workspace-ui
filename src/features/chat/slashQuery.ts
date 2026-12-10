/*
 * The "/" and "@" shortcuts of the message box, as pure functions on the text and the caret. The
 * character opens its menu when it is typed at the start of the text or after a space; the text
 * typed after it, up to the caret, is the query. One inside a word ("and/or", a URL, an email
 * address) or pasted does not.
 */

/** "/" opens the skills and people menu, "@" the Microsoft 365 agents. */
export type Trigger = "/" | "@";

/** The "/query" before the caret: `start` is the "/", `end` the caret. */
export interface SlashQuery {
  start: number;
  end: number;
  query: string;
}

const PATTERNS: Record<Trigger, RegExp> = { "/": /(^|\s)\/(\S*)$/, "@": /(^|\s)@(\S*)$/ };

/** The "/query" that ends at the caret, or null: a "/" at the start or after whitespace, then no whitespace. */
export function slashQueryAt(text: string, caret: number, trigger: Trigger = "/"): SlashQuery | null {
  const before = text.slice(0, caret);
  const match = PATTERNS[trigger].exec(before);
  if (!match) return null;
  const start = caret - match[2].length - 1;
  return { start, end: caret, query: match[2] };
}

/**
 * Whether this edit opens the menu: one "/" typed (not pasted) just before the caret, where
 * slashQueryAt accepts it. Returns the empty query that opens, or null.
 */
export function openedSlash(previous: string, next: string, caret: number, pasted: boolean, trigger: Trigger = "/"): SlashQuery | null {
  if (pasted || next.length !== previous.length + 1 || next[caret - 1] !== trigger) return null;
  const query = slashQueryAt(next, caret, trigger);
  return query && query.query === "" ? query : null;
}

/**
 * Replaces the "/query" with `insert` and says where the caret goes. A name inserted gets a space
 * after it unless one follows; with nothing inserted, a doubled space is closed up.
 */
export function replaceSlashQuery(text: string, query: SlashQuery, insert: string): { text: string; caret: number } {
  const before = text.slice(0, query.start);
  let after = text.slice(query.end);
  let inserted = insert;
  if (inserted && !/^\s/.test(after)) inserted += " ";
  if (!inserted && /^ /.test(after) && (before === "" || /\s$/.test(before))) after = after.slice(1);
  return { text: before + inserted + after, caret: before.length + inserted.length };
}

/** The text with a "/" put in at the caret (the toolbar's "/" or "@" button), a space before it if needed. */
export function insertSlash(text: string, caret: number, trigger: Trigger = "/"): { text: string; caret: number } {
  const before = text.slice(0, caret);
  const slash = before === "" || /\s$/.test(before) ? trigger : ` ${trigger}`;
  return { text: before + slash + text.slice(caret), caret: caret + slash.length };
}
