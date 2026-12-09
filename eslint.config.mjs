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
    "out-pages/**",
    "build/**",
    "next-env.d.ts",
    // Built static copies of the sample websites (minified bundles), not our source.
    "public/**",
  ]),
]);

export default eslintConfig;
