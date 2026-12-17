"use client";

import { Turnstile } from "@marsidev/react-turnstile";

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";

/**
 * Cloudflare Turnstile "I'm not a robot" check. It adds a hidden
 * `cf-turnstile-response` field to the form it sits in. Hidden until a site key is set.
 */
export default function RobotCheck() {
  if (!SITE_KEY) return null;
  return (
    <div className="robot-check">
      <Turnstile siteKey={SITE_KEY} options={{ theme: "light", size: "flexible" }} />
    </div>
  );
}
