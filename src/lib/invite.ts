import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";

/** Remembers whose invite link brought someone here, until they make their account. */
export const INVITE_COOKIE = "ls_invite";
const INVITE_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

/** The code from a typed code or a whole pasted link. */
export function readCode(typed: string) {
  const fromLink = /\/join\/([^/?#\s]+)/.exec(typed)?.[1];
  return (fromLink ?? typed).replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 16);
}

export type InviteCheck = {
  /** False when anyone can make an account (or before the invite SQL has run). */
  needed: boolean;
  /** The name on the invite, or null when the code isn't a real one. */
  inviter: string | null;
  /** We couldn't check just now (a network or database problem). */
  failed: boolean;
};

export async function checkInvite(code: string): Promise<InviteCheck> {
  const { data, error } = await (await createClient()).rpc("check_invite", { invite: code });
  if (error) {
    // PGRST202: the invite SQL hasn't been run yet, so sign-up works like before.
    if (error.code === "PGRST202") return { needed: false, inviter: null, failed: false };
    console.error("check_invite failed", error);
    return { needed: true, inviter: null, failed: true };
  }
  const row = ((data ?? []) as { needed: boolean; inviter_name: string | null }[])[0];
  return { needed: row?.needed ?? true, inviter: row?.inviter_name ?? null, failed: false };
}

export const savedInvite = async () => readCode((await cookies()).get(INVITE_COOKIE)?.value ?? "");

export async function saveInvite(code: string) {
  (await cookies()).set(INVITE_COOKIE, code, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: INVITE_COOKIE_MAX_AGE, path: "/",
  });
}
