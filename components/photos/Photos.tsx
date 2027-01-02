"use client";

import { Camera, Plus } from "@/components/ui/icons";
import { useEffect, useId, useState, type ChangeEvent, type ReactNode } from "react";
import { Button, IconButton, Spinner } from "@/components/ui/Button";
import { Block, Loading, Retry, type Loaded } from "@/components/progress/parts";
import { cn } from "@/lib/cn";
import { formatDayMonth, formatLong, fromISO } from "@/lib/dates";
import { haptic } from "@/lib/haptics";
import { photoUrl, type ProgressPhoto } from "@/lib/photos";
import { useStore } from "@/lib/store";

const year = (iso: string) => iso.slice(0, 4);
/** "3 Jan", with the year once the photo is from another one. */
const when = (iso: string, today: string) =>
  year(iso) === year(today) ? formatDayMonth(iso) : `${formatDayMonth(iso)} ${year(iso)}`;

const daysBetween = (a: string, b: string) => Math.round((fromISO(b).getTime() - fromISO(a).getTime()) / 86_400_000);

function apart(days: number) {
  if (days < 14) return `${days} ${days === 1 ? "day" : "days"} apart`;
  if (days < 70) return `${Math.round(days / 7)} weeks apart`;
  const months = Math.round(days / 30.4);
  return `${months} ${months === 1 ? "month" : "months"} apart`;
}

/**
 * Something that asks the phone for a picture: its camera or its library, the phone offers
 * both. `children` is given the function that opens it and whether one is being saved.
 */
export function PhotoPicker({
  onPick,
  children,
}: {
  /** Saves the picture. The picker shows as busy until this settles. */
  onPick: (file: File) => Promise<unknown>;
  children: (open: () => void, busy: boolean) => ReactNode;
}) {
  const id = useId();
  const [busy, setBusy] = useState(false);

  async function choose(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    try {
      await onPick(file);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <input id={id} type="file" accept="image/*" className="hidden" onChange={choose} tabIndex={-1} />
      {children(() => document.getElementById(id)?.click(), busy)}
    </>
  );
}

/** Saves a picked photo for a day and says how it went. */
export function useAddPhoto(add: (file: Blob, date: string, sessionId?: string | null) => Promise<ProgressPhoto | null>) {
  const { toast } = useStore();
  return async (file: File, date: string, sessionId: string | null = null) => {
    const photo = await add(file, date, sessionId);
    if (photo) {
      haptic("success");
    } else {
      haptic("warning");
      toast({ title: "That photo couldn't be saved. Check your connection and try again." });
    }
    return photo;
  };
}

function Thumb({ photo, className }: { photo: ProgressPhoto; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a small data URL made on the device
    <img src={photo.thumb} alt="" className={cn("aspect-[3/4] w-full rounded-[14px] object-cover", className)} />
  );
}

/** The card on Progress: the latest few photos in a row, and a way to add one. */
export function PhotosCard({
  photos,
  today,
  onOpen,
  onAdd,
  onRetry,
}: {
  photos: Loaded<ProgressPhoto[]>;
  today: string;
  onOpen: () => void;
  onAdd: (file: File) => Promise<unknown>;
  onRetry: () => void;
}) {
  const latest = photos?.slice(0, 4) ?? [];
  const label = photos ? `Progress photos: ${photos.length}` : "Progress photos";
  return (
    <section
      className="material rise-in relative px-[22px] pb-[22px] pt-5 transition-transform duration-300 ease-out-quint has-[>button:active]:scale-[0.98]"
      style={{ animationDelay: "120ms" }}
      aria-label={label}
    >
      {/* The whole card is the button, as on the other cards. What's drawn on it lets taps through. */}
      {photos && photos.length > 0 ? (
        <button
          type="button"
          onClick={onOpen}
          aria-label={`${label}. Open them all`}
          className="absolute inset-0 rounded-[inherit] active:bg-white/[0.03]"
        />
      ) : null}
      <div className="pointer-events-none relative">
        <h2 className="flex min-h-11 items-center pr-14 text-headline font-semibold">Progress photos</h2>
        {photos === undefined ? (
          <Loading label="Loading your photos" className="mt-2 h-[120px]" />
        ) : photos === null ? (
          <div className="mt-2">
            <Retry onRetry={onRetry}>Couldn&apos;t load your photos.</Retry>
          </div>
        ) : photos.length === 0 ? (
          <p className="mt-1 text-callout text-ink-2">
            Take one today and another in a few weeks. The mirror changes too slowly to notice; two photos
            don&apos;t. Only you can see them.
          </p>
        ) : (
          <ul className="mt-2 grid grid-cols-4 gap-2">
            {latest.map((photo) => (
              <li key={photo.id} className="min-w-0">
                <Thumb photo={photo} />
                <p className="truncate pt-1.5 text-center text-caption text-ink-2">{when(photo.date, today)}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
      {photos ? (
        <div className="absolute right-4 top-4">
          <PhotoPicker onPick={onAdd}>
            {(open, busy) => (
              <IconButton label="Add a progress photo" onClick={open} disabled={busy}>
                {busy ? <Spinner /> : <Plus className="size-5" aria-hidden="true" />}
              </IconButton>
            )}
          </PhotoPicker>
        </div>
      ) : null}
    </section>
  );
}

/** Inside the pop-up: the first photo beside the latest, then every photo, newest first. */
export function PhotosDetail({
  photos,
  today,
  onPhoto,
  onAdd,
}: {
  photos: ProgressPhoto[];
  today: string;
  onPhoto: (id: string) => void;
  onAdd: (file: File) => Promise<unknown>;
}) {
  const latest = photos[0];
  const first = photos[photos.length - 1];
  const pair = latest && first && first.date !== latest.date ? [first, latest] : null;
  return (
    <div className="space-y-3">
      {pair ? (
        <Block title="Then and now" trailing={<span className="text-caption text-ink-2">{apart(daysBetween(first.date, latest.date))}</span>}>
          <div className="grid grid-cols-2 gap-2">
            {pair.map((photo) => (
              <button
                key={photo.id}
                type="button"
                className="pressable min-w-0 text-left"
                onClick={() => onPhoto(photo.id)}
                aria-label={`Photo from ${formatLong(photo.date)}. Open it`}
              >
                <Thumb photo={photo} className="!rounded-[18px]" />
                <span className="block pt-1.5 text-caption font-medium text-ink-2">{when(photo.date, today)}</span>
              </button>
            ))}
          </div>
        </Block>
      ) : null}
      <Block title={photos.length === 1 ? "1 photo" : `${photos.length} photos`}>
        {photos.length === 0 ? (
          <p className="text-callout text-ink-2">Nothing here yet. Add your first and it becomes the one every later photo is set against.</p>
        ) : (
          <ul className="grid grid-cols-3 gap-2">
            {photos.map((photo) => (
              <li key={photo.id} className="min-w-0">
                <button
                  type="button"
                  className="pressable block w-full"
                  onClick={() => onPhoto(photo.id)}
                  aria-label={`Photo from ${formatLong(photo.date)}. Open it`}
                >
                  <Thumb photo={photo} />
                  <span className="block truncate pt-1 text-center text-caption text-ink-2">{when(photo.date, today)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <PhotoPicker onPick={onAdd}>
          {(open, busy) => (
            <Button className="w-full" onClick={open} loading={busy}>
              {busy ? null : <Camera className="size-5" aria-hidden="true" />}
              Add a photo
            </Button>
          )}
        </PhotoPicker>
      </Block>
      <p className="px-1 text-caption text-ink-3">
        Photos are shrunk on this phone and kept privately with your account. Nobody else can see them, in a
        group or anywhere else.
      </p>
    </div>
  );
}

/** One photo, full size, with the way to delete it. */
export function PhotoView({
  photo,
  onDelete,
}: {
  photo: ProgressPhoto;
  /** Removes it. True when it has gone. */
  onDelete: () => Promise<boolean>;
}) {
  const { supabase, toast } = useStore();
  const [link, setLink] = useState<{ path: string; url: string } | null>(null);
  const [sure, setSure] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const { path } = photo;

  useEffect(() => {
    let live = true;
    void photoUrl(supabase, path).then((url) => {
      if (live && url) setLink({ path, url });
    });
    return () => {
      live = false;
    };
  }, [supabase, path]);

  async function remove() {
    setDeleting(true);
    const ok = await onDelete();
    if (!ok) {
      setDeleting(false);
      haptic("warning");
      toast({ title: "That photo wasn't deleted. Try again." });
    }
  }

  return (
    <div className="space-y-3">
      {/* The small copy shows at once; the full picture replaces it when its link arrives. */}
      {/* eslint-disable-next-line @next/next/no-img-element -- a private, signed link or a data URL */}
      <img
        src={link?.path === path ? link.url : photo.thumb}
        alt={`Progress photo from ${formatLong(photo.date)}`}
        className="w-full rounded-[24px] bg-white/[0.05] object-contain"
        style={{ maxHeight: "68dvh" }}
      />
      {photo.session_id ? <p className="px-1 text-callout text-ink-2">Taken after a workout.</p> : null}
      {sure ? (
        <div className="space-y-2">
          <p className="px-1 text-callout text-ink-2">This photo goes for good. It can&apos;t be brought back.</p>
          <Button variant="danger" className="w-full" loading={deleting} onClick={remove}>
            Delete photo
          </Button>
          <Button variant="ghost" className="w-full" disabled={deleting} onClick={() => setSure(false)}>
            Keep it
          </Button>
        </div>
      ) : (
        <Button variant="ghost" className="w-full !text-danger" onClick={() => setSure(true)}>
          Delete photo
        </Button>
      )}
    </div>
  );
}
