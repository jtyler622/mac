"use client";

import jsQR from "jsqr";

/**
 * Finds a QR code in a picture. iPhones have no built-in reader for websites, so this uses ZXing (its
 * file is served from our own site), which copes with small, tilted, blurry codes on curved jars far
 * better than jsQR. jsQR stays as the backup for when ZXing can't load.
 */
type Reader = (image: ImageData) => Promise<string | null>;
let loading: Promise<Reader> | null = null;

const backup: Reader = async (image) => jsQR(image.data, image.width, image.height)?.data || null;

async function load(): Promise<Reader> {
  try {
    const { prepareZXingModule, readBarcodes } = await import("zxing-wasm/reader");
    const wasm = new URL("zxing-wasm/reader/zxing_reader.wasm", import.meta.url).toString();
    await prepareZXingModule({
      overrides: { locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? wasm : prefix + path) },
      fireImmediately: true,
    });
    return async (image) => {
      const codes = await readBarcodes(image, { formats: ["QRCode"], tryHarder: true, maxNumberOfSymbols: 4 });
      const texts = codes.filter((c) => c.isValid && c.text).map((c) => c.text);
      // A package can carry several codes: the web link is the one that leads to lab results.
      return texts.find((t) => /^https?:\/\//i.test(t)) ?? texts[0] ?? null;
    };
  } catch (e) {
    console.error("QR reader didn't load, using the backup", e);
    return backup;
  }
}

export function warmUpQr(): Promise<Reader> {
  return (loading ??= load());
}

export async function readQr(image: ImageData): Promise<string | null> {
  const read = await warmUpQr();
  return (await read(image).catch(() => null)) ?? null;
}

/** Copies part of a picture at up to `max` pixels a side. Small parts are enlarged up to 2x, which helps tiny codes. */
export function cut(
  source: CanvasImageSource, x: number, y: number, w: number, h: number, max: number, canvas: HTMLCanvasElement,
): ImageData {
  const scale = Math.min(2, max / Math.max(w, h));
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(source, x, y, w, h, 0, 0, canvas.width, canvas.height);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

/** Looks for a code in a whole photo first, then closer and closer in on overlapping parts of it. */
export async function readQrInPhoto(source: CanvasImageSource, width: number, height: number): Promise<string | null> {
  const canvas = document.createElement("canvas");
  for (const max of [1600, 3200]) {
    if (max > 1600 && Math.max(width, height) <= 1600) break;
    const found = await readQr(cut(source, 0, 0, width, height, max, canvas));
    if (found) return found;
  }
  for (const part of [1 / 2, 1 / 3]) {
    const w = width * part;
    const h = height * part;
    const steps = Math.round((1 / part - 1) * 2);
    // Middle of the photo first: that's where people aim.
    const spots = Array.from({ length: (steps + 1) ** 2 }, (_, i) => [i % (steps + 1), Math.floor(i / (steps + 1))])
      .sort((a, b) => Math.hypot(a[0] - steps / 2, a[1] - steps / 2) - Math.hypot(b[0] - steps / 2, b[1] - steps / 2));
    for (const [cx, cy] of spots) {
      const found = await readQr(cut(source, (cx / 2) * w, (cy / 2) * h, w, h, 1400, canvas));
      if (found) return found;
    }
  }
  return null;
}
