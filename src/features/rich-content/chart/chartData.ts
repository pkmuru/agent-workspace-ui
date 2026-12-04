import type { ChartBlock, Row } from "@/features/rich-content/blockSchema";
import { numberOf } from "@/features/rich-content/table/sortRows";

/**
 * Series colours, in a fixed order: a series keeps its colour whatever else is shown.
 * Checked for colour-blind separation on both surfaces (adjacent pairs); the lighter
 * four are below 3:1 on white, which is why a chart always has its "Show data" table.
 */
export const SERIES_COLORS = {
  light: ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"],
  dark: ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"],
} as const;

/** More series or slices than colours are not drawn in made-up colours. */
export const MAX_SERIES = SERIES_COLORS.light.length;

export interface ChartSeries {
  key: string;
  label: string;
}

/** A series or slice with the colour it is drawn in. */
export interface DrawnSeries extends ChartSeries {
  color: string;
}

export interface ChartPoint {
  [key: string]: string | number | null;
}

/** The series to draw (the first eight) and how many were left out. */
export function seriesOf(block: ChartBlock): { series: ChartSeries[]; dropped: number } {
  const series = block.series.slice(0, MAX_SERIES).map((s) => ({ key: s.key, label: s.label ?? s.key }));
  return { series, dropped: block.series.length - series.length };
}

/** The rows as the chart library wants them: the category as text, every series value a number or null. */
export function pointsOf(data: readonly Row[], x: string, series: readonly ChartSeries[]): ChartPoint[] {
  return data.map((row) => {
    const point: ChartPoint = { [x]: row[x] === null || row[x] === undefined ? "" : String(row[x]) };
    for (const s of series) point[s.key] = numberOf(row[s.key]);
    return point;
  });
}

/**
 * The largest distance from zero the value axis has to reach: the largest value, or for
 * stacked series the largest sum of a row's values on one side of zero.
 */
export function peakOf(points: readonly ChartPoint[], series: readonly ChartSeries[], stacked: boolean): number {
  let peak = 0;
  for (const point of points) {
    let above = 0;
    let below = 0;
    for (const s of series) {
      const value = point[s.key];
      if (typeof value !== "number") continue;
      if (!stacked) peak = Math.max(peak, Math.abs(value));
      else if (value > 0) above += value;
      else below -= value;
    }
    peak = Math.max(peak, above, below);
  }
  return peak;
}

export const formatValue = (value: number) => value.toLocaleString();

/** A part of a whole as a percentage: whole numbers from 10%, one decimal below, so a small part is not said as "0%". */
export function formatShare(value: number, total: number): string {
  if (!(total > 0) || !(value > 0)) return "0%";
  const percent = (value / total) * 100;
  if (percent >= 9.95) return `${Math.round(percent)}%`;
  return percent < 0.05 ? "<0.1%" : `${percent.toFixed(1)}%`;
}

const compact = new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 });

/** How the value axis writes its ticks: in full, or short (10K, 1.5M) on an axis that reaches 10,000. One style per axis. */
export function tickFormatOf(peak: number): (value: number) => string {
  return peak >= 10_000 ? (value) => compact.format(value) : formatValue;
}

export interface Slice {
  name: string;
  value: number;
}

/**
 * The slices of a pie or donut: one per row, from the first series. Only values above
 * zero can be a share; beyond eight slices the smallest are added up as "Other".
 */
export function slicesOf(data: readonly Row[], x: string, valueKey: string): Slice[] {
  const slices = data
    .map((row) => ({ name: String(row[x] ?? ""), value: numberOf(row[valueKey]) ?? 0 }))
    .filter((slice) => slice.value > 0);
  if (slices.length <= MAX_SERIES) return slices;
  const bySize = [...slices].sort((a, b) => b.value - a.value);
  const kept = new Set(bySize.slice(0, MAX_SERIES - 1));
  const other = bySize.slice(MAX_SERIES - 1).reduce((sum, slice) => sum + slice.value, 0);
  return [...slices.filter((slice) => kept.has(slice)), { name: "Other", value: other }];
}
