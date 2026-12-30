import type { NextRequest } from "next/server";
import { updateSession } from "@/utils/supabase/middleware";

// Next.js 16 renamed the root `middleware.ts` convention to `proxy.ts`.
export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    {
      // Everything except Next internals, the PWA files static images, the onboarding clips and the 3D demos.
      source:
        "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|offline.html|icons/|demos/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|mp4)$).*)",
      // Background prefetches of the static page shells skip the session check.
      // The shells hold no user data; every row is fetched client-side under RLS.
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
