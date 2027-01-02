"use client";

import { Camera, Flame, Pencil } from "@/components/ui/icons";
import { useRef, useState, type ChangeEvent } from "react";
import { Button } from "@/components/ui/Button";
import { FieldLabel } from "@/components/ui/controls";
import { Sheet } from "@/components/ui/Sheet";
import { cn } from "@/lib/cn";
import type { Row } from "@/lib/database.types";
import { prepareAvatar } from "@/lib/food";
import { haptic } from "@/lib/haptics";
import { useStore } from "@/lib/store";

const joined = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric" });
/** The database caps the photo; a 192 px JPEG is far under it. */
const MAX_AVATAR_CHARS = 60000;

function Avatar({ profile, size }: { profile: Row<"profiles">; size: "md" | "lg" }) {
  const box = size === "lg" ? "size-24 text-title1" : "size-16 text-title2";
  if (profile.avatar) {
    // eslint-disable-next-line @next/next/no-img-element -- a tiny data URL made on the device
    return <img src={profile.avatar} alt="" className={cn(box, "shrink-0 rounded-full object-cover")} />;
  }
  const initial = profile.display_name?.trim().charAt(0).toUpperCase();
  return (
    <span
      className={cn(box, "grid shrink-0 place-items-center rounded-full bg-fill-strong font-bold text-ink-2")}
      aria-hidden="true"
    >
      {initial || <Camera className="size-6" />}
    </span>
  );
}

/** Who this is, how long they've been at it, and the way to change the name or photo. */
export function ProfileCard({ profile, streak }: { profile: Row<"profiles">; streak: number }) {
  const { updateProfile, toast } = useStore();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const shownName = profile.display_name?.trim();

  async function choose(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    try {
      const avatar = await prepareAvatar(file);
      if (avatar.length > MAX_AVATAR_CHARS) throw new Error("too large");
      haptic("success");
      await updateProfile({ avatar });
    } catch {
      haptic("warning");
      toast({ title: "That photo couldn't be used. Try another." });
    } finally {
      setBusy(false);
    }
  }

  const saveName = () => {
    const next = name.trim();
    if (next !== (shownName ?? "")) void updateProfile({ display_name: next || null });
    setEditing(false);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setName(shownName ?? "");
          setEditing(true);
        }}
        aria-label={`${shownName ?? "Your profile"}. Edit name and photo`}
        className="material pressable flex w-full items-center gap-4 p-4 text-left"
      >
        <Avatar profile={profile} size="md" />
        <span className="min-w-0 flex-1 space-y-1">
          <span className="block truncate text-title2 font-semibold tracking-tight">
            {shownName ?? "Add your name"}
          </span>
          <span className="block text-callout text-ink-2">
            Member since {joined.format(new Date(profile.created_at))}
          </span>
          <span className="flex items-center gap-1.5 text-callout font-medium">
            <Flame
              className={cn("size-[18px]", streak > 0 ? "fill-streak/25 text-streak" : "text-ink-3")}
              aria-hidden="true"
            />
            <span className="num">{streak}</span> day streak
          </span>
        </span>
        <Pencil className="size-[18px] shrink-0 text-ink-3" aria-hidden="true" />
      </button>

      <Sheet open={editing} onClose={() => setEditing(false)} title="Your profile">
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            saveName();
          }}
        >
          <div className="flex items-center gap-4">
            <Avatar profile={profile} size="lg" />
            <div className="min-w-0 flex-1 space-y-2">
              <input ref={input} type="file" accept="image/*" className="sr-only" tabIndex={-1} onChange={choose} />
              <Button className="w-full" onClick={() => input.current?.click()} loading={busy}>
                <Camera className="size-4" aria-hidden="true" />
                {profile.avatar ? "Change photo" : "Choose a photo"}
              </Button>
              {profile.avatar ? (
                <Button variant="ghost" className="w-full" onClick={() => void updateProfile({ avatar: null })}>
                  Remove photo
                </Button>
              ) : null}
            </div>
          </div>
          <p className="px-1 text-caption text-ink-3">
            Your photo is shrunk on this phone and kept with your account. Only you can see it.
          </p>
          <div>
            <FieldLabel htmlFor="profile-name">Name</FieldLabel>
            <input
              id="profile-name"
              className="field"
              value={name}
              maxLength={60}
              autoComplete="given-name"
              placeholder="Alex"
              onChange={(e) => setName(e.target.value)}
              enterKeyHint="done"
            />
          </div>
          <Button type="submit" variant="primary" size="lg" className="w-full">
            Done
          </Button>
        </form>
      </Sheet>
    </>
  );
}
