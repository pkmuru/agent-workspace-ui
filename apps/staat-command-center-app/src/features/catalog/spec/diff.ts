/** JSON for diffing: two-space indent, so each field is its own line. */
export const specText = (value: unknown) => (value === null || value === undefined ? "" : JSON.stringify(value, null, 2));
