import { classicBindings } from "./scripts/browser-linkage.mjs";
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const common = {
  'no-debugger': 'error',
  'no-dupe-keys': 'error',
  'no-unreachable': 'error',
  'no-unsafe-finally': 'error',
  'no-constant-binary-expression': 'error',
  'no-fallthrough': 'error',
  'no-unused-vars': ['error', { args: 'after-used', caughtErrors: 'none' }],
}

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  classicBindings(),
  { files: ["public/*.js", "scripts/*.mjs"], rules: common },
  globalIgnores([
    "dist/**",
    ".vinext/**",
    ".wrangler/**",
    ".sites-runtime/**",
    "outputs/**",
    "work/**",
    // Untracked build output and third-party OCR assets. Authored inputs
    // and checked-in browser bundles remain linted.
    "public/ocr/**",
    "public/literature-app/**",
    "public/study-entry/**",
    "public/study-home.js",
    "public/study-view-*.js",
  ]),
  { linterOptions: { noInlineConfig: true } },
]);

export default eslintConfig;
