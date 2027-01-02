"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { haptic } from "@/lib/haptics";
import { removeAllPhotoFiles } from "@/lib/photos";
import { PAYMENTS_LIVE } from "@/lib/purchases";
import { useStore } from "@/lib/store";

/** Deletes the account and everything in it, after one clear warning. It can't be undone. */
export function DeleteAccount() {
  const { supabase, signOut, data } = useStore();
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function remove() {
    setDeleting(true);
    setProblem(null);
    // Progress photos are files, which don't go with the account by themselves, so they go first.
    const cleared = data ? await removeAllPhotoFiles(supabase, data.userId) : true;
    const { error } = cleared ? await supabase.rpc("delete_my_account") : { error: true };
    if (error) {
      haptic("warning");
      setDeleting(false);
      setProblem("Your account wasn't deleted. Check your connection and try again.");
      return;
    }
    // The account is gone, so nothing waiting on this phone has anywhere to go.
    await signOut(true);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="pressable flex min-h-11 w-full items-center justify-center text-callout font-semibold text-danger"
      >
        Delete account
      </button>
      <Sheet open={open} onClose={() => (deleting ? undefined : setOpen(false))} title="Delete your account?">
        <div className="space-y-4">
          <p className="text-callout text-ink-2">
            This removes your account and everything in it for good: workouts, meals, weights, progress
            photos and your streak. It can&apos;t be undone.
          </p>
          {PAYMENTS_LIVE ? (
            <p className="text-callout text-ink-2">
              Deleting your account doesn&apos;t cancel a membership. Cancel that in your iPhone&apos;s Settings,
              under your Apple Account, Subscriptions.
            </p>
          ) : null}
          {problem ? (
            <p role="alert" className="text-callout font-medium text-danger">
              {problem}
            </p>
          ) : null}
          <div className="space-y-2">
            <Button variant="primary" size="lg" className="w-full" disabled={deleting} onClick={() => setOpen(false)}>
              Keep my account
            </Button>
            <Button variant="danger" className="w-full" loading={deleting} onClick={remove}>
              Delete everything
            </Button>
          </div>
        </div>
      </Sheet>
    </>
  );
}
