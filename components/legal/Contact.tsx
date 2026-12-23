import { CONTACT_EMAIL } from "@/lib/legal";

/** How to reach the people who run the app. */
export function Contact() {
  return CONTACT_EMAIL ? (
    <>
      email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>, or use Send feedback in the app&apos;s Settings
    </>
  ) : (
    <>use Send feedback in the app&apos;s Settings</>
  );
}
