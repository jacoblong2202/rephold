import { useId } from "react";

/**
 * The app's own flame: an outer tongue shaded from gold down to vermilion with a pale core.
 * It marks a record and the streak. `lit={false}` draws it as a quiet outline, for nothing yet.
 */
export function FlameMark({ size = 20, lit = true, className }: { size?: number; lit?: boolean; className?: string }) {
  const id = useId();
  const outer =
    "M12.4 1.8c.5 3.3 2.4 5 4 7.1 1.6 2 2.8 4 2.8 6.4a7.2 7.2 0 0 1-14.4 0c0-2.2.9-4.1 2.3-5.6.3 1.4 1 2.4 2 2.9-.3-4.3.8-8.1 3.3-10.8z";
  const core = "M12.1 12.4c.3 1.6 1.4 2.4 2.1 3.4.5.7.8 1.4.8 2.2a3 3 0 0 1-6 0c0-2 1.8-3.2 3.1-5.6z";
  if (!lit) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path d={outer} stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}o`} x1="12" y1="2" x2="12" y2="22.5" gradientUnits="userSpaceOnUse">
          <stop stopColor="#ffd98a" />
          <stop offset="0.45" stopColor="#ff9a4d" />
          <stop offset="1" stopColor="#ff5a2e" />
        </linearGradient>
        <linearGradient id={`${id}c`} x1="12" y1="12" x2="12" y2="21" gradientUnits="userSpaceOnUse">
          <stop stopColor="#fff6dc" />
          <stop offset="1" stopColor="#ffd27a" />
        </linearGradient>
      </defs>
      <path d={outer} fill={`url(#${id}o)`} />
      <path d={core} fill={`url(#${id}c)`} />
    </svg>
  );
}
