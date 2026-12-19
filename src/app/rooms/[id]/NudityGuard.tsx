"use client";

import { useEffect, useRef } from "react";
import { useLocalParticipant } from "@livekit/components-react";
import { Track } from "livekit-client";
import { createClient } from "@/lib/supabase/client";

/**
 * Free AI mod: a small nudity check (NSFWJS, MobileNetV2) runs on YOUR device, on YOUR camera only.
 * Nothing is uploaded for it. If it sees nudity twice in a row, it turns your camera off and
 * logs it for the Let's Sesh team. It's a first line of defense, not perfect: reports and hosts still matter.
 */
const EVERY_MS = 4000;
const LIMIT = 0.75;

export default function NudityGuard({ roomId, onNotice }: { roomId: string; onNotice: (s: string) => void }) {
  const { localParticipant, cameraTrack } = useLocalParticipant();
  const hits = useRef(0);
  const mediaTrack = (cameraTrack?.track as { mediaStreamTrack?: MediaStreamTrack } | undefined)?.mediaStreamTrack;

  useEffect(() => {
    if (!mediaTrack || cameraTrack?.source !== Track.Source.Camera) return;
    let stopped = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.srcObject = new MediaStream([mediaTrack]);
    video.play().catch(() => null);
    const canvas = document.createElement("canvas");
    canvas.width = 224;
    canvas.height = 224;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });

    (async () => {
      const [{ load }, { MobileNetV2Model }] = await Promise.all([
        import("nsfwjs/core"),
        import("nsfwjs/models/mobilenet_v2"),
      ]);
      await import("@tensorflow/tfjs");
      const model = await load("MobileNetV2", { modelDefinitions: [MobileNetV2Model] });
      if (stopped) return model.dispose();
      timer = setInterval(async () => {
        if (!ctx || video.readyState < 2 || document.hidden) return;
        ctx.drawImage(video, 0, 0, 224, 224);
        const preds = await model.classify(canvas);
        const score = preds.filter((p) => p.className === "Porn" || p.className === "Hentai").reduce((s, p) => s + p.probability, 0);
        hits.current = score > LIMIT ? hits.current + 1 : 0;
        if (hits.current >= 2) {
          hits.current = 0;
          await localParticipant.setCameraEnabled(false);
          onNotice("Our nudity check turned your camera off. Sesh Rooms keep clothes on. If it got it wrong, just turn your video back on.");
          const supabase = createClient();
          const { data } = await supabase.auth.getClaims();
          if (data?.claims) {
            await supabase.from("room_reports").insert({
              room_id: roomId, reporter_id: data.claims.sub, reported_id: data.claims.sub,
              kind: "nudity_check", reason: "Camera turned off by the nudity check", details: `score ${score.toFixed(2)}`,
            });
          }
        }
      }, EVERY_MS);
    })().catch(() => null); // If the check can't load (old phone), the room still works; reports and hosts remain.

    return () => {
      stopped = true;
      if (timer) clearInterval(timer);
      video.srcObject = null;
    };
  }, [mediaTrack, cameraTrack?.source, localParticipant, roomId, onNotice]);

  return null;
}
