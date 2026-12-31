/** A small line of where something has been heading, with a dot on the latest point. Nothing with fewer than two. */
export function Sparkline({
  values,
  width = 52,
  height = 28,
  color = "rgb(244 246 248 / 0.56)",
  dot = "var(--color-accent)",
}: {
  /** Oldest first. Only the last ten are drawn. */
  values: number[];
  width?: number;
  height?: number;
  color?: string;
  dot?: string;
}) {
  const pad = 4;
  const shown = values.slice(-10);
  if (shown.length < 2) return null;
  const min = Math.min(...shown);
  const max = Math.max(...shown);
  const xy = shown.map((v, i) => [
    pad + (i / (shown.length - 1)) * (width - pad * 2),
    max === min ? height / 2 : height - pad - ((v - min) / (max - min)) * (height - pad * 2),
  ]);
  const [endX, endY] = xy[xy.length - 1];
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="shrink-0" aria-hidden="true">
      <polyline
        points={xy.map((p) => p.map((n) => n.toFixed(1)).join(",")).join(" ")}
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <circle cx={endX} cy={endY} r={3.5} fill={dot} stroke="var(--color-sheet)" strokeWidth={2} />
    </svg>
  );
}
