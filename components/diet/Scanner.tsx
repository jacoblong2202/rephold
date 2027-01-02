"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Camera, Check, Flashlight, FlashlightOff, ImagePlus, X } from "@/components/ui/icons";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Button, IconButton, Spinner } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { haptic } from "@/lib/haptics";
import { holdPage } from "@/lib/scrollLock";

/** What the screen says while it works. A meal takes a few seconds, so it gets steps. */
const STEPS = ["Finding the food", "Estimating portions", "Adding it up", "Taking longer than usual"];

/** Longest side of a photo taken here. The scan shrinks it further before sending. */
const SHOT_SIZE = 1600;

type Torch = MediaTrackConstraintSet & { torch?: boolean };

/**
 * The full-screen camera: one viewfinder, one button. The same screen shows the photo
 * while it is worked out, and stays behind the result as it rises. The live camera needs
 * a secure page; where there isn't one the app takes the photo with the phone's own
 * camera and this screen shows the wait.
 */
export function Scanner({
  open,
  live,
  still,
  working,
  done,
  notice,
  onRetake,
  onByHand,
  onShot,
  onLibrary,
  onPhoneCamera,
  onClose,
}: {
  open: boolean;
  /** Whether this page may use the camera directly. */
  live: boolean;
  /** The photo being analysed, shown in place of the camera. */
  still: string | null;
  /** Set while a scan is being worked out. */
  working: boolean;
  /** The answer is in and its sheet is rising over the photo. Nothing here can be tapped. */
  done: boolean;
  /** What to say over the photo when there was no food in it. */
  notice: { title: string; body: string } | null;
  onRetake: () => void;
  onByHand: () => void;
  onShot: (photo: File) => void;
  onLibrary: () => void;
  /** Take the photo with the phone's own camera instead, when this one can't start. */
  onPhoneCamera: () => void;
  onClose: () => void;
}) {
  const reduced = useReducedMotion();
  const panel = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const track = useRef<MediaStreamTrack | null>(null);
  const [camera, setCamera] = useState<"starting" | "live" | "blocked">("starting");
  const [torch, setTorch] = useState<"none" | "off" | "on">("none");
  const [flash, setFlash] = useState(0);
  const close = useEffectEvent(onClose);
  // How it was last showing, kept for the moment it leaves: with its result, or closed by hand.
  const [withResult, setWithResult] = useState(false);
  if (open && withResult !== done) setWithResult(done);

  const watching = open && live && !working && !done && !notice;

  // The usual manners of a modal: Escape closes it, the page behind holds still,
  // and focus goes back where it was.
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", onKey);
    const letGo = holdPage();
    const el = panel.current;
    el?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      letGo();
      // Not when something has opened over this and holds the focus itself.
      const active = document.activeElement;
      if (!active || active === document.body || el?.contains(active)) previous?.focus?.();
    };
  }, [open]);

  // The camera runs only while the viewfinder is on screen.
  useEffect(() => {
    if (!watching) return;
    let stream: MediaStream | null = null;
    let stopped = false;

    navigator.mediaDevices
      .getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      })
      .then(async (media) => {
        if (stopped) {
          media.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = media;
        const el = video.current;
        if (!el) return;
        el.srcObject = media;
        await el.play();
        if (stopped) return;
        const [first] = media.getVideoTracks();
        track.current = first ?? null;
        const able = first?.getCapabilities?.() as (MediaTrackCapabilities & { torch?: boolean }) | undefined;
        setTorch(able?.torch ? "off" : "none");
        setCamera("live");
      })
      .catch(() => {
        if (!stopped) setCamera("blocked");
      });

    return () => {
      stopped = true;
      track.current = null;
      stream?.getTracks().forEach((t) => t.stop());
      setCamera("starting");
      setTorch("none");
    };
  }, [watching]);

  function shoot() {
    const el = video.current;
    if (!el || !el.videoWidth || !el.videoHeight) return;
    const scale = Math.min(1, SHOT_SIZE / Math.max(el.videoWidth, el.videoHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(el.videoWidth * scale);
    canvas.height = Math.round(el.videoHeight * scale);
    canvas.getContext("2d")!.drawImage(el, 0, 0, canvas.width, canvas.height);
    haptic("medium");
    setFlash((n) => n + 1);
    canvas.toBlob(
      (blob) => {
        if (blob) onShot(new File([blob], "scan.jpg", { type: "image/jpeg" }));
      },
      "image/jpeg",
      0.9,
    );
  }

  function toggleTorch() {
    const next = torch === "on" ? "off" : "on";
    track.current
      ?.applyConstraints({ advanced: [{ torch: next === "on" } as Torch] })
      .then(() => setTorch(next))
      .catch(() => setTorch("none"));
  }

  const ready = camera === "live";

  return (
    // Closed by hand it slides away. Closed with its result, it fades out under the sheet.
    <AnimatePresence custom={withResult}>
      {open ? (
        <motion.div
          ref={panel}
          role="dialog"
          aria-modal="true"
          aria-label="Camera"
          tabIndex={-1}
          inert={done}
          className="fixed inset-0 z-50 mx-auto flex w-full max-w-[430px] flex-col overflow-hidden bg-black !outline-none"
          custom={withResult}
          variants={{
            hidden: reduced ? { opacity: 0 } : { y: "100%" },
            shown: reduced ? { opacity: 1 } : { y: 0, opacity: 1 },
            gone: (fade: boolean) =>
              reduced || fade
                ? { opacity: 0, transition: { duration: 0.22 } }
                : { y: "100%" },
          }}
          initial="hidden"
          animate="shown"
          exit="gone"
          transition={{ type: "spring", stiffness: 380, damping: 40 }}
        >
          {/* The picture: the camera, or the photo being worked on. */}
          {still ? (
            // eslint-disable-next-line @next/next/no-img-element -- a photo held in memory on the device
            <img
              src={still}
              alt=""
              className={cn("absolute inset-0 size-full object-cover", working && "still-breathe")}
            />
          ) : live && !working ? (
            <video
              ref={video}
              className={cn(
                "absolute inset-0 size-full object-cover transition-opacity duration-300",
                ready ? "opacity-100" : "opacity-0",
              )}
              playsInline
              muted
              aria-label="Camera view"
            />
          ) : null}
          {/* Scrims keep the controls readable over any picture. */}
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-black/70 to-transparent"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-80 bg-gradient-to-t from-black/85 via-black/50 to-transparent"
            aria-hidden="true"
          />
          {still && (working || notice) ? (
            <div
              className={cn(
                "pointer-events-none absolute inset-0 transition-colors duration-300",
                notice ? "bg-black/55" : "bg-black/25",
              )}
              aria-hidden="true"
            />
          ) : null}

          <div className="safe-top relative flex items-center justify-between px-5">
            <IconButton glass label={working ? "Hide the camera" : "Close the camera"} onClick={onClose}>
              <X className="size-5" aria-hidden="true" />
            </IconButton>
            {torch !== "none" && !working && !done && !notice ? (
              <IconButton
                glass
                label={torch === "on" ? "Turn the light off" : "Turn the light on"}
                aria-pressed={torch === "on"}
                onClick={toggleTorch}
                className={torch === "on" ? "text-accent" : undefined}
              >
                {torch === "on" ? (
                  <Flashlight className="size-5" aria-hidden="true" />
                ) : (
                  <FlashlightOff className="size-5" aria-hidden="true" />
                )}
              </IconButton>
            ) : null}
          </div>

          {/* The guide frame: where to put the plate, then where the scan is looking. */}
          <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center gap-5 px-5">
            {notice ? (
              <motion.div
                className="glass w-full space-y-4 rounded-card p-5 text-center"
                role="alert"
                initial={{ opacity: 0, y: 14, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: "spring", stiffness: 380, damping: 32 }}
              >
                <div className="space-y-1">
                  <p className="text-title2 font-semibold tracking-tight">{notice.title}</p>
                  <p className="text-callout text-ink-2">{notice.body}</p>
                </div>
                <div className="space-y-2">
                  <Button variant="primary" className="w-full" onClick={onRetake}>
                    <Camera className="size-[18px]" aria-hidden="true" />
                    Take another photo
                  </Button>
                  <div className="grid grid-cols-2 gap-2">
                    <Button size="sm" onClick={onLibrary}>
                      Choose photo
                    </Button>
                    <Button size="sm" onClick={onByHand}>
                      Add by hand
                    </Button>
                  </div>
                </div>
              </motion.div>
            ) : camera === "blocked" && !working ? (
              <div className="glass w-full space-y-3 rounded-card p-5 text-center">
                <p className="text-headline font-semibold">The camera isn&apos;t available here</p>
                <p className="text-callout text-ink-2">
                  It may be switched off for this app in your phone&apos;s settings. You can still take the photo with
                  the phone&apos;s own camera.
                </p>
                <Button variant="primary" className="w-full" onClick={onPhoneCamera}>
                  Open the phone&apos;s camera
                </Button>
              </div>
            ) : (
              <>
                <motion.div
                  // The shadow keeps white corners visible over a white plate.
                  className="relative aspect-square max-h-full w-[78%] [filter:drop-shadow(0_0_5px_rgb(0_0_0/0.5))]"
                  // The frame closes in a touch when the photo is taken, and again when the answer lands.
                  animate={reduced ? undefined : { scale: done ? 0.9 : working ? 0.96 : 1 }}
                  transition={{ type: "spring", stiffness: 300, damping: 24 }}
                  aria-hidden="true"
                >
                  <Corners lit={working || done} />
                  {done ? (
                    <span className="absolute inset-0 grid place-items-center">
                      <span className="pop-in grid size-16 place-items-center rounded-full bg-accent text-on-hue shadow-[0_0_40px_color-mix(in_oklab,var(--color-accent)_55%,transparent)]">
                        <Check className="size-8" strokeWidth={3} />
                      </span>
                    </span>
                  ) : null}
                  {working && !reduced ? (
                    <motion.div
                      className="absolute inset-x-3 h-px bg-accent shadow-[0_0_18px_4px_color-mix(in_oklab,var(--color-accent)_55%,transparent)]"
                      initial={{ top: "6%" }}
                      animate={{ top: "94%" }}
                      transition={{ duration: 1.6, ease: "easeInOut", repeat: Infinity, repeatType: "reverse" }}
                    />
                  ) : null}
                  {live && !working && camera === "starting" ? (
                    <div className="absolute inset-0 grid place-items-center">
                      <Spinner />
                    </div>
                  ) : null}
                </motion.div>
                {working ? (
                  <Working />
                ) : done ? null : (
                  <p
                    className="rounded-full bg-black/55 px-3.5 py-2 text-center text-callout font-medium text-white"
                    role="status"
                  >
                    {camera === "starting" ? "Starting the camera" : "Fit the whole plate in the frame"}
                  </p>
                )}
              </>
            )}
          </div>

          {notice || done ? (
            <div style={{ height: "calc(env(safe-area-inset-bottom) + 28px)" }} aria-hidden="true" />
          ) : working ? (
            <div
              className="relative px-5 text-center"
              style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 28px)" }}
            >
              <p className="text-caption text-white/60">You can close this. It carries on in your log.</p>
            </div>
          ) : (
            <div
              className="relative px-5"
              style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 24px)" }}
            >
              <div className="grid grid-cols-3 items-center">
                <div className="justify-self-start">
                  <IconButton glass label="Choose a photo" onClick={onLibrary} className="size-[52px]">
                    <ImagePlus className="size-5" aria-hidden="true" />
                  </IconButton>
                </div>
                <button
                  type="button"
                  aria-label="Take the photo"
                  disabled={!ready}
                  onClick={shoot}
                  className="pressable grid size-[76px] place-items-center justify-self-center rounded-full border-[3px] border-white disabled:opacity-40"
                >
                  <span className="size-[60px] rounded-full bg-accent" />
                </button>
              </div>
            </div>
          )}

          {/* A blink of white, the way a shutter looks. */}
          <AnimatePresence>
            {flash > 0 && !reduced ? (
              <motion.div
                key={flash}
                className="pointer-events-none absolute inset-0 bg-white"
                initial={{ opacity: 0.7 }}
                animate={{ opacity: 0 }}
                transition={{ duration: 0.28 }}
                aria-hidden="true"
              />
            ) : null}
          </AnimatePresence>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

/** Four rounded corners. They turn the accent colour while a scan is being worked out. */
function Corners({ lit }: { lit: boolean }) {
  const base = cn(
    "absolute size-11 border-[3px] transition-colors duration-300",
    lit ? "border-accent" : "border-white",
  );
  return (
    <>
      <span className={cn(base, "left-0 top-0 rounded-tl-[26px] border-b-0 border-r-0")} />
      <span className={cn(base, "right-0 top-0 rounded-tr-[26px] border-b-0 border-l-0")} />
      <span className={cn(base, "bottom-0 left-0 rounded-bl-[26px] border-r-0 border-t-0")} />
      <span className={cn(base, "bottom-0 right-0 rounded-br-[26px] border-l-0 border-t-0")} />
    </>
  );
}

/** The line under the frame while a scan runs, stepping through what is happening. */
function Working() {
  const steps = STEPS;
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (step >= steps.length - 1) return;
    const timer = window.setTimeout(() => setStep((n) => n + 1), step === steps.length - 2 ? 7000 : 2200);
    return () => window.clearTimeout(timer);
  }, [step, steps.length]);

  return (
    <div className="glass flex min-h-11 items-center gap-2.5 rounded-full px-4" role="status">
      <Spinner className="size-4" />
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={step}
          className="text-callout font-semibold"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.18 }}
        >
          {steps[step]}
        </motion.span>
      </AnimatePresence>
    </div>
  );
}
