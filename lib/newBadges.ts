import type { Badge } from "./badges";

/**
 * Badges are counted, not stored, so "just earned" means earned and not yet celebrated on
 * this phone. The ones already celebrated are kept here, per account.
 */
const KEY = "rephold.badges.seen.v1";
const keyFor = (userId: string) => `${KEY}.${userId}`;

const listeners = new Set<() => void>();
export const subscribeSeenBadges = (tell: () => void) => {
  listeners.add(tell);
  return () => {
    listeners.delete(tell);
  };
};

/** What is kept, as it is kept: the same string until it changes, for a screen to follow. */
export function rawSeenBadges(userId: string | undefined): string | null {
  if (!userId) return null;
  try {
    return localStorage.getItem(keyFor(userId));
  } catch {
    return null;
  }
}

/** The badges already celebrated, or null when this phone has never looked. */
export function parseSeenBadges(raw: string | null): string[] | null {
  try {
    const saved: unknown = JSON.parse(raw ?? "null");
    return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === "string") : null;
  } catch {
    return null;
  }
}

export function writeSeenBadges(userId: string, ids: string[]) {
  try {
    localStorage.setItem(keyFor(userId), JSON.stringify([...new Set(ids)]));
  } catch {
    // Storage full or blocked: the badge may be celebrated again, which is the lesser harm.
  }
  listeners.forEach((tell) => tell());
}

/**
 * The earned badges still to celebrate. The first look on a phone celebrates nothing: what
 * was earned before is old news, and a dozen in a row would be a wall, not a moment.
 */
export function newlyEarned(badges: Badge[], seen: string[] | null): Badge[] {
  if (seen === null) return [];
  const known = new Set(seen);
  return badges.filter((b) => b.earned && !known.has(b.id));
}
