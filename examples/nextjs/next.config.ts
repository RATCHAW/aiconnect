// The example lives inside the AI Connect repository, whose own lockfile would otherwise pass for the root of the
// app. Naming this folder keeps the build and its file tracing to the example.

import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  turbopack: { root: import.meta.dirname },
  outputFileTracingRoot: import.meta.dirname,
};

export default nextConfig;
