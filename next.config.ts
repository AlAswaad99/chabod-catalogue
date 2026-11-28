import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The song PDF route embeds fonts read from disk at runtime; make sure the
  // files it needs ship with that serverless function.
  outputFileTracingIncludes: {
    "/api/songs/\[id\]/pdf": [
      "./node_modules/@fontsource/noto-serif-ethiopic/files/noto-serif-ethiopic-ethiopic-{400,700}-normal.woff",
      "./node_modules/@fontsource/noto-sans-ethiopic/files/noto-sans-ethiopic-ethiopic-{400,700}-normal.woff",
      "./node_modules/@fontsource/fraunces/files/fraunces-latin-{400,600}-normal.woff",
      "./node_modules/@fontsource/hanken-grotesk/files/hanken-grotesk-latin-{400,600}-normal.woff",
    ],
  },
};

export default nextConfig;
