import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

/**
 * Fetches a link from a package's QR code on the server. The link comes from a stranger's package,
 * so only public http(s) addresses are allowed (never our own network), redirects are checked one
 * by one, and the download is capped in time and size.
 */
const MAX_BYTES = 12 * 1024 * 1024;
const TIMEOUT_MS = 12_000;
const MAX_REDIRECTS = 5;

export type Fetched = { url: string; contentType: string; body: Buffer };

function privateIp(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19))
    );
  }
  const v6 = ip.toLowerCase();
  if (v6.startsWith("::ffff:")) return privateIp(v6.slice(7));
  return v6 === "::" || v6 === "::1" || v6.startsWith("fc") || v6.startsWith("fd") || v6.startsWith("fe80") || v6.startsWith("ff");
}

async function checkUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("That QR code isn't a web link.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("That QR code isn't a web link.");
  if (url.username || url.password) throw new Error("That link can't be opened.");
  if (url.port && !["80", "443"].includes(url.port)) throw new Error("That link can't be opened.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (addresses.length === 0) throw new Error("That link's website couldn't be found.");
  if (addresses.some((a) => privateIp(a.address))) throw new Error("That link can't be opened.");
  return url;
}

export async function safeFetch(raw: string): Promise<Fetched> {
  let url = await checkUrl(raw);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const res = await fetch(url, {
        redirect: "manual",
        signal: controller.signal,
        headers: { "user-agent": "LetsSesh-PackageScan/1.0", accept: "application/pdf,text/html;q=0.9,*/*;q=0.5" },
      });
      if (res.status >= 300 && res.status < 400) {
        const next = res.headers.get("location");
        if (!next) throw new Error("That link didn't lead anywhere.");
        url = await checkUrl(new URL(next, url).toString());
        continue;
      }
      if (!res.ok) throw new Error(`That link's website answered with an error (${res.status}).`);
      const declared = Number(res.headers.get("content-length") ?? 0);
      if (declared > MAX_BYTES) throw new Error("That lab report is too big to read.");
      const reader = res.body?.getReader();
      const chunks: Uint8Array[] = [];
      let size = 0;
      while (reader) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_BYTES) {
          controller.abort();
          throw new Error("That lab report is too big to read.");
        }
        chunks.push(value);
      }
      return { url: url.toString(), contentType: (res.headers.get("content-type") ?? "").toLowerCase(), body: Buffer.concat(chunks) };
    }
    throw new Error("That link redirects too many times.");
  } catch (e) {
    if (e instanceof Error && e.name === "AbortError") throw new Error("That link took too long to load.");
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
