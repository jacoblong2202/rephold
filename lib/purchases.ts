import type { Billing } from "./onboarding";

/**
 * Off while there is no payment provider: choosing a price lets the person in without
 * charging or recording anything. RevenueCat goes in `purchase`, and nothing else on the
 * paywall has to change.
 */
export const PAYMENTS_LIVE = false;

/** Buys a membership. True once it is paid for, false if the person backed out. */
export async function purchase(billing: Billing): Promise<boolean> {
  // Fails closed: switching payments on without a checkout must not hand the app out.
  if (PAYMENTS_LIVE) throw new Error(`No checkout is connected for the ${billing} plan`);
  return true;
}

/**
 * Brings back a membership already paid for with this Apple Account, on a new phone or
 * after a reinstall. True if one was found. Apple requires the paywall to offer it.
 */
export async function restore(): Promise<boolean> {
  if (PAYMENTS_LIVE) throw new Error("No checkout is connected to restore from");
  return false;
}

const MONTHLY = 9.99;
const YEARLY = 69.99;
const pounds = (n: number) => `£${Number.isInteger(n) ? n : n.toFixed(2)}`;

/** What the yearly plan takes in one go. */
export const YEARLY_PRICE = pounds(YEARLY);

export const SAVING = Math.round((1 - YEARLY / (MONTHLY * 12)) * 100);

/**
 * Both plans are priced by the month so they can be compared at a glance. `detail` says how
 * the money is actually taken, and for yearly it carries the full amount charged.
 */
export const PLANS: Record<Billing, { label: string; price: string; per: string; detail: string }> = {
  yearly: {
    label: "Start yearly",
    price: pounds(YEARLY / 12),
    per: "a month",
    detail: `Billed annually, ${YEARLY_PRICE}`,
  },
  monthly: {
    label: "Start monthly",
    price: pounds(MONTHLY),
    per: "a month",
    detail: "Billed monthly",
  },
};
