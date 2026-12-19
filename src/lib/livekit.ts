import { AccessToken, RoomServiceClient, TrackSource, type ParticipantInfo } from "livekit-server-sdk";

// LiveKit Cloud runs the video. Set these three in Amplify (Hosting > Environment variables):
//   LIVEKIT_URL          wss://<your-project>.livekit.cloud
//   LIVEKIT_API_KEY      from LiveKit Cloud > Settings > API keys
//   LIVEKIT_API_SECRET   (secret, never shown in the browser)
// Pasted values sometimes pick up spaces, line breaks or quotes; strip them.
const clean = (v: string | undefined) => (v ?? "").trim().replace(/^["']|["']$/g, "").trim();
const url = clean(process.env.LIVEKIT_URL);
const apiKey = clean(process.env.LIVEKIT_API_KEY);
const apiSecret = clean(process.env.LIVEKIT_API_SECRET);

export const MAX_ON_CAMERA = 8;
export const livekitReady = () => Boolean(url && apiKey && apiSecret);
export const livekitUrl = () => url;

const httpUrl = () => url.replace(/^ws(s?):\/\//, "http$1://");
export const roomService = () => new RoomServiceClient(httpUrl(), apiKey, apiSecret);

/** People on camera have permission to publish; everyone else is watching. */
export const isOnCamera = (p: ParticipantInfo) => Boolean(p.permission?.canPublish);

export async function listPeople(room: string): Promise<ParticipantInfo[]> {
  try {
    return await roomService().listParticipants(room);
  } catch {
    return []; // The LiveKit room doesn't exist yet (nobody has joined).
  }
}

export async function joinToken(opts: {
  room: string;
  identity: string;
  name: string;
  metadata: string;
  onCamera: boolean;
  secondsLeft: number;
}) {
  const at = new AccessToken(apiKey, apiSecret, {
    identity: opts.identity,
    name: opts.name,
    metadata: opts.metadata,
    // Short-lived: the pass is only needed to get in (LiveKit keeps a connected person's session fresh).
    ttl: Math.max(60, Math.min(opts.secondsLeft, 10 * 60)),
  });
  at.addGrant({
    roomJoin: true,
    room: opts.room,
    canSubscribe: true,
    canPublish: opts.onCamera,
    canPublishData: true,
    canPublishSources: [TrackSource.CAMERA, TrackSource.MICROPHONE],
  });
  return at.toJwt();
}

/** Finds a person's microphone or camera track id, for the host's mute buttons. */
export async function trackOf(room: string, identity: string, kind: "mic" | "camera") {
  const p = await roomService().getParticipant(room, identity);
  const want = kind === "mic" ? TrackSource.MICROPHONE : TrackSource.CAMERA;
  return p.tracks.find((t) => t.source === want)?.sid ?? null;
}

/** Admin check: which of the three settings look wrong, without revealing the secret. */
export async function checkSetup() {
  const raw = {
    url: process.env.LIVEKIT_URL ?? "",
    key: process.env.LIVEKIT_API_KEY ?? "",
    secret: process.env.LIVEKIT_API_SECRET ?? "",
  };
  const messy = (v: string) => v !== v.trim() || /^["']|["']$/.test(v.trim());
  let host = "";
  try { host = new URL(url).host; } catch { /* not a URL */ }
  const result = {
    urlSet: Boolean(url),
    urlLooksRight: /^wss:\/\/[a-z0-9-]+\.livekit\.cloud\/?$/i.test(url),
    urlHost: host,
    keySet: Boolean(apiKey),
    keyStart: apiKey.slice(0, 5),
    keyLength: apiKey.length,
    secretSet: Boolean(apiSecret),
    secretLength: apiSecret.length,
    hadSpacesOrQuotes: [raw.url, raw.key, raw.secret].some(messy),
    serverAccepted: false,
    serverError: "",
  };
  if (livekitReady()) {
    try {
      await roomService().listRooms();
      result.serverAccepted = true;
    } catch (e) {
      result.serverError = (e as Error).message.slice(0, 200);
    }
  }
  return result;
}
