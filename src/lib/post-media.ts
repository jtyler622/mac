/** Gets a photo or video ready to upload from the browser: smaller, checked, and without its location. */

const MAX_SIDE = 1600;
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
const MAX_VIDEO_SECONDS = 60;
const NUDITY_LIMIT = 0.8;

export type ReadyMedia =
  | { kind: "photo"; file: Blob; ext: "jpg" }
  | { kind: "video"; file: Blob; ext: "mp4" | "webm" | "mov"; poster: Blob };

/** Thrown with a sentence to show the person. */
export class MediaProblem extends Error {}

function draw(source: CanvasImageSource, width: number, height: number) {
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new MediaProblem("Your browser couldn't read that file.");
  ctx.fillStyle = "#fff"; // see-through PNGs get a white background
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

const toJpeg = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new MediaProblem("Your browser couldn't read that file."))), "image/jpeg", 0.85));

/** The same free on-device nudity check Sesh Rooms uses. If it can't load, posting still works; reports remain. */
async function looksNude(pictures: HTMLCanvasElement[]) {
  try {
    const [{ load }, { MobileNetV2Model }] = await Promise.all([import("nsfwjs/core"), import("nsfwjs/models/mobilenet_v2")]);
    await import("@tensorflow/tfjs");
    const model = await load("MobileNetV2", { modelDefinitions: [MobileNetV2Model] });
    try {
      for (const picture of pictures) {
        const preds = await model.classify(picture);
        const score = preds.filter((p) => p.className === "Porn" || p.className === "Hentai").reduce((s, p) => s + p.probability, 0);
        if (score > NUDITY_LIMIT) return true;
      }
    } finally {
      model.dispose();
    }
  } catch {
    // Old phone or blocked download.
  }
  return false;
}

const NUDE = "Our nudity check stopped that one. Posts keep clothes on. If it got it wrong, try a different shot.";

async function photo(file: File): Promise<ReadyMedia> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new MediaProblem("Your browser can't open that photo. Try a JPG or PNG.");
  }
  // Redrawing it also drops the hidden details phones save, like where the photo was taken.
  const canvas = draw(bitmap, bitmap.width, bitmap.height);
  bitmap.close();
  if (await looksNude([canvas])) throw new MediaProblem(NUDE);
  return { kind: "photo", file: await toJpeg(canvas), ext: "jpg" };
}

/** Blanks the GPS spot phones write into a video ("+42.4430-076.5019/"), leaving its length the same. */
export function blankLocation(bytes: Uint8Array) {
  const text = new TextDecoder("latin1").decode(bytes);
  for (const m of text.matchAll(/[+-]\d{2}\.\d{3,8}[+-]\d{3}\.\d{3,8}(?:[+-]\d{1,6}(?:\.\d{1,6})?)?\//g)) {
    for (let i = 0; i < m[0].length; i++) if (/\d/.test(m[0][i])) bytes[m.index + i] = 48;
  }
  return bytes;
}

const once = (el: HTMLVideoElement, event: "loadeddata" | "seeked") =>
  new Promise<void>((resolve, reject) => {
    const bad = () => reject(new MediaProblem("Your browser can't play that video. Try an MP4."));
    const timer = setTimeout(bad, 15_000);
    el.addEventListener(event, () => { clearTimeout(timer); resolve(); }, { once: true });
    el.addEventListener("error", () => { clearTimeout(timer); bad(); }, { once: true });
  });

async function video(file: File): Promise<ReadyMedia> {
  const ext = ({ "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov" } as const)[file.type as "video/mp4"];
  if (!ext) throw new MediaProblem("Videos need to be MP4, MOV or WebM.");
  if (file.size > MAX_VIDEO_BYTES) throw new MediaProblem("That video is over 50 MB. Try trimming it shorter.");
  const url = URL.createObjectURL(file);
  try {
    const el = document.createElement("video");
    el.muted = true;
    el.playsInline = true;
    el.preload = "auto";
    const loaded = once(el, "loadeddata");
    el.src = url;
    el.load();
    await loaded;
    const length = Number.isFinite(el.duration) ? el.duration : 0;
    if (length > MAX_VIDEO_SECONDS + 1) throw new MediaProblem("Videos can be up to 60 seconds. Try trimming it shorter.");
    if (!el.videoWidth) throw new MediaProblem("Your browser can't play that video. Try an MP4.");
    // Three moments: the first is the still frame on the card, and all of them get the nudity check.
    const shots: HTMLCanvasElement[] = [];
    for (const at of length ? [Math.min(0.5, length / 2), length / 2, length * 0.85] : [0.01]) {
      const seeked = once(el, "seeked");
      el.currentTime = at;
      await seeked;
      shots.push(draw(el, el.videoWidth, el.videoHeight));
    }
    if (await looksNude(shots)) throw new MediaProblem(NUDE);
    const clean = blankLocation(new Uint8Array(await file.arrayBuffer()));
    return { kind: "video", file: new Blob([clean as BlobPart], { type: file.type }), ext, poster: await toJpeg(shots[0]) };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const prepareMedia = (file: File): Promise<ReadyMedia> =>
  file.type.startsWith("video/") ? video(file) : photo(file);
