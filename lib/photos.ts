import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Row } from "./database.types";
import { uuid } from "./uuid";

/** A progress photo: the row, with a small thumbnail in it. The full picture is in storage. */
export type ProgressPhoto = Pick<Row<"progress_photos">, "id" | "date" | "session_id" | "path" | "thumb" | "created_at">;

const BUCKET = "progress-photos";
const COLUMNS = "id, date, session_id, path, thumb, created_at";
/** Longest side of the picture that is kept. Sharp on a phone, a few hundred KB. */
const FULL_SIZE = 1600;
/** The thumbnail is portrait, three wide by four tall. */
const THUMB_W = 300;
const THUMB_H = 400;
/** The database caps the thumbnail at this many characters. */
const MAX_THUMB_CHARS = 60000;

function loadImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("unreadable image"));
    };
    img.src = url;
  });
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("no image"))), type, quality),
  );

/** Shrinks a camera photo to what is kept, and cuts the portrait thumbnail from its middle. */
export async function preparePhoto(file: Blob): Promise<{ full: Blob; thumb: string }> {
  const img = await loadImage(file);
  const { naturalWidth: w, naturalHeight: h } = img;
  if (!w || !h) throw new Error("unreadable image");

  const scale = Math.min(1, FULL_SIZE / Math.max(w, h));
  const big = document.createElement("canvas");
  big.width = Math.round(w * scale);
  big.height = Math.round(h * scale);
  big.getContext("2d")!.drawImage(img, 0, 0, big.width, big.height);

  // The widest 3:4 piece of the photo, from its middle.
  const cutW = Math.min(w, (h * THUMB_W) / THUMB_H);
  const cutH = (cutW * THUMB_H) / THUMB_W;
  const small = document.createElement("canvas");
  small.width = THUMB_W;
  small.height = THUMB_H;
  small.getContext("2d")!.drawImage(img, (w - cutW) / 2, (h - cutH) / 2, cutW, cutH, 0, 0, THUMB_W, THUMB_H);
  let thumb = small.toDataURL("image/jpeg", 0.72);
  if (thumb.length > MAX_THUMB_CHARS) thumb = small.toDataURL("image/jpeg", 0.5);
  if (thumb.length > MAX_THUMB_CHARS) throw new Error("thumbnail too large");

  return { full: await toBlob(big, "image/jpeg", 0.86), thumb };
}

/** Every photo, newest first. Null when they couldn't be read. */
export async function fetchPhotos(supabase: SupabaseClient<Database>): Promise<ProgressPhoto[] | null> {
  const { data, error } = await supabase
    .from("progress_photos")
    .select(COLUMNS)
    .order("date", { ascending: false })
    .order("created_at", { ascending: false });
  return error ? null : data;
}

/** Keeps a photo for a day. Null when it couldn't be saved; nothing is left behind if so. */
export async function addPhoto(
  supabase: SupabaseClient<Database>,
  userId: string,
  file: Blob,
  date: string,
  sessionId: string | null = null,
): Promise<ProgressPhoto | null> {
  let prepared: Awaited<ReturnType<typeof preparePhoto>>;
  try {
    prepared = await preparePhoto(file);
  } catch {
    return null;
  }
  const id = uuid();
  const path = `${userId}/${id}.jpg`;
  const up = await supabase.storage.from(BUCKET).upload(path, prepared.full, { contentType: "image/jpeg" });
  if (up.error) return null;
  const { data, error } = await supabase
    .from("progress_photos")
    .insert({ id, date, session_id: sessionId, path, thumb: prepared.thumb })
    .select(COLUMNS)
    .single();
  if (error || !data) {
    await supabase.storage.from(BUCKET).remove([path]);
    return null;
  }
  return data;
}

export async function removePhoto(supabase: SupabaseClient<Database>, photo: ProgressPhoto): Promise<boolean> {
  const { error } = await supabase.from("progress_photos").delete().eq("id", photo.id);
  if (error) return false;
  links.delete(photo.path);
  // The row is what the app goes by. A picture left behind is tidied when the account goes.
  await supabase.storage.from(BUCKET).remove([photo.path]);
  return true;
}

/** Links already asked for, so opening the same photo twice doesn't ask again. */
const links = new Map<string, { url: string; until: number }>();
const LINK_SECONDS = 60 * 60;

/** A link to the full picture that works for an hour. Null when it couldn't be made. */
export async function photoUrl(supabase: SupabaseClient<Database>, path: string): Promise<string | null> {
  const kept = links.get(path);
  if (kept && kept.until > Date.now()) return kept.url;
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, LINK_SECONDS);
  if (error || !data) return null;
  links.set(path, { url: data.signedUrl, until: Date.now() + (LINK_SECONDS - 300) * 1000 });
  return data.signedUrl;
}

/** The full picture itself, for drawing onto a share image. Null when it couldn't be fetched. */
export async function photoBlob(supabase: SupabaseClient<Database>, path: string): Promise<Blob | null> {
  const { data, error } = await supabase.storage.from(BUCKET).download(path);
  return error ? null : data;
}

/**
 * Removes every picture a person has stored, before their account is deleted: rows go with
 * the account, files in storage don't. False if any couldn't be removed.
 */
export async function removeAllPhotoFiles(supabase: SupabaseClient<Database>, userId: string): Promise<boolean> {
  for (;;) {
    const { data, error } = await supabase.storage.from(BUCKET).list(userId, { limit: 100 });
    if (error) return false;
    if (!data || data.length === 0) return true;
    const gone = await supabase.storage.from(BUCKET).remove(data.map((f) => `${userId}/${f.name}`));
    if (gone.error) return false;
  }
}
