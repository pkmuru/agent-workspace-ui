/**
 * Asked before the app goes elsewhere (a link, back/forward) with the query string of the place it
 * goes to. False keeps the user where they are; the catalog editor uses it to warn about unsaved
 * changes. One at a time.
 */
export type LeaveGuard = (nextSearch: string) => boolean;
let leaveGuard: LeaveGuard | null = null;

export function setLeaveGuard(guard: LeaveGuard | null): () => void {
  leaveGuard = guard;
  return () => {
    if (leaveGuard === guard) leaveGuard = null;
  };
}

/** True when there is no guard or the guard lets the user go. */
export function mayLeave(nextSearch: string): boolean {
  return !leaveGuard || leaveGuard(nextSearch);
}
