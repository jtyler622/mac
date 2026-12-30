import { headers } from "next/headers";

/** Whether the page is probably being opened on a phone. Only a first guess: the browser checks its real width. */
export async function likelyPhone() {
  return /Mobi/.test((await headers()).get("user-agent") ?? "");
}
