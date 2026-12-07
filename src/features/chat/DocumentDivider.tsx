import { useRef } from "react";

const STORAGE_KEY = "agent-workspace.split.chat-document";
/** Narrower than this, a document is hard to read. */
const MIN_DOCUMENT = 420;
/** What the conversation keeps beside it. */
const MIN_CONVERSATION = 400;
/** One arrow key press. */
const STEP = 40;

/** The width the user gave the document, kept in this browser; null: the default share. */
export function storedDocumentWidth(): number | null {
  try {
    const width = Number(window.localStorage.getItem(STORAGE_KEY));
    return Number.isFinite(width) && width > 0 ? width : null;
  } catch {
    return null;
  }
}

function store(width: number | null) {
  try {
    if (width === null) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, String(width));
  } catch {
    // Storage full or blocked: the width lasts until the page is left.
  }
}

/** The document's right edge, its width, and the most it may take: what the conversation leaves. */
function bounds(divider: HTMLElement) {
  const panel = divider.parentElement?.getBoundingClientRect();
  const both = divider.parentElement?.parentElement?.getBoundingClientRect();
  return { right: panel?.right ?? 0, width: panel?.width ?? 0, max: (both?.width ?? 0) - MIN_CONVERSATION };
}

function clamp(width: number, max: number): number {
  return Math.round(Math.max(MIN_DOCUMENT, Math.min(width, max)));
}

/**
 * The line between the conversation and the document, on the document's left edge (its
 * parent): drag it, or focus it and use the arrow keys, to share the width differently; a
 * double-click goes back to the default. The width is kept in this browser.
 */
export function DocumentDivider({ className, onResize, onDragging }: {
  className: string;
  onResize: (width: number | null) => void;
  /** While dragged, the document's frame must not take the pointer. */
  onDragging: (dragging: boolean) => void;
}) {
  const drag = useRef<{ right: number; max: number; width: number | null } | null>(null);
  const end = () => {
    if (!drag.current) return;
    if (drag.current.width !== null) store(drag.current.width);
    drag.current = null;
    onDragging(false);
  };

  return (
    <div className={className} role="separator" aria-orientation="vertical" aria-label="Width of the document" tabIndex={0}
      title="Drag to resize, double-click to reset"
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { ...bounds(event.currentTarget), width: null };
        onDragging(true);
      }}
      onPointerMove={(event) => {
        const current = drag.current;
        if (!current) return;
        current.width = clamp(current.right - event.clientX, current.max);
        onResize(current.width);
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
      onDoubleClick={() => {
        onResize(null);
        store(null);
      }}
      onKeyDown={(event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        const { width, max } = bounds(event.currentTarget);
        const next = clamp(width + (event.key === "ArrowLeft" ? STEP : -STEP), max);
        onResize(next);
        store(next);
      }}
    />
  );
}
