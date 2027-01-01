import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// The date helpers work on the local calendar, so the tests pin a zone with daylight saving.
process.env.TZ = "Europe/London";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL(".", import.meta.url)).replace(/\/$/, "") },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    env: { TZ: "Europe/London" },
    unstubGlobals: true,
    restoreMocks: true,
  },
});
