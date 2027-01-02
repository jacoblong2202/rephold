import type { Metadata } from "next";
import { Contact } from "@/components/legal/Contact";
import { LegalPage, LegalSection } from "@/components/legal/LegalPage";
import { OPERATOR } from "@/lib/legal";

export const metadata: Metadata = { title: "Privacy Policy" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy">
      <LegalSection title="The short version">
        <p>
          RepHold keeps what you log so it can show it back to you. We don&apos;t sell it, we don&apos;t show
          adverts, and we don&apos;t track you across other apps or websites. You can delete your account and
          everything in it at any time, from Settings.
        </p>
        <p>
          RepHold is run by {OPERATOR}, which is the controller of your data under UK data protection law.
        </p>
      </LegalSection>

      <LegalSection title="What we keep">
        <ul>
          <li>
            <strong>Your account:</strong> your email address and how you sign in. If you sign in with Apple or
            Google, we receive your email (or Apple&apos;s private relay address) and a sign-in identifier from
            them, and never your password.
          </li>
          <li>
            <strong>Your profile:</strong> your name, a profile photo if you add one, your age, sex, height,
            weight, goal and the unit you use.
          </li>
          <li>
            <strong>What you log:</strong> workouts, exercises and sets, meals and their nutrition, a small
            thumbnail of any meal photo, habits, body weights and which days counted.
          </li>
          <li>
            <strong>Your runs:</strong> distance, time, pace and, for a run tracked with your phone, the route
            it followed. Your location is read only between starting a run and finishing it, and only if you
            allow it. The route is visible to you alone.
          </li>
          <li>
            <strong>Feedback</strong> you choose to send us.
          </li>
        </ul>
        <p>
          Some of this, such as your weight and what you eat, is information about your health. We use it only
          to run the app for you, and only because you chose to enter it.
        </p>
      </LegalSection>

      <LegalSection title="What stays on your phone">
        <p>
          The answers you give during setup about past attempts, what it has cost you and what you want are kept
          on your device only and are never saved to your account. So are your reminder times and a copy of your
          recent data, which lets the app work without a signal.
        </p>
      </LegalSection>

      <LegalSection title="Meal estimates and AI">
        <p>
          When you ask for an estimate, the meal photo or the words you type are sent to Anthropic, which
          provides the Claude AI model that reads them. We ask your permission the first time. Only the meal is
          sent: not your name, email or anything else from your account. Under Anthropic&apos;s terms for
          business customers it does not use this to train its models. We don&apos;t keep the full photo, only
          the small thumbnail saved with the meal you log.
        </p>
        <p>Estimates are a guide, not a measurement, and you can always add a meal by hand instead.</p>
      </LegalSection>

      <LegalSection title="The coach and AI">
        <p>
          When you ask the coach a question, your question and a summary of what you have logged are sent to
          Anthropic&apos;s Claude AI model to write the answer. The summary holds your targets, food totals by
          day, your training plan and recent workouts, how your lifts have moved and your body
          weight. It does not hold your name, email or photos. We ask your permission the first time, and under
          Anthropic&apos;s terms for business customers it does not use this to train its models. The
          conversation itself is kept on your phone, not on our servers.
        </p>
        <p>The coach is not a doctor or a dietitian. Its answers are a guide, not medical advice.</p>
      </LegalSection>

      <LegalSection title="Who else handles your data">
        <p>We use a small number of companies to run the app. They act on our instructions:</p>
        <ul>
          <li>
            <strong>Supabase</strong> stores your account and everything you log.
          </li>
          <li>
            <strong>Anthropic</strong> reads meals you send for an estimate.
          </li>
          <li>
            <strong>Apple</strong> takes payment for memberships. We never see your card details.
          </li>
        </ul>
        <p>
          Some of these companies process data outside the UK. Where they do, it is under the safeguards UK law
          requires, such as standard contractual clauses.
        </p>
      </LegalSection>

      <LegalSection title="Why we're allowed to use it">
        <ul>
          <li>To provide the app you signed up for (our contract with you).</li>
          <li>Your consent, for health information you enter and for meals you send for an estimate.</li>
          <li>Our legitimate interest in keeping the app secure and fixing what breaks.</li>
        </ul>
      </LegalSection>

      <LegalSection title="How long we keep it">
        <p>
          For as long as you have an account. Deleting your account in Settings removes your profile and
          everything you have logged straight away. Backups held by our database provider roll off shortly
          afterwards.
        </p>
      </LegalSection>

      <LegalSection title="Your rights">
        <p>
          You can ask for a copy of your data, ask us to correct it, delete it, or stop using it, and you can
          withdraw consent at any time. To do any of these, <Contact />. If you are unhappy with how we handle
          your data you can complain to the Information Commissioner&apos;s Office at{" "}
          <a href="https://ico.org.uk" rel="noreferrer">
            ico.org.uk
          </a>
          .
        </p>
      </LegalSection>

      <LegalSection title="Age">
        <p>RepHold is not for anyone under 13, and we don&apos;t knowingly keep data about children under 13.</p>
      </LegalSection>

      <LegalSection title="Changes and contact">
        <p>
          If this policy changes in a way that matters, we will say so in the app before it takes effect. For
          any question about it, <Contact />.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
