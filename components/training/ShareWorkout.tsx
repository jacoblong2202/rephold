"use client";

import { Copy, Download, ImagePlus, Share, X } from "@/components/ui/icons";
import { useEffect, useMemo, useState } from "react";
import { PhotoPicker } from "@/components/photos/Photos";
import { Button, Spinner } from "@/components/ui/Button";
import { Chip } from "@/components/ui/controls";
import { Sheet } from "@/components/ui/Sheet";
import { cn } from "@/lib/cn";
import type { Row } from "@/lib/database.types";
import { haptic } from "@/lib/haptics";
import { photoBlob, type ProgressPhoto } from "@/lib/photos";
import { canCopyImage, canShareFiles, copyImage, shareImage } from "@/lib/share";
import { renderShare, shareData, shareStyles, type ShareData, type ShareImage, type ShareStyle } from "@/lib/shareCard";
import { useStore } from "@/lib/store";
import type { Unit } from "@/lib/units";
import type { SessionStats } from "./SessionSummary";

/** A see-through picture is shown on squares, the way every editor shows nothing. */
const SQUARES = {
  backgroundColor: "rgb(255 255 255 / 0.04)",
  backgroundImage:
    "linear-gradient(45deg, rgb(255 255 255 / 0.05) 25%, transparent 25%, transparent 75%, rgb(255 255 255 / 0.05) 75%), linear-gradient(45deg, rgb(255 255 255 / 0.05) 25%, transparent 25%, transparent 75%, rgb(255 255 255 / 0.05) 75%)",
  backgroundSize: "20px 20px",
  backgroundPosition: "0 0, 10px 10px",
};

/**
 * A finished workout as a picture to post: a see-through overlay to lay over a story, or a
 * whole story with a photo or the app's own card behind the numbers. The picture on screen
 * is the picture that is shared.
 */
export function ShareWorkout({
  open,
  onClose,
  session,
  stats,
  unit,
  progressPhoto,
}: {
  open: boolean;
  onClose: () => void;
  session: Row<"workout_sessions">;
  stats: SessionStats;
  unit: Unit;
  /** The progress photo taken after this workout, when there is one. It can go behind the numbers. */
  progressPhoto: ProgressPhoto | null;
}) {
  const { supabase, toast } = useStore();
  const [style, setStyle] = useState<ShareStyle>("stack");
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [fetching, setFetching] = useState(false);
  const [image, setImage] = useState<(ShareImage & { url: string; of: string }) | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<"share" | "copy" | null>(null);
  // The numbers are worked out afresh on every draw of the page, so they are compared as text:
  // the picture is only drawn again when one of them has changed.
  const numbers = JSON.stringify(shareData(session, stats, unit));
  const data = useMemo(() => JSON.parse(numbers) as ShareData, [numbers]);
  const styles = useMemo(() => shareStyles(data), [data]);
  // What the picture on screen should be of. While it differs from what is drawn, the old one dims.
  const want = `${style}:${photo ? photo.size : 0}:${numbers}`;

  useEffect(() => {
    if (!open) return;
    let live = true;
    void renderShare(style, data, photo)
      .then((made) => {
        if (!live) return;
        setFailed(false);
        setImage((old) => {
          if (old) URL.revokeObjectURL(old.url);
          return { ...made, url: URL.createObjectURL(made.blob), of: want };
        });
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [open, style, data, photo, want]);

  const ready = image !== null && image.of === want;
  const name = `rephold-${session.date}.${image?.blob.type === "image/jpeg" ? "jpg" : "png"}`;

  async function send(how: "share" | "copy") {
    if (!image || !ready) return;
    setBusy(how);
    const result = await (how === "share" ? shareImage : copyImage)(image.blob, name);
    setBusy(null);
    if (result === "failed") {
      haptic("warning");
      toast({ title: how === "copy" ? "Couldn't copy it. Try Share." : "Couldn't share it. Try again." });
    } else if (result === "done") {
      haptic("success");
      if (how === "copy") toast({ title: "Copied. Paste it into your story." });
      if (how === "share" && !canShareFiles()) toast({ title: "Saved to your downloads." });
    }
  }

  async function pickProgressPhoto() {
    if (!progressPhoto) return;
    setFetching(true);
    const blob = await photoBlob(supabase, progressPhoto.path);
    setFetching(false);
    if (blob) setPhoto(blob);
    else toast({ title: "Couldn't load that photo. Choose one from your phone." });
  }

  return (
    <Sheet open={open} onClose={onClose} title="Share workout">
      <div className="space-y-3">
        <div
          className="flex h-[42dvh] max-h-[380px] min-h-[220px] items-center justify-center overflow-hidden rounded-[20px] p-3"
          style={image?.clear ? SQUARES : { backgroundColor: "rgb(255 255 255 / 0.04)" }}
        >
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element -- drawn on this phone a moment ago
            <img
              src={image.url}
              alt={`${data.name}: ${data.lines.map((l) => `${l.value}${l.unit ? ` ${l.unit}` : ""} ${l.label}`).join(", ")}`}
              className={cn(
                "max-h-full min-h-0 max-w-full object-contain transition-opacity duration-200",
                !image.clear && "rounded-[14px]",
                !ready && "opacity-40",
              )}
            />
          ) : failed ? (
            <p className="text-callout text-ink-2">Couldn&apos;t draw the picture.</p>
          ) : (
            <Spinner className="text-ink-3" />
          )}
        </div>

        <div
          role="group"
          aria-label="How it looks"
          className="-mx-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none]"
        >
          {styles.map((s) => (
            <Chip key={s.value} selected={s.value === style} onClick={() => setStyle(s.value)}>
              {s.label}
            </Chip>
          ))}
        </div>

        <p className="min-h-10 px-1 text-caption text-ink-2">
          {photo
            ? "A whole story, ready to post."
            : style === "card"
              ? "A whole story in RepHold's colours."
              : `${style === "receipt" ? "Nothing behind it" : "See-through"}. Copy it and paste it over a photo or video in your story, or put a photo behind it here.`}
        </p>

        <div className="flex gap-2">
          {photo ? (
            <Button size="sm" className="flex-1" onClick={() => setPhoto(null)}>
              <X className="size-4" aria-hidden="true" />
              Remove photo
            </Button>
          ) : (
            <>
              <PhotoPicker onPick={async (file) => setPhoto(file)}>
                {(pick) => (
                  <Button size="sm" className="flex-1" onClick={pick}>
                    <ImagePlus className="size-4" aria-hidden="true" />
                    Photo behind
                  </Button>
                )}
              </PhotoPicker>
              {progressPhoto ? (
                <Button size="sm" className="flex-1" loading={fetching} onClick={pickProgressPhoto}>
                  Use progress photo
                </Button>
              ) : null}
            </>
          )}
        </div>

        <div className="flex gap-2 pt-1">
          <Button
            variant="primary"
            size="lg"
            className="flex-1"
            disabled={!ready || busy !== null}
            loading={busy === "share"}
            onClick={() => void send("share")}
          >
            {busy === "share" ? null : canShareFiles() ? (
              <Share className="size-5" aria-hidden="true" />
            ) : (
              <Download className="size-5" aria-hidden="true" />
            )}
            {canShareFiles() ? "Share" : "Save picture"}
          </Button>
          {image?.clear && canCopyImage() ? (
            <Button
              size="lg"
              className="!px-5"
              disabled={!ready || busy !== null}
              loading={busy === "copy"}
              onClick={() => void send("copy")}
            >
              {busy === "copy" ? null : <Copy className="size-5" aria-hidden="true" />}
              Copy
            </Button>
          ) : null}
        </div>
      </div>
    </Sheet>
  );
}
