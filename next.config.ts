import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  async redirects() {
    // Old short address for the Terms page.
    return [
      { source: "/terms", destination: "/termsofservice", permanent: true },
      // Reported posts moved into the one Reports page.
      { source: "/posts/reports", destination: "/reports?tab=posts", permanent: false },
    ];
  },
};

export default nextConfig;
