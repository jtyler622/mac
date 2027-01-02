"use server";

import { DataPacket_Kind } from "livekit-server-sdk";
import { createClient } from "@/lib/supabase/server";
import { isOnCamera, joinToken, listPeople, livekitReady, livekitUrl, MAX_ON_CAMERA, roomService, trackOf } from "@/lib/livekit";

type Fail = { error: string };

/** Turns a database error into the sentence to show. Our functions raise readable reasons. */
const reason = (msg: string | undefined, fallback: string) => {
  const m = (msg ?? "").trim();
  if (!m) return fallback;
  // Supabase passes our raise messages through as-is; anything technical gets the fallback.
  return /violates|syntax|function|permission denied|column|relation/i.test(m) ? `${fallback} (${m})` : m;
};

async function signedIn() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return { supabase, uid: (data?.claims?.sub as string | undefined) ?? null };
}

// ---------- Starting a room ----------

export async function startRoom(title: string, topicId: number, invitees: string[], makePrivate = true): Promise<{ id: string } | Fail> {
  const { supabase, uid } = await signedIn();
  if (!uid) return { error: "Please sign in again." };
  const { data, error } = await supabase.rpc("start_sesh_room", {
    room_title: title,
    topic: topicId,
    invitees: invitees.slice(0, 60),
  });
  if (error || !data) return { error: reason(error?.message, "We couldn't start your Sesh Room. Please try again.") };
  // Open seshes (JT 2026-12-30): any member can come in to watch and chat. Rooms start private, then open up.
  if (!makePrivate) await supabase.rpc("set_room_privacy", { room: String(data), make_private: false });
  return { id: String(data) };
}

export async function inviteToRoom(roomId: string, userId: string): Promise<{ result: string } | Fail> {
  const { supabase, uid } = await signedIn();
  if (!uid) return { error: "Please sign in again." };
  const { data, error } = await supabase.rpc("invite_to_room", { room: roomId, them: userId });
  if (error) return { error: reason(error.message, "We couldn't send that invite.") };
  return { result: String(data) };
}

export async function updateRoom(roomId: string, title: string, topicId: number): Promise<{ ok: true } | Fail> {
  const { supabase } = await signedIn();
  const { error } = await supabase.rpc("update_sesh_room", { room: roomId, room_title: title, topic: topicId });
  return error ? { error: reason(error.message, "We couldn't save that.") } : { ok: true };
}

// ---------- Joining ----------

export type JoinPass = { token: string; url: string; onCamera: boolean; role: "host" | "cohost" | "guest" | "viewer"; full: boolean };

const JOIN_REFUSALS: Record<string, string> = {
  not_found: "This Sesh Room doesn't exist.",
  ended: "This Sesh Room has ended.",
  not_invited: "This Sesh Room is private. Ask the host to invite you.",
  kicked: "The host removed you from this Sesh Room.",
  banned: "You can't join this host's Sesh Rooms.",
  locked_out: "You can't join Sesh Rooms right now because of recent bans.",
  paused: "This sesh can't take new people right now. We're at this month's free video limit.",
};

/** Open seshes: at most this many people in one room (the cap keeps the free video minutes safe). */
const OPEN_ROOM_MAX = 25;

export async function setRoomPrivacy(roomId: string, makePrivate: boolean): Promise<{ ok: true } | Fail> {
  const { supabase } = await signedIn();
  const { error } = await supabase.rpc("set_room_privacy", { room: roomId, make_private: makePrivate });
  return error ? { error: reason(error.message, "We couldn't change that.") } : { ok: true };
}

/** A pass into the LiveKit room. Asks for a camera spot; you watch instead if 8 are already on. */
export async function getJoinPass(roomId: string, wantCamera: boolean): Promise<JoinPass | Fail> {
  if (!livekitReady()) return { error: "Live video isn't switched on yet (the LiveKit keys still need to be added)." };
  const { supabase, uid } = await signedIn();
  if (!uid) return { error: "Please sign in again." };
  const { data: check, error } = await supabase.rpc("room_join_check", { room: roomId });
  if (error) return { error: reason(error.message, "We couldn't check this room.") };
  let role = String(check);
  if (!["host", "cohost", "guest", "guest_locked"].includes(role)) return { error: JOIN_REFUSALS[role] ?? "You can't join this room." };

  const [{ data: room }, { data: me }, { data: borderRows }, { data: camOk }] = await Promise.all([
    supabase.from("sesh_rooms").select("ends_at").eq("id", roomId).single(),
    supabase.from("profiles").select("username, display_name, avatars(image_path), buddies(name)").eq("id", uid).single(),
    // Your Sesh Room border from Points Place (none until you buy one; ignored if the SQL isn't run yet).
    supabase.rpc("my_sesh_border"),
    // Open seshes: people who walked in watch and chat until the host invites them on camera.
    supabase.rpc("room_camera_ok", { room: roomId }),
  ]);
  const canCam = camOk !== false;
  const border = ((borderRows ?? []) as { style: string | null }[])[0]?.style ?? null;
  const people = await listPeople(roomId);
  if (role === "guest_locked") {
    // Locked: only people already inside (reconnecting) get back in.
    if (!people.some((p) => p.identity === uid)) return { error: "The host locked this Sesh Room, so nobody new can join right now." };
    role = "guest";
  }
  if (!canCam && people.length >= OPEN_ROOM_MAX && !people.some((p) => p.identity === uid)) {
    return { error: "This sesh is full right now. Try again in a bit." };
  }
  if (people.length === 0 && role === "host") {
    // First one in: make the room and close it 5 minutes after the last person leaves.
    await roomService().createRoom({ name: roomId, emptyTimeout: 300, departureTimeout: 60, maxParticipants: 60 }).catch(() => null);
  }
  const camerasTaken = people.filter((p) => p.identity !== uid && isOnCamera(p)).length;
  const full = camerasTaken >= MAX_ON_CAMERA;
  const onCamera = wantCamera && !full && canCam;
  const avatar = (me?.avatars as { image_path?: string } | null)?.image_path ?? null;
  const buddy = (me?.buddies as { name?: string } | null)?.name ?? null; // none picked means Dougy
  const secondsLeft = Math.floor((new Date(room?.ends_at ?? Date.now()).getTime() - Date.now()) / 1000);
  const token = await joinToken({
    room: roomId,
    identity: uid,
    name: me?.username ?? "someone",
    metadata: JSON.stringify({ username: me?.username, displayName: me?.display_name, avatar, border, buddy }),
    onCamera,
    secondsLeft,
  });
  return { token, url: livekitUrl(), onCamera, role: canCam ? (role as JoinPass["role"]) : "viewer", full };
}

/** Watching -> on camera (if a spot is free), or back to watching. */
export async function setOnCamera(roomId: string, on: boolean): Promise<{ ok: true } | Fail> {
  const { supabase, uid } = await signedIn();
  if (!uid) return { error: "Please sign in again." };
  const { data: check } = await supabase.rpc("room_join_check", { room: roomId });
  if (!["host", "cohost", "guest", "guest_locked"].includes(String(check))) return { error: "You can't do that in this room." };
  if (on) {
    const { data: camOk } = await supabase.rpc("room_camera_ok", { room: roomId });
    if (camOk === false) return { error: "The host invites people on camera. You can keep watching and chatting." };
    const people = await listPeople(roomId);
    if (people.filter((p) => p.identity !== uid && isOnCamera(p)).length >= MAX_ON_CAMERA) {
      return { error: `All ${MAX_ON_CAMERA} camera spots are taken. You can keep watching and commenting.` };
    }
  }
  try {
    await roomService().updateParticipant(roomId, uid, {
      permission: { canPublish: on, canSubscribe: true, canPublishData: true },
    });
  } catch (e) {
    console.error("setOnCamera", e);
    return { error: `The video server didn't take that change (${e instanceof Error ? e.message : "unknown error"}). Try again in a moment.` };
  }
  return { ok: true };
}

// ---------- Host controls ----------

export async function lockRoom(roomId: string, lock: boolean): Promise<{ ok: true } | Fail> {
  const { supabase } = await signedIn();
  const { error } = await supabase.rpc("lock_sesh_room", { room: roomId, lock_it: lock });
  return error ? { error: reason(error.message, "We couldn't lock the room.") } : { ok: true };
}

export async function uninvite(roomId: string, userId: string): Promise<{ ok: true } | Fail> {
  const { supabase } = await signedIn();
  const { error } = await supabase.rpc("uninvite_from_room", { room: roomId, them: userId });
  if (error) return { error: reason(error.message, "We couldn't take back that invite.") };
  if (livekitReady()) await roomService().removeParticipant(roomId, userId).catch(() => null);
  return { ok: true };
}

export type HostAction = "mute" | "camera_off" | "ask_unmute" | "ask_camera_on" | "kick" | "make_cohost" | "take_back_host" | "invite_on_camera";

export async function hostControl(roomId: string, target: string, action: HostAction): Promise<{ ok: true } | Fail> {
  const { supabase, uid } = await signedIn();
  if (!uid) return { error: "Please sign in again." };
  const { data: isHost } = await supabase.rpc("is_room_host", { room: roomId });
  if (!isHost) return { error: "Only the host can do that." };
  const svc = roomService();
  try {
    if (action === "mute" || action === "camera_off") {
      const sid = await trackOf(roomId, target, action === "mute" ? "mic" : "camera");
      if (sid) await svc.mutePublishedTrack(roomId, target, sid, true);
    } else if (action === "ask_unmute" || action === "ask_camera_on") {
      // Nobody's mic or camera gets turned on for them; the host asks and they choose.
      const msg = new TextEncoder().encode(JSON.stringify({ type: action, from: uid }));
      await svc.sendData(roomId, msg, DataPacket_Kind.RELIABLE, { destinationIdentities: [target], topic: "host" });
    } else if (action === "kick") {
      const { error } = await supabase.rpc("kick_from_room", { room: roomId, them: target });
      if (error) return { error: reason(error.message, "We couldn't kick them.") };
      await svc.removeParticipant(roomId, target).catch(() => null);
    } else if (action === "invite_on_camera") {
      // Open seshes: the host brings a watcher on camera. They choose whether to go on.
      const { error } = await supabase.rpc("invite_viewer", { room: roomId, them: target });
      if (error) return { error: reason(error.message, "We couldn't invite them on camera.") };
      const msg = new TextEncoder().encode(JSON.stringify({ type: "invited_on_camera", from: uid }));
      await svc.sendData(roomId, msg, DataPacket_Kind.RELIABLE, { destinationIdentities: [target], topic: "host" });
    } else if (action === "make_cohost" || action === "take_back_host") {
      const { error } = await supabase.rpc("set_room_cohost", { room: roomId, them: action === "make_cohost" ? target : null });
      if (error) return { error: reason(error.message, "We couldn't change the co-host.") };
    }
  } catch (e) {
    return { error: `That didn't work. Please try again. (${(e as Error).message})` };
  }
  return { ok: true };
}

export type BanReason = "violent" | "racist" | "spam" | "illegal_sale" | "jerk" | "other";

export async function banFromRooms(roomId: string, target: string, why: BanReason, other: string): Promise<{ strikes: number } | Fail> {
  const { supabase, uid } = await signedIn();
  if (!uid) return { error: "Please sign in again." };
  const { data, error } = await supabase.rpc("ban_from_rooms", { room: roomId, them: target, why, other: other || null });
  if (error) return { error: reason(error.message, "We couldn't ban them.") };
  if (livekitReady()) await roomService().removeParticipant(roomId, target).catch(() => null);
  return { strikes: Number(data) };
}

export async function reportPerson(roomId: string, target: string, why: string, details: string): Promise<{ ok: true } | Fail> {
  const { supabase, uid } = await signedIn();
  if (!uid) return { error: "Please sign in again." };
  const { error } = await supabase.from("room_reports").insert({
    room_id: roomId, reporter_id: uid, reported_id: target, kind: "person", reason: why.slice(0, 60), details: details.slice(0, 1000) || null,
  });
  return error ? { error: reason(error.message, "We couldn't send that report.") } : { ok: true };
}

// ---------- Time ----------

export async function extendRoom(roomId: string): Promise<{ result: "extended" | "short" } | Fail> {
  const { supabase } = await signedIn();
  const { data, error } = await supabase.rpc("extend_sesh_room", { room: roomId });
  if (error) return { error: reason(error.message, "We couldn't add time.") };
  return { result: data === "extended" ? "extended" : "short" };
}

export async function endRoom(roomId: string): Promise<{ ok: true } | Fail> {
  const { supabase } = await signedIn();
  const { error } = await supabase.rpc("end_sesh_room", { room: roomId });
  if (error) return { error: reason(error.message, "We couldn't end the room.") };
  if (livekitReady()) await roomService().deleteRoom(roomId).catch(() => null);
  return { ok: true };
}

export async function heartbeat(roomId: string, cams: number, viewers: number) {
  const { supabase } = await signedIn();
  await supabase.rpc("room_heartbeat", { room: roomId, cams, viewers });
}

// ---------- Comments ----------

export async function postComment(roomId: string, message: string): Promise<{ id: number } | Fail> {
  const { supabase } = await signedIn();
  const { data, error } = await supabase.rpc("post_room_comment", { room: roomId, message });
  if (error) return { error: reason(error.message, "We couldn't post that.") };
  return { id: Number(data) };
}

export async function toggleLike(commentId: number): Promise<{ likes: number } | Fail> {
  const { supabase } = await signedIn();
  const { data, error } = await supabase.rpc("toggle_comment_like", { comment: commentId });
  if (error) return { error: reason(error.message, "That didn't work.") };
  return { likes: Number(data) };
}

export async function pinComment(commentId: number, how: "sesh" | "forever" | "unpin"): Promise<{ ok: true } | Fail> {
  const { supabase } = await signedIn();
  const { error } = await supabase.rpc("pin_room_comment", { comment: commentId, how });
  return error ? { error: reason(error.message, "We couldn't pin that.") } : { ok: true };
}

export async function unpinPin(pinId: number): Promise<{ ok: true } | Fail> {
  const { supabase } = await signedIn();
  const { error } = await supabase.rpc("unpin_room_pin", { pin: pinId });
  return error ? { error: reason(error.message, "We couldn't unpin that.") } : { ok: true };
}

export async function hideComment(commentId: number): Promise<{ ok: true } | Fail> {
  const { supabase } = await signedIn();
  const { error } = await supabase.rpc("hide_room_comment", { comment: commentId });
  return error ? { error: reason(error.message, "We couldn't hide that.") } : { ok: true };
}

// ---------- Clips ----------

export async function submitClip(roomId: string, path: string, start: number, end: number, caption: string): Promise<{ id: string } | Fail> {
  const { supabase } = await signedIn();
  const { data, error } = await supabase.rpc("submit_room_clip", {
    room: roomId, path, t_start: start, t_end: end, clip_caption: caption.trim() || null,
  });
  if (error) return { error: reason(error.message, "We couldn't save your clip.") };
  return { id: String(data) };
}

export async function reviewClip(clipId: string, how: "post" | "toss"): Promise<{ ok: true } | Fail> {
  const { supabase } = await signedIn();
  const { error } = await supabase.rpc("review_room_clip", { clip: clipId, how });
  return error ? { error: reason(error.message, "That didn't work.") } : { ok: true };
}

/** Deletes a clip (its maker or the host). The video file goes first, while the clip row still proves who may delete it. */
export async function deleteClip(clipId: string): Promise<{ ok: true } | Fail> {
  const { supabase } = await signedIn();
  const { data: clip } = await supabase.from("room_clips").select("storage_path").eq("id", clipId).maybeSingle();
  if (!clip) return { error: "That clip is already gone." };
  await supabase.storage.from("room-clips").remove([clip.storage_path]);
  const { error } = await supabase.rpc("delete_room_clip", { clip: clipId });
  return error ? { error: reason(error.message, "We couldn't delete that clip.") } : { ok: true };
}
