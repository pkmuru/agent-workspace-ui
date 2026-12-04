import { useId, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  type BarShapeProps,
  BarStack,
  CartesianGrid,
  Line,
  LineChart,
  type MouseHandlerDataParam,
  Rectangle,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import classes from "./chart.module.css";
import { type ChartPoint, type DrawnSeries, peakOf, tickFormatOf } from "./chartData";
import { ChartTooltip } from "./ChartTooltip";

export type CartesianKind = "bar" | "line" | "area";

const SURFACE = "var(--chart-surface)";
const AXIS = "var(--chart-axis)";
const TICK = { fontSize: 12, fill: "var(--chart-ink)" };
const DRAW_MS = 500;
/** Up to this many points each has its marker; beyond that the line alone reads better. */
const MAX_MARKERS = 12;
/** A series the reader is not pointing at steps back this far. */
const DIM = 0.2;
/** The bars of the categories the pointer is not over step back this far. */
const ASIDE = 0.4;
/** The line of surface between the segments of a stack. */
const GAP = 2;
/** How near a line the pointer has to be to pick it out: the line is 2px, its target this wide. */
const REACH = 18;

/** Which series is the foot of the stack at each point: the first with a value there. The others leave a gap under them. */
function footOf(points: readonly ChartPoint[], series: readonly DrawnSeries[]): (string | undefined)[] {
  return points.map((point) => series.find((s) => Number(point[s.key]) !== 0 && point[s.key] !== null)?.key);
}

/** A segment of a stack, shortened at its base (not at its data end: `y` is that end, and the height is below zero for a value below zero). */
function segmentHeight(height: number): number {
  const size = Math.abs(height);
  return Math.sign(height) * Math.max(size - GAP, Math.min(size, 1));
}

/** The tooltip of the category under the pointer. Recharts adds `active`, `payload` (the point) and `label` (the category). */
function PointTooltip({ active, payload, label, series, stack, picked }: {
  active?: boolean;
  payload?: readonly { payload?: unknown }[];
  label?: string | number;
  series: readonly DrawnSeries[];
  stack: boolean;
  picked: string | null;
}) {
  const point = payload?.[0]?.payload as ChartPoint | undefined;
  if (!active || !point) return null;
  const values = series.map((s) => {
    const value = point[s.key];
    return typeof value === "number" ? value : null;
  });
  const total = values.reduce<number>((sum, value) => sum + (value ?? 0), 0);
  const whole = stack && series.length > 1;
  // A part of a whole is also said as its share (not when a value below zero makes the whole something else).
  const shares = whole && total > 0 && values.every((value) => (value ?? 0) >= 0);
  const rows = series.map((s, at) => {
    const value = values[at];
    return { key: s.key, name: s.label, color: s.color, value, note: shares && value !== null ? `${Math.round((value / total) * 100)}%` : undefined };
  });
  return <ChartTooltip label={label === undefined ? undefined : String(label)} rows={rows} total={whole ? total : undefined} picked={picked} />;
}

/**
 * Bars, lines or areas over the categories of `x`. The pointer picks a category: its bars
 * stand out from the others (a line or area gets a hairline and a marker per series), its
 * label on the axis darkens and one tooltip gives every series there. Pointing at a line
 * or an area also picks out that series (`onFocus`), as the legend does.
 */
export function CartesianChart({ kind, stacked, height, x, points, series, focus, onFocus }: {
  kind: CartesianKind;
  /** Bars and areas only: lines are never stacked. */
  stacked: boolean;
  height: number;
  x: string;
  points: ChartPoint[];
  /** The series to draw, each in its own colour. */
  series: readonly DrawnSeries[];
  /** The series that stands out (picked in the legend or in the chart), if any. */
  focus: string | null;
  onFocus: (key: string | null) => void;
}) {
  const gradient = useId().replace(/[^a-zA-Z0-9]/g, "");
  /** The category under the pointer (its place in `points`). */
  const [active, setActive] = useState<number | null>(null);
  /** The bar under the pointer: said in the tooltip, but the bars beside it stay as they are, to compare. */
  const [bar, setBar] = useState<string | null>(null);
  const stack = stacked && kind !== "line";
  const formatTick = useMemo(() => tickFormatOf(peakOf(points, series, stack)), [points, series, stack]);
  const below = useMemo(
    () => points.some((point) => series.some((s) => Number(point[s.key]) < 0)),
    [points, series],
  );
  const foot = useMemo(() => (stack && kind === "bar" ? footOf(points, series) : []), [stack, kind, points, series]);
  const markers = points.length <= MAX_MARKERS;
  const dimmed = (key: string) => focus !== null && focus !== key;

  const track = (state: MouseHandlerDataParam) => {
    const at = state.isTooltipActive && state.activeTooltipIndex != null ? Number(state.activeTooltipIndex) : null;
    setActive(at === null || Number.isNaN(at) ? null : at);
  };
  const leave = () => {
    setActive(null);
    setBar(null);
    onFocus(null);
  };

  const marks = series.flatMap((s, at) => {
    const dim = dimmed(s.key);
    const picked = focus === s.key;
    const dot = markers ? { r: 4, fill: s.color, fillOpacity: dim ? DIM : 1, stroke: SURFACE, strokeWidth: 2 } : false;
    // The marker of the category under the pointer: the dot, in a halo of its colour.
    const activeDot = ({ cx, cy }: { cx?: number; cy?: number }) => (
      <g className={classes.activeDot}>
        <circle cx={cx} cy={cy} r={11} fill={s.color} fillOpacity={dim ? 0 : 0.18} />
        <circle cx={cx} cy={cy} r={5} fill={s.color} fillOpacity={dim ? 0.4 : 1} stroke={SURFACE} strokeWidth={2} />
      </g>
    );
    const common = { dataKey: s.key, name: s.label, animationDuration: DRAW_MS };
    const pick = { onMouseEnter: () => onFocus(s.key), onMouseLeave: () => onFocus(null) };
    // A line is too thin to point at: a wide, unseen stroke along it takes the pointer.
    const reach = (
      <Line
        key={`${s.key}:reach`}
        dataKey={s.key}
        type="monotone"
        stroke="transparent"
        strokeWidth={REACH}
        dot={false}
        activeDot={false}
        isAnimationActive={false}
        legendType="none"
        tooltipType="none"
        connectNulls
        style={{ pointerEvents: "stroke" }}
        {...pick}
      />
    );

    if (kind === "bar") {
      return [
        <Bar
          key={s.key}
          {...common}
          fill={s.color}
          maxBarSize={stack ? 32 : 24}
          onMouseEnter={() => setBar(s.key)}
          onMouseLeave={() => setBar(null)}
          shape={(rect: BarShapeProps) => {
            const index = rect.originalDataIndex ?? rect.index;
            return (
              <Rectangle
                x={rect.x}
                y={rect.y}
                width={rect.width}
                // A stack is rounded once, as one bar (BarStack); its segments are parted by a gap, not an outline.
                height={stack && foot[index] !== s.key ? segmentHeight(rect.height) : rect.height}
                radius={stack ? undefined : [4, 4, 0, 0]}
                fill={s.color}
                fillOpacity={dim ? DIM : active !== null && index !== active ? ASIDE : 1}
              />
            );
          }}
        />,
      ];
    }
    if (kind === "line") {
      return [
        <Line
          key={s.key}
          {...common}
          type="monotone"
          stroke={s.color}
          strokeWidth={picked ? 3 : 2}
          strokeOpacity={dim ? DIM : 1}
          dot={dot}
          activeDot={activeDot}
          connectNulls
        />,
        reach,
      ];
    }
    return [
      <Area
        key={s.key}
        {...common}
        type="monotone"
        stackId={stack ? "stack" : undefined}
        stroke={s.color}
        strokeWidth={picked ? 3 : 2}
        strokeOpacity={dim ? DIM : 1}
        // Alone, an area fades out towards the axis; in a stack each layer is an even wash.
        fill={stack ? s.color : `url(#${gradient}-${at})`}
        fillOpacity={dim ? 0.05 : stack ? (picked ? 0.36 : 0.22) : 1}
        dot={stack ? false : dot}
        activeDot={activeDot}
        connectNulls
        // The layers of a stack do not overlap, so each is its own target; overlapping areas are picked by their line.
        {...(stack ? pick : undefined)}
      />,
      ...(stack ? [] : [reach]),
    ];
  });

  const Chart = kind === "bar" ? BarChart : kind === "line" ? LineChart : AreaChart;
  const edge = kind === "bar" ? 0 : 10;

  return (
    <Chart
      responsive
      data={points}
      style={{ width: "100%", height }}
      margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
      stackOffset={stack ? "sign" : undefined}
      barGap={2}
      barCategoryGap="22%"
      onMouseMove={track}
      onMouseLeave={leave}
    >
      {kind === "area" && !stack && (
        <defs>
          {series.map((s, at) => (
            <linearGradient key={s.key} id={`${gradient}-${at}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={s.color} stopOpacity={0.3} />
              <stop offset="100%" stopColor={s.color} stopOpacity={0.02} />
            </linearGradient>
          ))}
        </defs>
      )}
      <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
      <XAxis
        dataKey={x}
        // The label of the category under the pointer darkens: where the pointer is, said on the axis too.
        tick={({ x: left, y: top, textAnchor, payload }) => (
          <text
            x={left}
            y={top}
            dy="0.71em"
            textAnchor={textAnchor}
            fontSize={12}
            className={classes.tick}
            data-active={payload.index === active || undefined}
          >
            {payload.value}
          </text>
        )}
        tickLine={false}
        tickMargin={8}
        minTickGap={12}
        interval="preserveStartEnd"
        axisLine={below ? false : { stroke: AXIS }}
        padding={{ left: edge, right: edge }}
      />
      <YAxis
        width="auto"
        tick={TICK}
        tickLine={false}
        axisLine={false}
        tickMargin={6}
        tickFormatter={formatTick}
        // Bars and areas are measured from zero; a line shows change, so its axis may start near the data.
        domain={kind === "line" ? ["auto", "auto"] : undefined}
      />
      {below && <ReferenceLine y={0} stroke={AXIS} />}
      <Tooltip
        cursor={kind === "bar" ? { fill: "var(--chart-cursor)", stroke: "none", radius: 6 } : { stroke: AXIS, strokeWidth: 1 }}
        animationDuration={140}
        animationEasing="ease-out"
        offset={16}
        wrapperStyle={{ zIndex: 10, outline: "none" }}
        // An element, not a function: Recharts would mount a function anew at every render, and the tooltip would flicker.
        content={<PointTooltip series={series} stack={stack} picked={focus ?? bar} />}
      />
      {kind === "bar" && stack ? <BarStack radius={[4, 4, 0, 0]}>{marks}</BarStack> : marks}
    </Chart>
  );
}
