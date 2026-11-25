import js from "@eslint/js";
import tseslint from "typescript-eslint";
import globals from "globals";

export default tseslint.config(
  { ignores: ["dist", "node_modules", ".next", "out", "build", "frontend/dist"] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    rules: {
      "@typescript-eslint/no-explicit-any": "warn",
      "@typescript-eslint/no-empty-object-type": "off",
      "@typescript-eslint/ban-ts-comment": "off",
      "@typescript-eslint/no-unused-vars": "warn",
      "no-unused-vars": "off",
    },
  },
  // Layering rules (Part 4.2, Part 14.2)
  {
    files: ["frontend/src/domain/**/*.ts", "frontend/src/privacy/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["firebase/*"], message: "Firebase is only allowed in inference/." },
            { group: ["@/src/inference/*"], message: "Domain and privacy layers must not import inference." },
            { group: ["@/src/storage/*"], message: "Domain and privacy layers must not import storage." },
            { group: ["@/src/features/*"], message: "Domain and privacy layers must not import features." },
          ],
        },
      ],
    },
  },
  // Firebase SDK imports belong in inference/ only (AGENTS.md §4.2).
  {
    files: [
      "frontend/src/components/**/*.{ts,tsx}",
      "frontend/src/pages/**/*.{ts,tsx}",
      "frontend/src/layouts/**/*.{ts,tsx}",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["firebase/*"], message: "Firebase SDK imports are only allowed in inference/." },
            { group: ["firebase/ai"], message: "Firebase AI Logic may only be imported inside inference/." },
          ],
        },
      ],
    },
  },
  {
    files: ["frontend/src/storage/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [{ group: ["firebase/*"], message: "Storage has no Firebase imports; metadata sync lives in inference/sync.ts." }] },
      ],
    },
  },
  // No `any` in the protected layers (INV-40).
  {
    files: [
      "frontend/src/domain/**/*.ts",
      "frontend/src/privacy/**/*.ts",
      "frontend/src/inference/**/*.ts",
      "frontend/src/storage/**/*.ts",
    ],
    rules: { "@typescript-eslint/no-explicit-any": "error" },
  },
  // Privacy/telemetry rules (INV-03, INV-25, INV-41)
  {
    files: ["frontend/src/**/*.{ts,tsx}"],
    rules: {
      "no-console": ["error", { allow: ["warn", "error"] }],
      "no-restricted-globals": [
        "error",
        { name: "localStorage", message: "Raw text must never be stored in localStorage." },
        { name: "sessionStorage", message: "Raw text must never be stored in sessionStorage." },
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector: "Literal[value=/gemini-/i]",
          message: "Model identifiers belong in config.ts / env, not feature code (INV-25).",
        },
      ],
    },
  },
  {
    files: ["frontend/src/inference/config.ts", "tests/**/*.ts", "tests/**/*.tsx"],
    rules: { "no-restricted-syntax": "off" },
  },
  // Theme preference only — never document text.
  {
    files: ["frontend/src/components/ThemeProvider.tsx", "frontend/src/components/ui/ThemeToggle.tsx"],
    rules: { "no-restricted-globals": "off" },
  },
);
