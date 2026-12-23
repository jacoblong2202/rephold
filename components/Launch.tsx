"use client";

import { useLaunch } from "@/lib/launch";

/** For pages with nothing to wait for: the splash leaves as soon as its mark has drawn. */
export function LaunchNow() {
  useLaunch(true);
  return null;
}
