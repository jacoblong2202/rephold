import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "fill" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

const base =
  "pressable inline-flex select-none items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap disabled:opacity-50 disabled:pointer-events-none";

const variants: Record<Variant, string> = {
  // The one accent-filled action on a screen.
  primary:
    "bg-cta text-on-cta tracking-[-0.01em] shadow-[0_10px_36px_color-mix(in_oklab,var(--color-cta)_13%,transparent)]",
  fill: "round text-ink",
  ghost: "text-ink-2 hover:text-ink",
  danger: "bg-fill text-danger border border-line",
};

const sizes: Record<Size, string> = {
  sm: "min-h-11 px-4 text-callout",
  md: "min-h-[52px] px-6 text-body",
  lg: "min-h-[58px] px-7 text-body",
};

type Props = {
  variant?: Variant;
  size?: Size;
  href?: string;
  loading?: boolean;
  children: ReactNode;
} & ButtonHTMLAttributes<HTMLButtonElement>;

export function Button({
  variant = "fill",
  size = "md",
  href,
  loading,
  className,
  children,
  disabled,
  ...rest
}: Props) {
  const classes = cn(base, variants[variant], sizes[size], className);
  if (href) {
    return (
      <Link href={href} className={classes}>
        {children}
      </Link>
    );
  }
  return (
    <button
      type="button"
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <Spinner /> : null}
      {children}
    </button>
  );
}

type IconButtonProps = {
  label: string;
  href?: string;
  glass?: boolean;
  children: ReactNode;
} & ButtonHTMLAttributes<HTMLButtonElement>;

/** 44px round icon control. `glass` is for buttons that float over content. */
export function IconButton({ label, href, glass, className, children, ...rest }: IconButtonProps) {
  const classes = cn(
    "pressable grid size-11 shrink-0 place-items-center rounded-full text-ink",
    glass ? "glass" : "round",
    className,
  );
  if (href) {
    return (
      <Link href={href} aria-label={label} className={classes}>
        {children}
      </Link>
    );
  }
  return (
    <button type="button" aria-label={label} className={classes} {...rest}>
      {children}
    </button>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-block size-4 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-none",
        className,
      )}
    />
  );
}
