import { cn } from "@/lib/cn";

/** The mark: a held ring with a tick. Same shape as the app icon. */
export function LogoMark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <circle cx="24" cy="24" r="17" stroke="rgb(255 255 255 / 0.14)" strokeWidth="6" />
      <path
        d="M24 7a17 17 0 1 1-14.7 8.5"
        stroke="var(--color-accent)"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <path
        d="M17 24.5l5 5 9.5-10.5"
        stroke="var(--color-ink)"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <LogoMark />
      <span className="text-title2 font-bold tracking-tight">RepHold</span>
    </div>
  );
}
