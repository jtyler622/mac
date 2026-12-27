"use client";

import { useEffect } from "react";

/** Opening Posts gives 420Bot a chance to write something new, if one is due. Shows nothing. */
export default function BotNudge() {
  useEffect(() => {
    fetch("/api/420bot", { method: "POST" }).catch(() => {});
  }, []);
  return null;
}
