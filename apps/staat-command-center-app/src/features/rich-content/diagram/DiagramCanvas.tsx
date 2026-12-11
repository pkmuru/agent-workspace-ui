import { ActionIcon, Tooltip } from "@mantine/core";
import { useElementSize, useMergedRef } from "@mantine/hooks";
import { IconFocusCentered, IconMinus, IconPlus } from "@tabler/icons-react";
import { type PointerEvent as ReactPointerEvent, useEffect, useMemo, useRef, useState } from "react";
import classes from "./diagram.module.css";
import { svgSize } from "./diagramImage";

interface View {
  /** The zoom: 1 is the size the diagram was drawn for. */
  k: number;
  x: number;
  y: number;
}

const MAX_ZOOM = 4;
const STEP = 1.3;

/**
 * A drawn diagram that can be moved and zoomed: drag to move, the buttons (or Ctrl + wheel,
 * or the wheel alone when `wheel` is set) to zoom, a double click to see all of it again.
 * It starts with the whole diagram in view, never larger than it was drawn (`grow` lets a
 * small one fill a large view).
 */
export function DiagramCanvas({ svg, maxHeight, fill = false, wheel = false, grow = 1 }: {
  /** Mermaid's own output, made under securityLevel "strict". */
  svg: string;
  /** The tallest the view gets when it sizes itself to the diagram. */
  maxHeight: number;
  /** Take the height of what it sits in, not the diagram's. */
  fill?: boolean;
  /** Zoom with the wheel alone. Off in the conversation, where the wheel scrolls the page. */
  wheel?: boolean;
  /** How far past its drawn size the diagram may start. */
  grow?: number;
}) {
  const { ref: sizeRef, width, height: measured } = useElementSize<HTMLDivElement>();
  const box = useRef<HTMLDivElement>(null);
  const ref = useMergedRef(sizeRef, box);
  const size = useMemo(() => svgSize(svg) ?? { width: 600, height: 400 }, [svg]);
  const [view, setView] = useState<View | null>(null);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ x: number; y: number; from: View } | null>(null);

  const height = fill ? measured : Math.min(maxHeight, size.height * Math.min(1, width > 0 ? width / size.width : 1));
  const fit = useMemo<View>(() => {
    const k = width > 0 && height > 0 ? Math.min(grow, width / size.width, height / size.height) : 1;
    return { k, x: (width - size.width * k) / 2, y: (height - size.height * k) / 2 };
  }, [width, height, size, grow]);
  const shown = view ?? fit;
  // The handlers below read the latest of these without being made anew.
  const latest = useRef({ shown, fit });
  latest.current = { shown, fit };

  // A new diagram starts in full view.
  useEffect(() => setView(null), [svg]);

  const zoomAt = (factor: number, x: number, y: number) => {
    const { shown: from, fit: whole } = latest.current;
    const k = Math.min(MAX_ZOOM, Math.max(whole.k * 0.5, from.k * factor));
    setView({ k, x: x - ((x - from.x) * k) / from.k, y: y - ((y - from.y) * k) / from.k });
  };
  const zoomCentre = (factor: number) => zoomAt(factor, width / 2, height / 2);

  // React's wheel listener is passive: it cannot stop the page from scrolling, so this one is added by hand.
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      if (!wheel && !event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const bounds = element.getBoundingClientRect();
      zoomAt(Math.exp(-event.deltaY * 0.0015), event.clientX - bounds.left, event.clientY - bounds.top);
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
    // zoomAt reads `latest`, so it need not be listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wheel]);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || (event.target as Element).closest("button")) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, y: event.clientY, from: latest.current.shown };
    setDragging(true);
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = drag.current;
    if (!start) return;
    setView({ k: start.from.k, x: start.from.x + event.clientX - start.x, y: start.from.y + event.clientY - start.y });
  };
  const endDrag = () => {
    drag.current = null;
    setDragging(false);
  };

  return (
    <div
      ref={ref}
      className={classes.canvas}
      style={{ height: fill ? "100%" : height }}
      data-dragging={dragging || undefined}
      data-testid="diagram"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onDoubleClick={() => setView(null)}
    >
      <div
        className={classes.sheet}
        style={{ width: size.width, transform: `translate(${shown.x}px, ${shown.y}px) scale(${shown.k})` }}
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      <div className={classes.controls}>
        <Tooltip label="Zoom out" withArrow>
          <ActionIcon variant="default" size="sm" aria-label="Zoom out" onClick={() => zoomCentre(1 / STEP)}>
            <IconMinus size={14} />
          </ActionIcon>
        </Tooltip>
        <Tooltip label="Zoom in" withArrow>
          <ActionIcon variant="default" size="sm" aria-label="Zoom in" onClick={() => zoomCentre(STEP)}>
            <IconPlus size={14} />
          </ActionIcon>
        </Tooltip>
        <Tooltip label="Show all of it" withArrow>
          <ActionIcon variant="default" size="sm" aria-label="Show all of it" onClick={() => setView(null)} disabled={view === null}>
            <IconFocusCentered size={14} />
          </ActionIcon>
        </Tooltip>
      </div>
    </div>
  );
}
