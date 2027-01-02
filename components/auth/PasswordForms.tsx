"use client";

import { MailCheck } from "@/components/ui/icons";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode, useEffect } from "react";
import { Button } from "@/components/ui/Button";
import { FieldLabel } from "@/components/ui/controls";
import { Logo } from "@/components/ui/Logo";
import { friendly } from "@/lib/authMessages";
import { createClient } from "@/utils/supabase/client";

function Frame({ title, body, children }: { title: string; body: string; children: ReactNode }) {
  return (
    <main className="safe-top flex min-h-dvh flex-col justify-center gap-8 px-5 pb-10">
      <header className="space-y-5">
        <Logo />
        <div className="space-y-2">
          <h1 className="text-title1 font-bold tracking-tight">{title}</h1>
          <p className="text-body text-ink-2">{body}</p>
        </div>
      </header>
      {children}
    </main>
  );
}

const problemOf = (err: unknown) =>
  friendly(err instanceof Error ? err.message : "Something went wrong. Try again.");

/** Asks for a reset link. Says the same thing whether or not the address has an account. */
export function ForgotForm() {
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const { error } = await createClient().auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/auth/confirm?type=recovery`,
      });
      if (error) throw error;
      setSent(true);
    } catch (err) {
      setError(problemOf(err));
    }
    setPending(false);
  }

  if (sent) {
    return (
      <main className="safe-top flex min-h-dvh flex-col justify-center gap-6 px-5 pb-10">
        <div className="material flex flex-col items-center gap-4 px-6 py-10 text-center" role="status">
          <div className="grid size-16 place-items-center rounded-full bg-accent-dim text-accent">
            <MailCheck className="size-7" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h1 className="text-title2 font-semibold tracking-tight">Check your inbox</h1>
            <p className="text-callout text-ink-2">
              If <span className="font-semibold text-ink">{email.trim()}</span> has an account, a reset link is on its
              way. Open it in this browser.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <Button href="/login" size="sm">
              Back to sign in
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSent(false)}>
              Use another email
            </Button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <Frame title="Reset your password" body="Enter your email and we'll send a link to choose a new one.">
      <form onSubmit={onSubmit} className="material space-y-4 p-4" noValidate>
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
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-describedby={error ? "forgot-error" : undefined}
          />
        </div>
        {error ? (
          <p id="forgot-error" role="alert" className="px-1 text-callout font-medium text-danger">
            {error}
          </p>
        ) : null}
        <Button type="submit" variant="primary" size="lg" className="w-full" loading={pending} disabled={!email.trim()}>
          Send the link
        </Button>
      </form>
      <Button href="/login" variant="ghost">
        Back to sign in
      </Button>
    </Frame>
  );
}

export function NewPasswordForm() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Kept, hidden, after it succeeds: without this it would still be spinning on the next visit.
  useEffect(
    () => () => {
      setPending(false);
      setPassword("");
    },
    [],
  );

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError("Use a password with at least 8 characters.");
      return;
    }
    setPending(true);
    try {
      const { error } = await createClient().auth.updateUser({ password });
      if (error) throw error;
      router.replace("/");
      router.refresh();
    } catch (err) {
      setError(problemOf(err));
      setPending(false);
    }
  }

  return (
    <Frame title="Choose a new password" body="You'll stay signed in on this device.">
      <form onSubmit={onSubmit} className="material space-y-4 p-4" noValidate>
        <div>
          <FieldLabel htmlFor="new-password">New password</FieldLabel>
          <input
            id="new-password"
            className="field"
            type="password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-describedby={error ? "new-password-error" : undefined}
          />
        </div>
        {error ? (
          <p id="new-password-error" role="alert" className="px-1 text-callout font-medium text-danger">
            {error}
          </p>
        ) : null}
        <Button type="submit" variant="primary" size="lg" className="w-full" loading={pending} disabled={!password}>
          Save password
        </Button>
      </form>
    </Frame>
  );
}
