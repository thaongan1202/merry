import { useMemo } from "react";

interface ArcTimelineProps {
  years: number[];
  activeIndex: number;
  onSelectIndex: (idx: number) => void;
}

/**
 * Curved starry arc timeline inspired by classic snow-globe advent stories.
 * Renders a delicate luminous curve with clickable year star dots and a
 * sparkling snowflake indicator synced with the active historical year.
 */
export default function ArcTimeline({
  years,
  activeIndex,
  onSelectIndex,
}: ArcTimelineProps) {
  const width = 620;
  const height = 66;
  const startX = 36;
  const endX = width - 36;
  const endY = 18;
  const controlY = 64; // Curves gracefully downward like a smile / snow-globe base arc

  const points = useMemo(() => {
    const n = Math.max(1, years.length - 1);
    return years.map((yr, idx) => {
      const t = idx / n;
      // Quadratic Bézier point along curve
      const x =
        (1 - t) * (1 - t) * startX +
        2 * (1 - t) * t * (width / 2) +
        t * t * endX;
      const y =
        (1 - t) * (1 - t) * endY + 2 * (1 - t) * t * controlY + t * t * endY;
      return { year: yr, idx, t, x, y };
    });
  }, [years, startX, endX]);

  const active = points[Math.min(activeIndex, points.length - 1)];
  const fullPath = `M ${startX} ${endY} Q ${width / 2} ${controlY} ${endX} ${endY}`;

  // Partial illuminated progress curve up to activeIndex
  const activePath = useMemo(() => {
    if (!active || active.idx === 0) return "";
    const segs: string[] = [];
    for (let i = 0; i <= active.idx; i++) {
      const p = points[i];
      segs.push(`${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
    }
    return segs.join(" ");
  }, [active, points]);

  return (
    <div className="relative mx-auto w-full max-w-[640px] select-none">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible"
        role="group"
        aria-label="Historical Christmas year arc selector"
      >
        <defs>
          <filter id="mm-arc-glow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="2.6" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Faint base curve */}
        <path
          d={fullPath}
          fill="none"
          stroke="rgba(255, 244, 224, 0.24)"
          strokeWidth="1.2"
          strokeLinecap="round"
        />

        {/* Warm fairy-light illuminated progress curve */}
        {activePath && (
          <path
            d={activePath}
            fill="none"
            stroke="rgba(255, 232, 184, 0.85)"
            strokeWidth="1.8"
            strokeLinecap="round"
            filter="url(#mm-arc-glow)"
          />
        )}

        {/* Year tick nodes */}
        {points.map((pt) => {
          const isCurrent = pt.idx === activeIndex;
          const isPast = pt.idx < activeIndex;
          return (
            <g
              key={pt.year}
              className="cursor-pointer"
              role="button"
              tabIndex={0}
              aria-label={`Select December 25, ${pt.year}`}
              onClick={() => onSelectIndex(pt.idx)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectIndex(pt.idx);
                }
              }}
            >
              {/* Generous invisible hit circle */}
              <circle cx={pt.x} cy={pt.y} r={16} fill="transparent" />

              {isCurrent ? (
                <g
                  transform={`translate(${pt.x}, ${pt.y})`}
                  filter="url(#mm-arc-glow)"
                >
                  <circle
                    r={10}
                    fill="rgba(255, 232, 184, 0.16)"
                    stroke="rgba(255, 232, 184, 0.5)"
                    strokeWidth="0.8"
                  />
                  {/* Delicate 6-point snowflake indicator */}
                  <g stroke="#FFF6E5" strokeWidth="1.4" strokeLinecap="round">
                    <line x1="0" y1="-6.5" x2="0" y2="6.5" />
                    <line x1="-5.6" y1="-3.25" x2="5.6" y2="3.25" />
                    <line x1="5.6" y1="-3.25" x2="-5.6" y2="3.25" />
                  </g>
                </g>
              ) : (
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isPast ? 3.2 : 2.6}
                  fill={
                    isPast
                      ? "rgba(255, 232, 184, 0.85)"
                      : "rgba(255, 244, 224, 0.35)"
                  }
                />
              )}

              <text
                x={pt.x}
                y={pt.y + 21}
                textAnchor="middle"
                fontSize={isCurrent ? 11.5 : 9.5}
                fontWeight={isCurrent ? 700 : 500}
                fill={isCurrent ? "#FFE8B8" : "rgba(232, 226, 244, 0.72)"}
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                {pt.year}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
