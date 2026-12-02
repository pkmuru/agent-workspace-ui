import { Splitter } from "@mantine/core";
import { type SplitterPaneSize, useDebouncedCallback } from "@mantine/hooks";
import { Children, type ReactElement, type ReactNode, isValidElement, useState } from "react";
import classes from "./SplitColumns.module.css";

const STORAGE_PREFIX = "agent-workspace.split.";
const SIZE = /^\d+(\.\d+)?(px|rem|%)$/;

/** A width in px or rem; a number or a percentage is a share of the space left. */
function fixed(size: unknown): boolean {
  return typeof size === "string" && /(px|rem)$/.test(size);
}

function validSize(size: unknown, designed: SplitterPaneSize | undefined): boolean {
  const wellFormed = typeof size === "number" ? Number.isFinite(size) && size > 0 : typeof size === "string" && SIZE.test(size) && parseFloat(size) > 0;
  return wellFormed && fixed(size) === fixed(designed);
}

/** The widths kept from last time; none when nothing is kept or it no longer fits the columns. */
function storedSizes(key: string, designed: (SplitterPaneSize | undefined)[]): SplitterPaneSize[] | undefined {
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(key) ?? "null");
    if (!Array.isArray(stored) || stored.length !== designed.length) return undefined;
    return stored.every((size, i) => validSize(size, designed[i])) ? (stored as SplitterPaneSize[]) : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Columns side by side with a divider to drag between each two: drag it, or focus it and use the
 * arrow keys; a double-click puts the two columns back to their designed widths. The widths are
 * kept in this browser under `storageKey`. Below the breakpoint the columns stack and the page
 * scrolls, with the same elements, so nothing in them is reset.
 *
 * The children are `Splitter.Pane`s and nothing else: every child becomes a column.
 */
export function SplitColumns({ storageKey, stackBelow, className, children }: {
  /** Names the layout, e.g. "skills.edit". */
  storageKey: string;
  /** The window width under which the columns stack: "wide" is 1100px, "narrow" 800px. */
  stackBelow: "wide" | "narrow";
  className?: string;
  children: ReactNode;
}) {
  const key = STORAGE_PREFIX + storageKey;
  const [sizes, setSizes] = useState(() => {
    const panes = Children.toArray(children).filter(isValidElement) as ReactElement<{ defaultSize?: SplitterPaneSize }>[];
    return storedSizes(key, panes.map((pane) => pane.props.defaultSize));
  });
  // Dragging reports a width on every frame: one write when it settles is enough.
  const save = useDebouncedCallback((next: SplitterPaneSize[]) => {
    try {
      window.localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Storage full or blocked: the widths last until the page is left.
    }
  }, { delay: 200, flushOnUnmount: true });

  return (
    <Splitter className={className} classNames={{ root: classes.root, pane: classes.pane, handle: classes.handle }} mod={{ stack: stackBelow }}
      lineSize={1} handleColor="var(--mantine-color-default-border)" sizes={sizes}
      onSizeChange={(next) => {
        setSizes(next);
        save(next);
      }}>
      {children}
    </Splitter>
  );
}
