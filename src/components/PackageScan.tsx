"use client";

import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import type { ScanResult } from "@/lib/scan/coa";
import { scanFeatures, scanLabelPhoto, scanPackageLink } from "@/app/journal/scan-actions";

type Status = { kind: "idle" } | { kind: "camera" } | { kind: "reading"; what: string } | { kind: "error"; message: string };

/** Shrinks a photo to at most 1600px wide or tall, as a JPEG, so it uploads fast. */
async function shrink(file: File): Promise<{ blob: Blob; image: ImageData }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob>((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error("photo"))), "image/jpeg", 0.85));
  return { blob, image };
}

export default function PackageScan({ onResult }: { onResult: (r: ScanResult) => void }) {
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [labelPhotos, setLabelPhotos] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const photoRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    scanFeatures().then((f) => setLabelPhotos(f.labelPhotos)).catch(() => {});
    return () => streamRef.current?.getTracks().forEach((t) => t.stop());
  }, []);

  function stopCamera() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }

  async function readLink(link: string) {
    stopCamera();
    if (!/^https?:\/\//i.test(link)) {
      setStatus({ kind: "error", message: "That code isn't a web link. Look for the QR code that leads to the lab results." });
      return;
    }
    setStatus({ kind: "reading", what: "Reading the lab report…" });
    const answer = await scanPackageLink(link).catch(() => ({ error: "We couldn't reach the lab report. Try again." }) as { error: string; result?: undefined });
    if (answer.result) {
      setStatus({ kind: "idle" });
      onResult(answer.result);
    } else setStatus({ kind: "error", message: answer.error ?? "Something went wrong." });
  }

  // Live camera: look for a QR code a few times a second.
  useEffect(() => {
    if (status.kind !== "camera") return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const canvas = document.createElement("canvas");
    const Detector = (globalThis as unknown as { BarcodeDetector?: new (o: object) => { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> } }).BarcodeDetector;
    const detector = Detector ? new Detector({ formats: ["qr_code"] }) : null;

    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        if (stopped) return stream.getTracks().forEach((t) => t.stop());
        streamRef.current = stream;
        const video = videoRef.current!;
        video.srcObject = stream;
        await video.play();
      } catch {
        if (!stopped) setStatus({ kind: "error", message: "We couldn't open your camera. Allow camera access, or use a photo instead." });
        return;
      }
      const tick = async () => {
        if (stopped) return;
        const video = videoRef.current;
        if (video && video.videoWidth) {
          let found: string | null = null;
          if (detector) {
            const codes = await detector.detect(video).catch(() => []);
            found = codes[0]?.rawValue ?? null;
          } else {
            const scale = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight));
            canvas.width = Math.round(video.videoWidth * scale);
            canvas.height = Math.round(video.videoHeight * scale);
            const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
            found = jsQR(img.data, img.width, img.height)?.data ?? null;
          }
          if (found) {
            stopped = true;
            readLink(found);
            return;
          }
        }
        timer = setTimeout(tick, 250);
      };
      tick();
    })();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
    // readLink only changes state; it doesn't need to restart the camera.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status.kind]);

  async function fromPhoto(file: File | undefined) {
    if (!file) return;
    setStatus({ kind: "reading", what: "Looking at your photo…" });
    try {
      const { blob, image } = await shrink(file);
      const qr = jsQR(image.data, image.width, image.height)?.data;
      if (qr) return readLink(qr);
      if (!labelPhotos) {
        setStatus({ kind: "error", message: "We couldn't find a QR code in that photo. Get closer so the code fills more of the picture." });
        return;
      }
      setStatus({ kind: "reading", what: "Reading the label…" });
      const form = new FormData();
      form.append("photo", new File([blob], "label.jpg", { type: "image/jpeg" }));
      const answer = await scanLabelPhoto(form);
      if (answer.result) {
        setStatus({ kind: "idle" });
        onResult(answer.result);
      } else setStatus({ kind: "error", message: answer.error ?? "Something went wrong." });
    } catch {
      setStatus({ kind: "error", message: "We couldn't open that photo." });
    } finally {
      if (photoRef.current) photoRef.current.value = "";
    }
  }

  return (
    <div className="pkg-scan">
      {status.kind === "camera" ? (
        <div className="pkg-scan-camera">
          <video ref={videoRef} playsInline muted aria-label="Camera" />
          <span className="pkg-scan-frame" aria-hidden="true" />
          <p className="small">Point at the QR code on the package (the one for lab results).</p>
          <button type="button" className="button-ghost" onClick={() => { stopCamera(); setStatus({ kind: "idle" }); }}>Cancel</button>
        </div>
      ) : (
        <div className="pkg-scan-buttons">
          <button type="button" className="chip cloud-chip pkg-scan-btn" onClick={() => setStatus({ kind: "camera" })} disabled={status.kind === "reading"}>
            📷 Scan package
          </button>
          <button type="button" className="chip cloud-chip pkg-scan-btn" onClick={() => photoRef.current?.click()} disabled={status.kind === "reading"}>
            🖼️ {labelPhotos ? "Photo of label" : "Photo of QR code"}
          </button>
          <input ref={photoRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => fromPhoto(e.target.files?.[0])} />
        </div>
      )}
      {status.kind === "reading" && <p className="log-hint" role="status">{status.what}</p>}
      {status.kind === "error" && <p className="form-error small" role="alert">{status.message}</p>}
    </div>
  );
}
