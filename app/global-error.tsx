"use client";

import { useEffect } from "react";

/**
 * The last resort, for an error in the root layout itself. It replaces the whole document,
 * so it carries its own few styles rather than the app's stylesheet.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <html lang="en-GB">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "grid",
          placeItems: "center",
          background: "#0a0a0b",
          color: "#f4f6f8",
          fontFamily: "system-ui, -apple-system, sans-serif",
          textAlign: "center",
        }}
      >
        <title>Something went wrong · RepHold</title>
        <main style={{ padding: 24, maxWidth: 360 }}>
          <h1 style={{ fontSize: 24, margin: "0 0 8px" }}>Something went wrong</h1>
          <p style={{ margin: "0 0 24px", opacity: 0.72, lineHeight: 1.45 }}>
            RepHold hit a problem opening. What you&apos;ve logged is safe.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            style={{
              minHeight: 52,
              padding: "0 28px",
              borderRadius: 999,
              border: 0,
              background: "#f0f0ea",
              color: "#0b0b0c",
              fontSize: 17,
              fontWeight: 600,
            }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
