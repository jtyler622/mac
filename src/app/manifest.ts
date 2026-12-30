import type { MetadataRoute } from "next";

/** Lets people add the site to their Home Screen. iPhones only allow notifications from there. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Let's Sesh",
    short_name: "Let's Sesh",
    start_url: "/journal",
    display: "standalone",
    background_color: "#fff5eb",
    theme_color: "#fff5eb",
    icons: [
      { src: "/app-icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/app-icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
