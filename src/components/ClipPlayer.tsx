"use client";

import { useEffect, useRef } from "react";

/** Plays only the trimmed part of a Sesh Room clip, on a loop. */
export default function ClipPlayer({ src, start, end, label }: { src: string; start: number; end: number; label: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const onTime = () => { if (v.currentTime >= end || v.currentTime < start - 0.3) v.currentTime = start; };
    const onLoad = () => { v.currentTime = start; };
    v.addEventListener("timeupdate", onTime);
    v.addEventListener("loadedmetadata", onLoad);
    return () => { v.removeEventListener("timeupdate", onTime); v.removeEventListener("loadedmetadata", onLoad); };
  }, [start, end]);
  return <video ref={ref} src={src} controls playsInline preload="metadata" aria-label={label} className="clip-video" />;
}
