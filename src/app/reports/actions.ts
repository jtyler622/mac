"use server";

import { createClient } from "@/lib/supabase/server";
import { livekitReady, roomService } from "@/lib/livekit";
import { POST_BUCKET, postError } from "@/lib/posts";

/** warning: the action went through, but something around it needs a look. */
export type Result = { ok: true; warning?: string } | { error: string };
export type SeshAction = "dismiss" | "warn" | "remove" | "end_room" | "lockout";
export type PostAction = "keep" | "delete" | "delete_warn" | "delete_restrict";

// The database functions check that the person is a moderator or admin; nothing here trusts the browser.
const failed = (message: string | undefined): Result => ({ error: postError(message, "That didn't work. Try again.") });
const isGone = (e: unknown) => (e as { status?: number; code?: string })?.status === 404 || (e as { code?: string })?.code === "not_found";
const VIDEO_WARNING = "That's saved, but the video server didn't answer, so they may still be on the live video. Check the sesh.";

/** Closes ended rooms on the video server, and takes a person out of the ones still going. False if it didn't answer. */
async function clearVideo(ended: string[], person: string | null, rooms: string[]) {
  if (!livekitReady() || (!ended.length && !(person && rooms.length))) return true;
  const svc = roomService();
  const done = await Promise.allSettled([
    ...ended.map((r) => svc.deleteRoom(r)),
    ...(person ? rooms.filter((r) => !ended.includes(r)).map((r) => svc.removeParticipant(r, person)) : []),
  ]);
  return done.every((d) => d.status === "fulfilled" || isGone(d.reason));
}

/** A locked-out person could be in any live room, not only the one they were reported in. */
async function liveRooms() {
  if (!livekitReady()) return [];
  try {
    return (await roomService().listRooms()).map((r) => r.name);
  } catch {
    return null;
  }
}

export async function settleSesh(reports: number[], how: SeshAction, days: number | null, note: string): Promise<Result> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("settle_sesh_report", { reports, how, days, note: note || null });
  if (error) return failed(error.message);
  const done = (data as { person: string | null; room: string | null; ended: string[] }[])[0];
  if (!done || how === "dismiss" || how === "warn") return { ok: true };
  const rooms = how === "lockout" ? await liveRooms() : how === "remove" && done.room ? [done.room] : [];
  const clear = await clearVideo(done.ended, done.person, rooms ?? []);
  return rooms && clear ? { ok: true } : { ok: true, warning: VIDEO_WARNING };
}

export async function settlePost(post: number, comment: number | null, how: PostAction, note: string): Promise<Result> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("settle_post_report", { post, on_comment: comment, how, note: note || null });
  if (error) return failed(error.message);
  const done = (data as { person: string | null; files: string[]; ended: string[] }[])[0];
  if (done?.files.length) await supabase.storage.from(POST_BUCKET).remove(done.files).catch(() => null);
  if (how !== "delete_restrict" || !done) return { ok: true };
  const rooms = await liveRooms();
  const clear = await clearVideo(done.ended, done.person, rooms ?? []);
  return rooms && clear ? { ok: true } : { ok: true, warning: VIDEO_WARNING };
}

export async function settleMessage(message: number): Promise<Result> {
  const { error } = await (await createClient()).rpc("settle_message", { message });
  return error ? failed(error.message) : { ok: true };
}

export async function liftLockout(person: string): Promise<Result> {
  const { error } = await (await createClient()).rpc("lift_lockout", { them: person });
  return error ? failed(error.message) : { ok: true };
}
