/**
 * Getting a picture out of the app: to the phone's share sheet (Instagram, Messages, Save
 * Image), or onto the clipboard to paste into a story as a sticker. Inside the phone app the
 * page can't do either itself, so it hands the picture to the shell and waits to hear back.
 */
export type Delivered = "done" | "cancelled" | "failed";

type Bridge = { postMessage: (message: string) => void };
type PhoneWindow = { ReactNativeWebView?: Bridge; RepHoldNative?: { share?: boolean } };

/** The shell, when it is one that knows how to share pictures. */
function shell(): Bridge | null {
  if (typeof window === "undefined") return null;
  const phone = window as unknown as PhoneWindow;
  return phone.RepHoldNative?.share && phone.ReactNativeWebView ? phone.ReactNativeWebView : null;
}

const REPLY = "rephold:share";
/** The share sheet can stay open as long as the person likes. Copying is quick. */
const WAIT_MS = { share: 120_000, copy: 8_000 };

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error("unreadable"));
    reader.readAsDataURL(blob);
  });
}

let asks = 0;

async function askShell(bridge: Bridge, how: "share" | "copy", blob: Blob, name: string): Promise<Delivered> {
  const id = ++asks;
  const data = await toBase64(blob);
  return new Promise((resolve) => {
    const done = (result: Delivered) => {
      window.removeEventListener(REPLY, onReply);
      clearTimeout(timer);
      resolve(result);
    };
    const onReply = (event: Event) => {
      const detail = (event as CustomEvent<{ id?: unknown; ok?: unknown }>).detail;
      if (detail?.id === id) done(detail.ok === true ? "done" : "failed");
    };
    // No answer means the sheet was left open or the shell is an older one: don't call it a failure.
    const timer = setTimeout(() => done("done"), WAIT_MS[how]);
    window.addEventListener(REPLY, onReply);
    bridge.postMessage(JSON.stringify({ type: `${how}-image`, id, name, mime: blob.type, data }));
  });
}

function download(blob: Blob, name: string): Delivered {
  try {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return "done";
  } catch {
    return "failed";
  }
}

/** Whether this browser has a share sheet that takes pictures. Without one, sharing is a download. */
export function canShareFiles(): boolean {
  if (shell()) return true;
  if (typeof navigator === "undefined") return false;
  try {
    const probe = new File([new Uint8Array(1)], "probe.png", { type: "image/png" });
    return Boolean(navigator.canShare?.({ files: [probe] }));
  } catch {
    return false;
  }
}

/** Whether a picture can be put on the clipboard here. */
export function canCopyImage(): boolean {
  if (shell()) return true;
  if (typeof navigator === "undefined") return false;
  return typeof ClipboardItem !== "undefined" && Boolean(navigator.clipboard?.write);
}

/** Opens the share sheet with the picture, or downloads it where there isn't one. */
export async function shareImage(blob: Blob, name: string): Promise<Delivered> {
  const bridge = shell();
  if (bridge) return askShell(bridge, "share", blob, name);
  try {
    const file = new File([blob], name, { type: blob.type });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] });
      return "done";
    }
  } catch (error) {
    // Closing the share sheet without choosing is not a failure.
    if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
    return "failed";
  }
  return download(blob, name);
}

/** Puts a PNG on the clipboard, ready to paste into a story. */
export async function copyImage(blob: Blob, name: string): Promise<Delivered> {
  const bridge = shell();
  if (bridge) return askShell(bridge, "copy", blob, name);
  try {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    return "done";
  } catch {
    return "failed";
  }
}
