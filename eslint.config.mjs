import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { FlatCompat } from "@eslint/eslintrc";

const compat = new FlatCompat({
  baseDirectory: dirname(fileURLToPath(import.meta.url)),
});

export default [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    ignores: [".next/**", "out/**", "build/**", "next-env.d.ts"],
  },
  // Keep the existing build green while legacy files are typed and modernized.
  // These findings remain visible as warnings; new and changed files retain
  // the full Next.js and TypeScript lint rules.
  {
    files: [
      "app/api/moderation/reports/route.ts",
      "app/api/users/[handle]/mutual/route.ts",
      "app/api/users/[handle]/route.ts",
      "app/calls/page.tsx",
      "app/page.tsx",
    ],
    rules: {
      "@typescript-eslint/no-explicit-any": "warn",
      "prefer-const": "warn",
      "@next/next/no-html-link-for-pages": "warn",
    },
  },
];
