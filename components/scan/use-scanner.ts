"use client";
import * as React from "react";

export type CameraStatus = "idle" | "starting" | "scanning" | "denied" | "unsupported";

interface Detector { detect(v: HTMLVideoElement): Promise<{ rawValue: string }[]> }
declare global { interface Window { BarcodeDetector?: new (o?: { formats: string[] }) => Detector } }

/**
 * Reads QR codes from the camera. Uses the browser's own BarcodeDetector where it exists and falls back
 * to @zxing/browser where it does not. Either way it reports a code once, then waits a moment before
 * reporting the same code again, so one label never fires twice.
 */
export function useQrScanner(active: boolean, onCode: (code: string) => void) {
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const [status, setStatus] = React.useState<CameraStatus>("idle");
  const onCodeRef = React.useRef(onCode);
  React.useEffect(() => { onCodeRef.current = onCode; }, [onCode]);

  React.useEffect(() => {
    if (!active) { setStatus("idle"); return; }
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) { setStatus("unsupported"); return; }
    let stopped = false;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controls: { stop(): void } | undefined;
    let last = { code: "", at: 0 };
    const report = (code: string) => {
      const now = Date.now();
      if (code === last.code && now - last.at < 2500) return;
      last = { code, at: now };
      onCodeRef.current(code);
    };

    (async () => {
      setStatus("starting");
      try {
        if (window.BarcodeDetector) {
          stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
          if (stopped) return stream.getTracks().forEach((t) => t.stop());
          const video = videoRef.current!;
          video.srcObject = stream;
          await video.play().catch(() => {});
          const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
          setStatus("scanning");
          const tick = async () => {
            if (stopped) return;
            try { const found = await detector.detect(video); if (found[0]?.rawValue) report(found[0].rawValue); } catch { /* a frame that cannot be read is skipped */ }
            timer = setTimeout(tick, 200);
          };
          tick();
        } else {
          const { BrowserQRCodeReader } = await import("@zxing/browser");
          if (stopped) return;
          const reader = new BrowserQRCodeReader(undefined, { delayBetweenScanAttempts: 200 });
          controls = await reader.decodeFromConstraints({ video: { facingMode: { ideal: "environment" } }, audio: false }, videoRef.current!, (result) => { if (result) report(result.getText()); });
          if (stopped) controls.stop(); else setStatus("scanning");
        }
      } catch (e) {
        if (!stopped) setStatus(e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "SecurityError") ? "denied" : "unsupported");
      }
    })();

    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      controls?.stop();
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [active]);

  return { videoRef, status };
}
