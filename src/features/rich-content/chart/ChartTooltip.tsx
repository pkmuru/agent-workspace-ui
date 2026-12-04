import type { CSSProperties } from "react";
import classes from "./chart.module.css";
import { formatValue } from "./chartData";

export interface TooltipRow {
  key: string;
  name: string;
  color: string;
  value: number | null;
  /** Said after the value: a slice's share. */
  note?: string;
}

/**
 * What is under the pointer: the category, one row per series (a short stroke of its
 * colour, its name, then the value in full) and, for a stack, the total. The row of the
 * series the reader has picked out stands out from the others.
 */
export function ChartTooltip({ label, rows, total, picked }: {
  label?: string;
  rows: readonly TooltipRow[];
  total?: number;
  /** The key of the row to make stand out, if any. */
  picked?: string | null;
}) {
  return (
    <div className={classes.tooltip}>
      {label && <div className={classes.tooltipLabel}>{label}</div>}
      {rows.map((row) => (
        <div key={row.key} className={classes.tooltipRow} data-picked={(rows.length > 1 && picked === row.key) || undefined}>
          <span className={classes.tooltipKey} style={{ "--swatch": row.color } as CSSProperties} />
          <span className={classes.tooltipName}>{row.name}</span>
          <span className={classes.tooltipValue}>{row.value === null ? "–" : formatValue(row.value)}</span>
          {row.note && <span className={classes.tooltipNote}>{row.note}</span>}
        </div>
      ))}
      {total !== undefined && (
        <div className={`${classes.tooltipRow} ${classes.tooltipTotal}`}>
          <span className={classes.tooltipName}>Total</span>
          <span className={classes.tooltipValue}>{formatValue(total)}</span>
        </div>
      )}
    </div>
  );
}
