import js from "@eslint/js";
import nextPlugin from "@next/eslint-plugin-next";
import { defineConfig, globalIgnores } from "eslint/config";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

// ESLint checks the code: JavaScript and TypeScript rules (with type
// information), React Hooks and Next.js. Accessibility, the JSX rules and the
// formatting belong to Biome - see biome.json. A rule lives in one tool only.
export default defineConfig([
  // Build output and reports. node_modules is ignored by default.
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "coverage/**",
    "test-results/**",
    "playwright-report/**",
    "blob-report/**",
  ]),
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  // Config files in plain JavaScript are not part of the TypeScript project.
  { files: ["**/*.mjs"], extends: [tseslint.configs.disableTypeChecked] },
  reactHooks.configs.flat.recommended,
  nextPlugin.configs["core-web-vitals"],
]);
