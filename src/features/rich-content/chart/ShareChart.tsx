import { type CSSProperties, useMemo, useState } from "react";
import { Pie, PieChart, type PieSectorShapeProps, Sector, Tooltip } from "recharts";
import classes from "./chart.module.css";
import { type Slice, formatValue, tickFormatOf } from "./chartData";
import { ChartTooltip } from "./ChartTooltip";

export interface DrawnSlice extends Slice {
  color: string;
}

const SIZE = 220;
/** The slice under the pointer comes forward (it is scaled up), so the circle leaves it room. */
const RADIUS = SIZE / 2 - 8;
const HOLE = RADIUS - 30;

function SliceTooltip({ slice, share }: { slice: DrawnSlice | undefined; share: string }) {
  if (!slice) return null;
  return <ChartTooltip rows={[{ key: slice.name, name: slice.name, color: slice.color, value: slice.value, note: share }]} />;
}

/**
 * The shares of a whole: a pie or a donut beside the list of its slices (name, value and
 * share, so nothing is read from colour or hover alone). Pointing at a slice or at its
 * row makes that slice stand out; a donut says it in its hole, a pie in a tooltip.
 */
export function ShareChart({ slices, donut }: { slices: readonly DrawnSlice[]; donut: boolean }) {
  const [active, setActive] = useState<number | null>(null);
  const total = useMemo(() => slices.reduce((sum, slice) => sum + slice.value, 0), [slices]);
  const data = useMemo(() => slices.map((slice) => ({ name: slice.name, value: slice.value, fill: slice.color })), [slices]);
  const shareOf = (value: number) => `${total > 0 ? Math.round((value / total) * 100) : 0}%`;
  const shown = active === null ? undefined : slices[active];

  return (
    <div className={classes.share}>
      <div className={classes.pie} style={{ width: SIZE, height: SIZE }}>
        <PieChart width={SIZE} height={SIZE}>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            innerRadius={donut ? HOLE : 0}
            outerRadius={RADIUS}
            // From twelve o'clock, clockwise: the order of the list beside it.
            startAngle={90}
            endAngle={-270}
            cornerRadius={donut ? 3 : 0}
            stroke="var(--chart-surface)"
            strokeWidth={2}
            animationDuration={600}
            onMouseEnter={(_, index) => setActive(index)}
            onMouseLeave={() => setActive(null)}
            shape={(sector: PieSectorShapeProps) => (
              <Sector
                cx={sector.cx}
                cy={sector.cy}
                innerRadius={sector.innerRadius}
                outerRadius={sector.outerRadius}
                startAngle={sector.startAngle}
                endAngle={sector.endAngle}
                cornerRadius={sector.cornerRadius}
                fill={sector.fill}
                fillOpacity={active !== null && sector.index !== active ? 0.35 : 1}
                stroke={sector.stroke}
                strokeWidth={sector.strokeWidth}
                className={classes.slice}
                data-active={sector.index === active || undefined}
                style={{ transformOrigin: `${sector.cx}px ${sector.cy}px` }}
              />
            )}
          />
          {!donut && (
            <Tooltip
              animationDuration={120}
              wrapperStyle={{ zIndex: 10, outline: "none" }}
              // An element, not a function: Recharts would mount a function anew at every render.
              content={<SliceTooltip slice={shown} share={shown ? shareOf(shown.value) : ""} />}
            />
          )}
        </PieChart>
        {donut && (
          <div className={classes.center}>
            <span className={classes.centerValue}>{shown ? shareOf(shown.value) : tickFormatOf(total)(total)}</span>
            <span className={classes.centerLabel}>{shown ? shown.name : "Total"}</span>
          </div>
        )}
      </div>
      <div className={classes.slices} onMouseLeave={() => setActive(null)}>
        {slices.map((slice, at) => (
          <div
            key={slice.name}
            className={classes.sliceRow}
            data-active={active === at || undefined}
            data-dim={(active !== null && active !== at) || undefined}
            onMouseEnter={() => setActive(at)}
          >
            <span className={classes.swatch} style={{ "--swatch": slice.color } as CSSProperties} />
            <span className={classes.sliceName}>{slice.name}</span>
            <span className={classes.sliceValue}>{formatValue(slice.value)}</span>
            <span className={classes.slicePercent}>{shareOf(slice.value)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
