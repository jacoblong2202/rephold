import type { Struggle } from "./onboarding";

export type Testimonial = {
  quote: string;
  name: string;
  detail: string;
  /** What used to stop them. Someone who gave the same answer in onboarding sees this one first. */
  solves: Struggle;
  /** True only for words a real customer wrote and agreed to share. */
  real: boolean;
};

/**
 * Stand-ins that show the layout and the kind of quote to collect. Nobody said these.
 * The paywall marks them "Example" and drops them once PAYMENTS_LIVE is on, so an
 * invented review can never be shown to someone who is paying. Swap in real ones and
 * set `real: true`.
 */
export const TESTIMONIALS: Testimonial[] = [
  {
    quote: "I'd quit by week three every time. This is month four and I'm still going.",
    name: "Tom",
    detail: "29, building muscle",
    solves: "fade",
    real: false,
  },
  {
    quote: "I missed a Tuesday and, for once, didn't bin the whole week. I just carried on.",
    name: "Priya",
    detail: "34, getting fit",
    solves: "slip",
    real: false,
  },
  {
    quote: "Last week's weight is right there next to every set. I can see I'm getting stronger.",
    name: "Callum",
    detail: "26, getting stronger",
    solves: "progress",
    real: false,
  },
  {
    quote: "I take a photo of my dinner and I'm done. No more starting again on Monday.",
    name: "Beth",
    detail: "38, losing fat",
    solves: "food",
    real: false,
  },
  {
    quote: "Two kids and late shifts. I move the session, keep my streak and still get it done.",
    name: "Marcus",
    detail: "41, losing fat",
    solves: "busy",
    real: false,
  },
];
