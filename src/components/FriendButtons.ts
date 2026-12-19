"use client";

import { createClient } from "@/lib/supabase/client";

/** The database's reason for the last failed friend request, shown so problems are easy to report. */
export let lastFriendError = "";

/** Friend actions shared by the popup, the Friends page and profiles. */
export async function sendFriendRequest(username: string): Promise<string> {
  const name = username.trim().replace(/^@/, "");
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) {
    lastFriendError = "";
    return "signed_out";
  }
  const { data, error } = await supabase.rpc("send_friend_request", { target_username: name });
  if (error) {
    console.error("send_friend_request failed", error);
    lastFriendError = error.message;
    return "error";
  }
  return String(data);
}

/** The message to show for a friend request result, with the real reason when it failed. */
export function requestMessage(result: string) {
  const base = REQUEST_MESSAGES[result] ?? REQUEST_MESSAGES.error;
  return result === "error" || !(result in REQUEST_MESSAGES) ? `${REQUEST_MESSAGES.error} (${lastFriendError || result})` : base;
}

export async function acceptFriend(otherId: string, myId: string) {
  return createClient().from("friendships").update({ status: "accepted" }).eq("requester_id", otherId).eq("addressee_id", myId);
}

/** Decline a request, cancel one you sent, or remove a friend. */
export async function removeFriendship(otherId: string, myId: string) {
  return createClient()
    .from("friendships")
    .delete()
    .or(`and(requester_id.eq.${otherId},addressee_id.eq.${myId}),and(requester_id.eq.${myId},addressee_id.eq.${otherId})`);
}

export const REQUEST_MESSAGES: Record<string, string> = {
  sent: "Friend request sent.",
  accepted: "You're now friends!",
  already_friends: "You're already friends.",
  already_sent: "You already sent them a request.",
  not_found: "We couldn't find that username.",
  signed_out: "Please sign in again to add friends.",
  error: "Something went wrong. Please try again.",
};
