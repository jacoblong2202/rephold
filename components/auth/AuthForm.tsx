"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type FormEvent } from "react";
import { MailCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { FieldLabel } from "@/components/ui/controls";
import { Logo } from "@/components/ui/Logo";
import { friendly } from "@/lib/authMessages";
import { PROVIDER_NAME, signInWith, type Provider } from "@/lib/socialSignIn";
import { createClient } from "@/utils/supabase/client";

type Mode = "login" | "signup";

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checkEmail, setCheckEmail] = useState(false);
  // Apple and Google come first. Email and password wait behind one quieter tap.
  const [emailOpen, setEmailOpen] = useState(false);
  const [social, setSocial] = useState<Provider | null>(null);
  // This screen is kept, hidden, once signed in, and its state with it. Left set, the button
  // would still be spinning after signing out, with the old password still typed in.
  useEffect(
    () => () => {
      setPending(false);
      setSocial(null);
      setPassword("");
      setError(null);
    },
    [],
  );

  async function onSocial(provider: Provider) {
    if (social || pending) return;
    setError(null);
    setSocial(provider);
    const { signedIn, problem } = await signInWith(createClient(), provider);
    if (signedIn) {
      router.replace("/");
      router.refresh();
      return;
    }
    setSocial(null);
    if (problem) {
      setError(friendly(problem));
      // Whatever went wrong, email still works.
      setEmailOpen(true);
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (mode === "signup" && password.length < 8) {
      setError("Use a password with at least 8 characters.");
      return;
    }
    setPending(true);
    const supabase = createClient();
    try {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.replace("/");
        router.refresh();
      } else {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: `${window.location.origin}/auth/confirm` },
        });
        if (error) throw error;
        if (data.session) {
          router.replace("/");
          router.refresh();
        } else {
          setCheckEmail(true);
          setPending(false);
        }
      }
    } catch (err) {
      setError(friendly(err instanceof Error ? err.message : "Something went wrong. Try again."));
      setPending(false);
    }
  }

  if (checkEmail) {
    return (
      <main className="safe-top flex min-h-dvh flex-col justify-center gap-6 px-5 pb-10">
        <div className="material flex flex-col items-center gap-4 px-6 py-10 text-center">
          <div className="grid size-16 place-items-center rounded-full bg-accent-dim text-accent">
            <MailCheck className="size-7" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h1 className="text-title2 font-semibold tracking-tight">Check your inbox</h1>
            <p className="text-callout text-ink-2">
              We sent a confirmation link to <span className="font-semibold text-ink">{email}</span>.
              Open it on this device to finish.
            </p>
          </div>
          <Button href="/login" size="sm">
            Back to sign in
          </Button>
        </div>
      </main>
    );
  }

  const isLogin = mode === "login";

  return (
    <main className="safe-top flex min-h-dvh flex-col px-5 pb-10">
      <div className="flex flex-1 flex-col justify-center gap-8 py-8">
        <header className="space-y-5">
          <Logo />
          <div className="space-y-2">
            <h1 className="text-title1 font-bold tracking-tight">
              Track every rep.
              <br />
              Hold every habit.
            </h1>
            <p className="text-body text-ink-2">
              {isLogin
                ? "Training, food and habits, ticked off in under 30 seconds a day."
                : "Create your account. Two minutes to your plan."}
            </p>
          </div>
        </header>

        <div className="space-y-3">
          <Suspense fallback={null}>
            <LinkNotice />
          </Suspense>
          <Button
            variant="primary"
            size="lg"
            className="w-full"
            loading={social === "apple"}
            disabled={social !== null || pending}
            onClick={() => void onSocial("apple")}
          >
            {social === "apple" ? null : <AppleMark />}
            Continue with {PROVIDER_NAME.apple}
          </Button>
          <Button
            size="lg"
            className="w-full"
            loading={social === "google"}
            disabled={social !== null || pending}
            onClick={() => void onSocial("google")}
          >
            {social === "google" ? null : <GoogleMark />}
            Continue with {PROVIDER_NAME.google}
          </Button>
          {error ? (
            <p id="auth-error" role="alert" className="px-1 pt-1 text-center text-callout font-medium text-danger">
              {error}
            </p>
          ) : null}

          {emailOpen ? (
          <form onSubmit={onSubmit} className="material pop-in space-y-4 p-4" noValidate>
            <div>
              <FieldLabel htmlFor="email">Email</FieldLabel>
              <input
                id="email"
                className="field"
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="you@example.com"
                autoFocus
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div>
              <FieldLabel htmlFor="password">Password</FieldLabel>
              <input
                id="password"
                className="field"
                type="password"
                autoComplete={isLogin ? "current-password" : "new-password"}
                placeholder={isLogin ? "Your password" : "At least 8 characters"}
                required
                minLength={isLogin ? undefined : 8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-describedby={error ? "auth-error" : undefined}
              />
            </div>
            <Button
              type="submit"
              variant="primary"
              size="lg"
              className="w-full"
              loading={pending}
              disabled={!email || !password || social !== null}
            >
              {isLogin ? "Sign in" : "Create account"}
            </Button>
            {isLogin ? (
              <Link
                href="/forgot"
                className="pressable -my-1 flex min-h-11 items-center justify-center text-callout font-semibold text-ink-2"
              >
                Forgot your password?
              </Link>
            ) : null}
          </form>
          ) : (
            <button
              type="button"
              onClick={() => setEmailOpen(true)}
              className="pressable flex min-h-11 w-full items-center justify-center text-callout font-semibold text-ink-2"
            >
              {isLogin ? "Sign in with email" : "Use email instead"}
            </button>
          )}
        </div>

        <p className="text-center text-callout text-ink-2">
          {isLogin ? "New here? " : "Already have an account? "}
          <Link
            href={isLogin ? "/signup" : "/login"}
            className="inline-flex min-h-11 items-center font-semibold text-ink underline decoration-line-strong underline-offset-4"
          >
            {isLogin ? "Create an account" : "Sign in"}
          </Link>
        </p>
        <p className="text-balance text-center text-caption text-ink-3">
          By continuing you agree to the{" "}
          <Link href="/terms" className="font-semibold text-ink-2 underline underline-offset-2">
            Terms
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="font-semibold text-ink-2 underline underline-offset-2">
            Privacy Policy
          </Link>
          .
        </p>
      </div>
    </main>
  );
}

/** Apple's mark, drawn in the button's own text colour as Apple asks. */
function AppleMark() {
  return (
    <svg viewBox="0 0 24 24" className="-mt-0.5 size-5" fill="currentColor" aria-hidden="true">
      <path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" />
    </svg>
  );
}

/** Google's "G", in Google's own four colours as its sign-in rules ask. */
function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

function LinkNotice() {
  const notice = useSearchParams().get("notice");
  if (notice !== "link-expired") return null;
  return (
    <p className="rounded-[16px] bg-fill px-4 py-3 text-callout text-ink-2">
      That link has expired or was already used. Sign in, or ask for a new one.
    </p>
  );
}
