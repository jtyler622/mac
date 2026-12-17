"use client";

import { createClient } from "@/lib/supabase/client";

/** Friend actions shared by the popup, the Friends page and profiles. */
export async function sendFriendRequest(username: string): Promise<string> {
  const { data, error } = await createClient().rpc("send_friend_request", { target_username: username });
  if (error) return "error";
  return String(data);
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
  error: "Something went wrong. Please try again.",
};
