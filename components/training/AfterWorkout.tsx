"use client";

import { Camera, Check, Share } from "@/components/ui/icons";
import Link from "next/link";
import { useState } from "react";
import { PhotoPicker, useAddPhoto } from "@/components/photos/Photos";
import { usePhotos } from "@/components/photos/usePhotos";
import { Spinner } from "@/components/ui/Button";
import type { Row } from "@/lib/database.types";
import type { Unit } from "@/lib/units";
import type { SessionStats } from "./SessionSummary";
import { ShareWorkout } from "./ShareWorkout";

// Two across on a phone leaves each tile about 125px of text, so the words sit under the icon.
const TILE = "material pressable flex w-full flex-col items-start gap-2.5 !rounded-tile p-4 text-left";
const ICON = "grid size-11 shrink-0 place-items-center rounded-full bg-fill-strong text-ink";

/**
 * What a finished workout offers next, under its numbers: a picture of it to share, and a
 * progress photo while the pump is still there. The photo is only offered straight after
 * finishing; once one is taken the tile shows it and leads to the rest.
 */
export function AfterWorkout({
  session,
  stats,
  unit,
  justFinished,
}: {
  session: Row<"workout_sessions">;
  stats: SessionStats;
  unit: Unit;
  justFinished: boolean;
}) {
  const { photos, add } = usePhotos();
  const savePhoto = useAddPhoto(add);
  const [sharing, setSharing] = useState(false);
  const photo = photos?.find((p) => p.session_id === session.id) ?? null;
  const offerPhoto = justFinished || photo !== null;

  return (
    <>
      <div className={offerPhoto ? "grid grid-cols-2 gap-3" : undefined}>
        {/* By itself, on a past workout, it has the whole width and lies flat. */}
        <button
          type="button"
          className={offerPhoto ? TILE : `${TILE} !flex-row !items-center !gap-3`}
          onClick={() => setSharing(true)}
        >
          <span className={ICON} aria-hidden="true">
            <Share className="size-5" />
          </span>
          <span className="min-w-0 max-w-full">
            <span className="block text-callout font-semibold">Share workout</span>
            <span className="block truncate text-caption text-ink-2">For your story</span>
          </span>
        </button>
        {photo ? (
          <Link href="/progress?open=photos" className={TILE} aria-label="Progress photo added. Open your photos">
            {/* eslint-disable-next-line @next/next/no-img-element -- a small data URL made on the device */}
            <img src={photo.thumb} alt="" className="size-11 shrink-0 rounded-full object-cover" />
            <span className="min-w-0 max-w-full">
              <span className="flex items-center gap-1 text-callout font-semibold">
                <Check className="size-4 shrink-0 text-accent" strokeWidth={3} aria-hidden="true" />
                Photo added
              </span>
              <span className="block truncate text-caption text-ink-2">In Progress</span>
            </span>
          </Link>
        ) : offerPhoto ? (
          <PhotoPicker onPick={(file) => savePhoto(file, session.date, session.id)}>
            {(open, busy) => (
              <button type="button" className={TILE} onClick={open} disabled={busy} aria-busy={busy || undefined}>
                <span className={ICON} aria-hidden="true">
                  {busy ? <Spinner /> : <Camera className="size-5" />}
                </span>
                <span className="min-w-0 max-w-full">
                  <span className="block text-callout font-semibold">{busy ? "Saving" : "Progress photo"}</span>
                  <span className="block truncate text-caption text-ink-2">Only you see it</span>
                </span>
              </button>
            )}
          </PhotoPicker>
        ) : null}
      </div>
      <ShareWorkout
        open={sharing}
        onClose={() => setSharing(false)}
        session={session}
        stats={stats}
        unit={unit}
        progressPhoto={photo}
      />
    </>
  );
}
