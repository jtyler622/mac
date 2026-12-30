"use client";

import { useEffect, useRef, useState } from "react";
import type { ScanResult } from "@/lib/scan/coa";
import { cut, readQr, readQrInPhoto, warmUpQr } from "@/lib/scan/qr";
import { scanFeatures, scanLabelPhoto, scanPackageLink } from "@/app/journal/scan-actions";

type Status = { kind: "idle" } | { kind: "camera" } | { kind: "reading"; what: string } | { kind: "error"; message: string };

/** Shrinks a photo to at most 1600px wide or tall, as a JPEG, so it uploads fast. */
async function shrink(bitmap: ImageBitmap): Promise<Blob> {
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise<Blob>((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error("photo"))), "image/jpeg", 0.85));
}

/** Zooms in 2x and keeps focusing, where the phone allows it: codes on jars are tiny. */
async function sharpen(track: MediaStreamTrack | undefined) {
  const can = track?.getCapabilities?.() as { zoom?: { min: number; max: number }; focusMode?: string[] } | undefined;
  const wants: Record<string, unknown>[] = [];
  if (can?.zoom && can.zoom.max >= 1.5) wants.push({ zoom: Math.max(can.zoom.min, Math.min(2, can.zoom.max)) });
  if (can?.focusMode?.includes("continuous")) wants.push({ focusMode: "continuous" });
  for (const w of wants) await track!.applyConstraints({ advanced: [w as MediaTrackConstraintSet] }).catch(() => {});
}

export default function PackageScan({ onResult, onStart }: { onResult: (r: ScanResult) => void; onStart?: () => void }) {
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
    let turn = 0;
    warmUpQr();

    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false,
        });
        if (stopped) return stream.getTracks().forEach((t) => t.stop());
        streamRef.current = stream;
        const video = videoRef.current!;
        video.srcObject = stream;
        await video.play();
        await sharpen(stream.getVideoTracks()[0]);
      } catch {
        if (!stopped) setStatus({ kind: "error", message: "We couldn't open your camera. Allow camera access, or use a photo instead." });
        return;
      }
      const tick = async () => {
        if (stopped) return;
        const video = videoRef.current;
        if (video && video.videoWidth) {
          // Mostly the middle of the picture at full sharpness (where the dashed frame is), then the whole picture.
          const w = video.videoWidth;
          const h = video.videoHeight;
          const side = Math.min(w, h) * (turn % 3 === 1 ? 0.5 : 0.8);
          const image = turn++ % 3 === 2
            ? cut(video, 0, 0, w, h, 1920, canvas)
            : cut(video, (w - side) / 2, (h - side) / 2, side, side, 1000, canvas);
          const found = await readQr(image);
          if (stopped) return;
          if (found) {
            stopped = true;
            readLink(found);
            return;
          }
        }
        timer = setTimeout(tick, 120);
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
    onStart?.();
    setStatus({ kind: "reading", what: "Looking at your photo…" });
    try {
      const bitmap = await createImageBitmap(file);
      const qr = await readQrInPhoto(bitmap, bitmap.width, bitmap.height);
      if (qr) return readLink(qr);
      if (!labelPhotos) {
        setStatus({ kind: "error", message: "We couldn't find a QR code in that photo. Hold it flat to the camera in good light, with the code in focus." });
        return;
      }
      setStatus({ kind: "reading", what: "Reading the label…" });
      const form = new FormData();
      form.append("photo", new File([await shrink(bitmap)], "label.jpg", { type: "image/jpeg" }));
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
          <p className="small">Point at the QR code on the package (the one for lab results). Fill the dashed box, about a hand away.</p>
          <button type="button" className="button-ghost" onClick={() => { stopCamera(); setStatus({ kind: "idle" }); }}>Cancel</button>
        </div>
      ) : (
        <div className="pkg-scan-buttons">
          <button type="button" className="chip cloud-chip pkg-scan-btn" onClick={() => { onStart?.(); setStatus({ kind: "camera" }); }} disabled={status.kind === "reading"}>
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
