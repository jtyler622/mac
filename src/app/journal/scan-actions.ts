"use server";

import { createClient } from "@/lib/supabase/server";
import { aiReady, readLabelPhoto, readPackageLink, type ScanResult } from "@/lib/scan/coa";

type Answer = { result?: ScanResult; error?: string };

async function signedIn() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return Boolean(data?.claims);
}

/** Reads the lab report a package's QR code links to. */
export async function scanPackageLink(link: string): Promise<Answer> {
  if (!(await signedIn())) return { error: "Please sign in again." };
  if (typeof link !== "string" || link.length > 2000) return { error: "That QR code isn't a web link." };
  try {
    return { result: await readPackageLink(link.trim()) };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "We couldn't open that link." };
  }
}

/** Reads a photo of the package label (needs the AI key on the server). */
export async function scanLabelPhoto(form: FormData): Promise<Answer> {
  if (!(await signedIn())) return { error: "Please sign in again." };
  if (!aiReady()) return { error: "Reading label photos isn't switched on yet. Scan the QR code instead." };
  const file = form.get("photo");
  if (!(file instanceof File) || file.size === 0) return { error: "Pick a photo." };
  if (file.size > 5 * 1024 * 1024) return { error: "That photo is too big (5 MB max)." };
  const type = file.type as "image/jpeg" | "image/png" | "image/webp";
  if (!["image/jpeg", "image/png", "image/webp"].includes(type)) return { error: "Use a JPG, PNG or WebP photo." };
  const result = await readLabelPhoto(Buffer.from(await file.arrayBuffer()), type);
  return result ? { result } : { error: "We couldn't read that label. Try a sharper photo, or scan the QR code." };
}

export async function scanFeatures() {
  return { labelPhotos: aiReady() };
}
