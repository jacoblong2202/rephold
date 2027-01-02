"use client";

import { useCallback, useEffect, useState } from "react";
import { addPhoto, fetchPhotos, removePhoto, type ProgressPhoto } from "@/lib/photos";
import { useStore } from "@/lib/store";

/** What was last read, so going from a workout to Progress doesn't show an empty strip first. */
let kept: { userId: string; photos: ProgressPhoto[] } | null = null;

const newestFirst = (a: ProgressPhoto, b: ProgressPhoto) =>
  b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at);

/**
 * The person's progress photos, newest first. Undefined while loading, null when they
 * couldn't be read. During the tutorial's example there are none and none can be added.
 */
export function usePhotos() {
  const { data, supabase, example } = useStore();
  const userId = data?.userId ?? null;
  const [state, setState] = useState<{ userId: string; photos: ProgressPhoto[] | null } | null>(kept);
  const photos = example ? [] : userId && state?.userId === userId ? state.photos : undefined;

  const reload = useCallback(() => {
    if (!userId) return;
    void fetchPhotos(supabase).then((rows) => {
      if (rows) kept = { userId, photos: rows };
      setState({ userId, photos: rows });
    });
  }, [userId, supabase]);

  useEffect(() => {
    if (userId && !example) reload();
  }, [userId, example, reload]);

  const add = useCallback(
    async (file: Blob, date: string, sessionId: string | null = null) => {
      if (!userId || example) return null;
      const photo = await addPhoto(supabase, userId, file, date, sessionId);
      if (photo) {
        setState((now) => {
          const photos = [photo, ...(now?.userId === userId ? (now.photos ?? []) : [])].sort(newestFirst);
          kept = { userId, photos };
          return kept;
        });
      }
      return photo;
    },
    [userId, example, supabase],
  );

  const remove = useCallback(
    async (photo: ProgressPhoto) => {
      if (!userId || example) return false;
      const ok = await removePhoto(supabase, photo);
      if (ok) {
        setState((now) => {
          const photos = (now?.userId === userId ? (now.photos ?? []) : []).filter((p) => p.id !== photo.id);
          kept = { userId, photos };
          return kept;
        });
      }
      return ok;
    },
    [userId, example, supabase],
  );

  return { photos, reload, add, remove };
}
