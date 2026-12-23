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
    // Runtime data: built mobile app files, caches, backups, uploaded & starter theme assets.
    ".data/**",
    "mobile-app/build/**",
    "public/uploads/**",
    "themes/**/assets/**",
  ]),
]);

export default eslintConfig;
