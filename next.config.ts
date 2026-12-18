import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  async redirects() {
    // Old short address for the Terms page.
    return [{ source: "/terms", destination: "/termsofservice", permanent: true }];
  },
};

export default nextConfig;
