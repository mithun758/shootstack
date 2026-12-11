"use client";
import * as React from "react";
import { Camera, ImagePlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PhotoGuideOverlay } from "@/components/ui/scan";
import { duration } from "@/components/motion/presets";
import { motion } from "motion/react";

const MAX_EDGE = 1600;

/** Phone photos are several MB. Scale to a sensible size and send a JPEG, so uploads are quick on a warehouse connection. */
export async function toJpeg(source: ImageBitmap | HTMLVideoElement, name: string): Promise<File> {
  const w = source instanceof HTMLVideoElement ? source.videoWidth : source.width;
  const h = source instanceof HTMLVideoElement ? source.videoHeight : source.height;
  const scale = Math.min(1, MAX_EDGE / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
  canvas.getContext("2d")!.drawImage(source, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.82));
  if (!blob) throw new Error("Could not read that photo.");
  return new File([blob], name, { type: "image/jpeg" });
}

/**
 * Full-screen camera with the outline for this shot laid over it, so every photo of an item is framed the
 * same way. Where there is no live camera it offers the phone's own camera app or a file instead.
 */
export function PhotoCapture({ shot, onCapture, onCancel }: { shot: { key: string; label: string; help: string }; onCapture: (file: File) => void; onCancel: () => void }) {
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const [live, setLive] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string>();

  React.useEffect(() => {
    let stream: MediaStream | null = null; let stopped = false;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) return;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 } }, audio: false });
        if (stopped) return stream.getTracks().forEach((t) => t.stop());
        videoRef.current!.srcObject = stream; await videoRef.current!.play().catch(() => {}); setLive(true);
      } catch { /* no camera or no permission: the file route below still works */ }
    })();
    return () => { stopped = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, []);

  async function snap() {
    if (!videoRef.current || busy) return;
    setBusy(true); setError(undefined);
    try { onCapture(await toJpeg(videoRef.current, `${shot.key}.jpg`)); } catch { setError("That did not work. Try again."); setBusy(false); }
  }
  async function fromFile(f?: File) {
    if (!f) return;
    setBusy(true); setError(undefined);
    try { onCapture(await toJpeg(await createImageBitmap(f), `${shot.key}.jpg`)); } catch { setError("We could not read that photo. Try another."); setBusy(false); }
  }

  return (
    <motion.div role="dialog" aria-modal="true" aria-label={`Take the ${shot.label.toLowerCase()} photo`} className="fixed inset-0 z-50 flex flex-col bg-[#000]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: duration.quick }}>
      <div className="flex items-center justify-between px-4 py-3 text-white">
        <div><p className="text-base font-semibold">{shot.label}</p><p className="text-sm text-white/80">{shot.help}</p></div>
        <button type="button" onClick={onCancel} aria-label="Close camera" className="flex size-14 items-center justify-center rounded-full bg-white/10"><X size={24} strokeWidth={1.5} aria-hidden /></button>
      </div>
      <div className="relative min-h-0 flex-1">
        <video ref={videoRef} playsInline muted className="size-full object-cover" aria-hidden />
        {live && <div className="absolute inset-0 text-white"><PhotoGuideOverlay shot={shot.key} label={`${shot.label} view`} /></div>}
        {!live && <div className="absolute inset-0 flex items-center justify-center p-8 text-center text-white/80"><p>No live camera here. Use your phone&apos;s camera or choose a photo.</p></div>}
      </div>
      {error && <p role="alert" className="bg-black px-4 py-2 text-center text-sm text-white">{error}</p>}
      <div className="flex items-center justify-center gap-4 bg-black px-4 py-5">
        <input ref={fileRef} type="file" accept="image/*" capture="environment" className="sr-only" aria-label={`Choose or take the ${shot.label.toLowerCase()} photo`} onChange={(e) => fromFile(e.target.files?.[0])} />
        <Button size="lg" onClick={() => fileRef.current?.click()} disabled={busy}><ImagePlus size={20} strokeWidth={1.5} aria-hidden />{live ? "Choose photo" : "Take or choose photo"}</Button>
        {live && <button type="button" onClick={snap} disabled={busy} aria-label="Take photo" className="flex size-[72px] items-center justify-center rounded-full border-4 border-white bg-white/20 text-white active:scale-95 disabled:opacity-50"><Camera size={28} strokeWidth={1.5} aria-hidden /></button>}
      </div>
    </motion.div>
  );
}
