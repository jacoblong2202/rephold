import { ChevronLeft, CloudOff } from "@/components/ui/icons";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Button, IconButton } from "./Button";

/** Page padding. `tabbed` leaves room for the floating tab bar. */
export function Screen({
  children,
  tabbed = true,
  className,
}: {
  children: ReactNode;
  tabbed?: boolean;
  className?: string;
}) {
  return (
    <main
      className={cn(
        "enter safe-top flex min-h-dvh flex-col gap-3 px-6",
        tabbed
          ? "pb-[calc(var(--float-bottom)+116px)]"
          : "pb-[calc(env(safe-area-inset-bottom)+32px)]",
        className,
      )}
    >
      {children}
    </main>
  );
}

export function PageHeader({
  title,
  eyebrow,
  trailing,
}: {
  title: string;
  eyebrow?: string;
  trailing?: ReactNode;
}) {
  return (
    <header className="flex min-h-11 items-center justify-between gap-3 pb-2 pt-2">
      <div className="min-w-0">
        {eyebrow ? <p className="text-callout font-medium text-ink-2">{eyebrow}</p> : null}
        <h1 className="truncate text-title1 font-bold tracking-[-0.035em]">{title}</h1>
      </div>
      {trailing ? <div className="flex shrink-0 items-center gap-2.5">{trailing}</div> : null}
    </header>
  );
}

/** Header for pages reached from a tab: back button, title, optional action. */
export function SubHeader({
  title,
  backHref,
  trailing,
}: {
  title: string;
  backHref: string;
  trailing?: ReactNode;
}) {
  return (
    <header className="flex items-center gap-3 pb-2 pt-1">
      <IconButton label="Back" href={backHref}>
        <ChevronLeft className="size-6" aria-hidden="true" />
      </IconButton>
      <h1 className="min-w-0 flex-1 truncate text-headline font-semibold tracking-[-0.02em]">{title}</h1>
      {trailing}
    </header>
  );
}

export function SectionLabel({ children, trailing }: { children: ReactNode; trailing?: ReactNode }) {
  return (
    <div className="flex items-center justify-between px-1 pt-3">
      <h2 className="text-headline font-semibold">{children}</h2>
      {trailing}
    </div>
  );
}

export function Card({
  children,
  className,
  as: Tag = "section",
}: {
  children: ReactNode;
  className?: string;
  as?: "section" | "div" | "li" | "article";
}) {
  return <Tag className={cn("material p-4", className)}>{children}</Tag>;
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("skeleton", className)} />;
}

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon?: ReactNode;
  title: string;
  body?: string;
  action?: ReactNode;
}) {
  return (
    <div className="material flex flex-col items-center gap-3 px-6 py-9 text-center">
      {icon ? (
        <div className="grid size-14 place-items-center rounded-full bg-fill text-ink-2">{icon}</div>
      ) : null}
      <div className="space-y-1">
        <p className="text-headline font-semibold">{title}</p>
        {body ? <p className="text-callout text-ink-2">{body}</p> : null}
      </div>
      {action ? <div className="pt-1">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  title = "Couldn't load this",
  body = "Check your connection and try again.",
  onRetry,
}: {
  title?: string;
  body?: string;
  onRetry?: () => void;
}) {
  return (
    <div role="alert" className="material flex flex-col items-center gap-3 px-6 py-9 text-center">
      <div className="grid size-14 place-items-center rounded-full bg-fill text-ink-2">
        <CloudOff className="size-6" aria-hidden="true" />
      </div>
      <div className="space-y-1">
        <p className="text-headline font-semibold">{title}</p>
        <p className="text-callout text-ink-2">{body}</p>
      </div>
      {onRetry ? (
        <Button onClick={onRetry} size="sm">
          Try again
        </Button>
      ) : null}
    </div>
  );
}
