import { ImageResponse } from "next/og";

export const alt = "RepHold. Track every rep. Hold your streak.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** The picture a link to RepHold carries when it is shared: the mark, the name and the line. */
export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "0 96px",
          color: "#f4f6f8",
          background: "radial-gradient(900px 620px at 88% 0%, #7a3a22 0%, #2a1712 42%, #0a0a0b 78%)",
          backgroundColor: "#0a0a0b",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
          <svg width="92" height="92" viewBox="0 0 48 48" fill="none">
            <circle cx="24" cy="24" r="17" stroke="rgba(255,255,255,0.16)" strokeWidth="6" />
            <path d="M24 7a17 17 0 1 1-14.7 8.5" stroke="#f2f1ec" strokeWidth="6" strokeLinecap="round" />
            <path d="M17 24.5l5 5 9.5-10.5" stroke="#f4f6f8" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div style={{ fontSize: 56, fontWeight: 700, letterSpacing: -1.5 }}>RepHold</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 56, fontSize: 104, fontWeight: 700, letterSpacing: -4, lineHeight: 1.02 }}>
          <div>Track every rep.</div>
          <div style={{ color: "rgba(244,246,248,0.56)" }}>Hold your streak.</div>
        </div>
        <div style={{ marginTop: 44, fontSize: 34, color: "rgba(244,246,248,0.72)" }}>
          Training, food and body weight on one screen.
        </div>
      </div>
    ),
    size,
  );
}
