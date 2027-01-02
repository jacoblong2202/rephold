import { cn } from "@/lib/cn";
import { routePath, type Point } from "@/lib/run";

const W = 358;

/**
 * The line a run followed, drawn north up on squared paper. It is the shape of the run, not
 * a street map: nothing about where it was leaves the phone to fetch one.
 */
export function RouteMap({
  points,
  height = 200,
  live = false,
  className,
  children,
}: {
  points: Point[];
  height?: number;
  /** The run is still going: the end of the line pulses. */
  live?: boolean;
  className?: string;
  /** Said in the middle when there is no line yet. */
  children?: React.ReactNode;
}) {
  const path = routePath(points, W, height);
  return (
    <div className={cn("run-map", className)} style={{ height }}>
      {path ? (
        <svg viewBox={`0 0 ${W} ${height}`} className="absolute inset-0 size-full" role="img" aria-label="The route of this run">
          <path d={path.d} fill="none" stroke="var(--color-run)" strokeOpacity="0.22" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" />
          <path d={path.d} fill="none" stroke="var(--color-run)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx={path.start[0]} cy={path.start[1]} r="5" fill="var(--color-base)" stroke="var(--color-ink)" strokeWidth="2.5" />
          {live ? <circle cx={path.end[0]} cy={path.end[1]} r="7" fill="var(--color-run)" className="live-dot [transform-box:fill-box] [transform-origin:center]" /> : null}
          <circle cx={path.end[0]} cy={path.end[1]} r="6.5" fill="var(--color-run)" stroke="var(--color-ink)" strokeWidth="2.5" />
        </svg>
      ) : (
        <div className="absolute inset-0 grid place-items-center px-6 text-center text-callout text-ink-2">{children}</div>
      )}
    </div>
  );
}
