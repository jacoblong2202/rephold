/**
 * A meal estimate sends the photo, or the words typed, to an AI service outside RepHold.
 * Nothing is sent until the person has said yes once on this device. The answer is kept
 * here, not on the account, so a new phone asks again.
 */
const KEY = "rephold.scan.consent";
/** Raised when an estimate is asked for without a yes on record. `ScanConsent` answers it. */
export const CONSENT_ASKED = "rephold:scan-consent";

let waiting: ((yes: boolean) => void)[] = [];

function agreed(): boolean {
  try {
    return localStorage.getItem(KEY) === "yes";
  } catch {
    return false;
  }
}

/** True once the person has agreed, asking them first if they never have. */
export function scanConsent(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (agreed()) return Promise.resolve(true);
  return new Promise((resolve) => {
    waiting.push(resolve);
    window.dispatchEvent(new Event(CONSENT_ASKED));
  });
}

/** The person's answer. A yes is remembered; a no is asked again next time. */
export function answerScanConsent(yes: boolean) {
  if (yes) {
    try {
      localStorage.setItem(KEY, "yes");
    } catch {
      // Storage switched off: the yes holds for this one estimate.
    }
  }
  const asked = waiting;
  waiting = [];
  for (const resolve of asked) resolve(yes);
}

/** Whether anything is waiting on an answer, for a sheet that mounts after the question. */
export const scanConsentWaiting = () => waiting.length > 0;
