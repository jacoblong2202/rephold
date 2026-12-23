import type { ReactNode } from "react";

/** Floating glass action bar, in the tab bar's place on pages without tabs. */
export function BottomBar({ children }: { children: ReactNode }) {
  return (
    <div
      data-bottom-bar=""
      className="pointer-events-none fixed inset-x-0 z-40 mx-auto w-full max-w-[430px] px-4"
      style={{ bottom: "var(--float-bottom)" }}
    >
      <div className="glass bar-in pointer-events-auto flex items-center gap-2 rounded-full p-1.5">{children}</div>
    </div>
  );
}
