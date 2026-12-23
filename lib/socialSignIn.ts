import type { SupabaseClient } from "@supabase/supabase-js";

export type Provider = "apple" | "google";
export const PROVIDER_NAME: Record<Provider, string> = { apple: "Apple", google: "Google" };

/** What the phone app answers with after its own Apple or Google sheet. */
const NATIVE_REPLY = "rephold:sign-in";
type NativeReply = { provider?: unknown; token?: unknown; nonce?: unknown; cancelled?: unknown };

type Bridge = { postMessage: (message: string) => void };
type PhoneWindow = { ReactNativeWebView?: Bridge; RepHoldNative?: { signIn?: boolean } };
const phone = () => window as unknown as PhoneWindow;

/** Asks the sign-in service which providers are switched on, so a tap never lands on its error page. */
async function switchedOn(provider: Provider): Promise<boolean | null> {
  try {
    const response = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY! },
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) return null;
    const settings = (await response.json()) as { external?: Record<string, boolean> };
    return settings.external?.[provider] === true;
  } catch {
    return null;
  }
}

/** The phone app shows Apple's or Google's own sheet and hands back a signed token. */
function askPhone(bridge: Bridge, provider: Provider): Promise<NativeReply> {
  return new Promise((resolve) => {
    const onReply = (event: Event) => {
      const detail = (event as CustomEvent<NativeReply>).detail ?? {};
      if (detail.provider !== provider) return;
      window.removeEventListener(NATIVE_REPLY, onReply);
      resolve(detail);
    };
    window.addEventListener(NATIVE_REPLY, onReply);
    bridge.postMessage(JSON.stringify({ type: "signIn", provider }));
  });
}

/**
 * Signs in with Apple or Google. Resolves to a message when it didn't happen, to null when
 * it did or when the person backed out, and never resolves when the browser is leaving for
 * the provider's page. `signedIn` says whether there is a session to go on with.
 */
export async function signInWith(
  supabase: SupabaseClient,
  provider: Provider,
): Promise<{ signedIn: boolean; problem: string | null }> {
  const name = PROVIDER_NAME[provider];
  const bridge = phone().ReactNativeWebView;

  if (bridge) {
    // Google refuses to sign in inside an app's web view, so the phone app has to do it itself.
    if (!phone().RepHoldNative?.signIn) {
      return { signedIn: false, problem: `${name} sign-in isn't in this build of the app yet. Use email for now.` };
    }
    const reply = await askPhone(bridge, provider);
    if (reply.cancelled === true || typeof reply.token !== "string") return { signedIn: false, problem: null };
    const { error } = await supabase.auth.signInWithIdToken({
      provider,
      token: reply.token,
      nonce: typeof reply.nonce === "string" ? reply.nonce : undefined,
    });
    return error ? { signedIn: false, problem: error.message } : { signedIn: true, problem: null };
  }

  const on = await switchedOn(provider);
  if (on === null) return { signedIn: false, problem: "Couldn't reach the server. Check your connection." };
  if (!on) return { signedIn: false, problem: `${name} sign-in isn't switched on yet. Use email for now.` };

  const { error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo: `${window.location.origin}/auth/confirm` },
  });
  if (error) return { signedIn: false, problem: error.message };
  // The browser is on its way to the provider. Keep the button busy until it goes.
  return new Promise(() => {});
}
