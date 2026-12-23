import type { Metadata } from "next";
import Link from "next/link";
import { Contact } from "@/components/legal/Contact";
import { LegalPage, LegalSection } from "@/components/legal/LegalPage";
import { OPERATOR } from "@/lib/legal";
import { PLANS, YEARLY_PRICE } from "@/lib/purchases";

export const metadata: Metadata = { title: "Terms" };

export default function TermsPage() {
  return (
    <LegalPage title="Terms">
      <LegalSection title="The agreement">
        <p>
          These terms are between you and {OPERATOR}, which runs RepHold. By creating an account you agree to
          them. If you don&apos;t agree, please don&apos;t use the app.
        </p>
      </LegalSection>

      <LegalSection title="What RepHold is, and isn't">
        <p>
          RepHold helps you keep track of training, food, habits and weight. It is not medical advice, and it is
          not a substitute for a doctor, dietitian or qualified coach.
        </p>
        <ul>
          <li>
            Calorie and protein targets, weight forecasts and dates are estimates worked out from fixed rules
            and what you tell us. Your results will differ.
          </li>
          <li>Meal estimates from a photo or a description are a guide and can be wrong.</li>
          <li>
            Speak to a doctor before changing how you eat or train if you are pregnant, have a medical
            condition or a history of disordered eating, or are under 18.
          </li>
        </ul>
        <p>You train at your own risk and are responsible for exercising within your limits.</p>
      </LegalSection>

      <LegalSection title="Your account">
        <p>
          You must be 13 or older. Keep your sign-in details to yourself; you are responsible for what happens
          in your account. You can delete it at any time from Settings, which removes everything in it for good.
        </p>
      </LegalSection>

      <LegalSection title="Membership and payment">
        <ul>
          <li>
            RepHold is a paid membership: {PLANS.monthly.price} a month, or {YEARLY_PRICE} a year. The price
            shown in the app at the time you buy is the one that applies.
          </li>
          <li>
            Payment is taken through your Apple Account when you confirm the purchase. A membership renews
            automatically for the same period unless you cancel at least 24 hours before the current period
            ends.
          </li>
          <li>
            You can manage or cancel a membership in your iPhone&apos;s Settings, under your Apple Account,
            Subscriptions. Deleting your account or the app does not cancel it.
          </li>
          <li>
            Refunds are handled by Apple under its own policy. Nothing here affects rights you have under
            consumer law.
          </li>
          <li>If the price changes, you will be told in advance and can cancel before it applies.</li>
        </ul>
      </LegalSection>

      <LegalSection title="Fair use">
        <p>
          Don&apos;t misuse the app: no attempts to break in, overload it, copy it, or get around its limits,
          and no using it to send anything unlawful. Meal estimates have daily and monthly limits to keep the
          service running for everyone. We may suspend an account that breaks these rules.
        </p>
      </LegalSection>

      <LegalSection title="Your data">
        <p>
          What you log is yours. We use it only to run the app, as set out in the{" "}
          <Link href="/privacy">Privacy Policy</Link>.
        </p>
      </LegalSection>

      <LegalSection title="If something goes wrong">
        <p>
          We work to keep RepHold running and your data safe, but we can&apos;t promise it will never be
          unavailable or free of mistakes. We are not liable for losses that we could not reasonably have
          foreseen, or for more than you paid us in the 12 months before the problem. Nothing in these terms
          limits liability for death or personal injury caused by negligence, for fraud, or for anything else
          that can&apos;t be limited by law.
        </p>
      </LegalSection>

      <LegalSection title="Changes, law and contact">
        <p>
          We may update these terms; if a change matters, we will say so in the app before it takes effect.
          These terms are governed by the law of England and Wales. If you downloaded RepHold from the App
          Store, Apple&apos;s standard licence agreement also applies and Apple is not responsible for the app.
        </p>
        <p>
          For anything about these terms, <Contact />.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
