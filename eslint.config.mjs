import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Vendored ffmpeg.wasm core (scripts/copy-ffmpeg-core.js) — third-party,
    // not our code.
    "public/ffmpeg/**",
    // Exported design prototypes, kept for reference only.
    "design-reference/**",
  ]),
]);

export default eslintConfig;
