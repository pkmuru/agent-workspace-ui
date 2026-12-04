import { UnstyledButton } from "@mantine/core";
import type { CSSProperties } from "react";
import classes from "./chart.module.css";
import type { DrawnSeries } from "./chartData";

/**
 * The series by name. Pointing at one (or focusing it) makes it stand out in the chart;
 * a click takes it out of the chart or puts it back.
 */
export function ChartLegend({ series, shape, hidden, focus, onFocus, onToggle }: {
  series: readonly DrawnSeries[];
  /** The mark the swatch mirrors: a stroke for lines, a block for bars and areas. */
  shape: "line" | "block";
  hidden: ReadonlySet<string>;
  focus: string | null;
  onFocus: (key: string | null) => void;
  onToggle: (key: string) => void;
}) {
  return (
    <div className={classes.legend} onMouseLeave={() => onFocus(null)}>
      {series.map((s) => {
        const off = hidden.has(s.key);
        return (
          <UnstyledButton
            key={s.key}
            className={classes.legendItem}
            data-off={off || undefined}
            data-dim={(focus !== null && focus !== s.key) || undefined}
            aria-pressed={!off}
            title={off ? `Show ${s.label}` : `Hide ${s.label}`}
            onClick={() => onToggle(s.key)}
            onMouseEnter={() => onFocus(off ? null : s.key)}
            onFocus={() => onFocus(off ? null : s.key)}
            onBlur={() => onFocus(null)}
          >
            <span className={classes.swatch} data-shape={shape} style={{ "--swatch": s.color } as CSSProperties} />
            {s.label}
          </UnstyledButton>
        );
      })}
    </div>
  );
}
