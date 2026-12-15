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
    // Testes de ponta a ponta (Playwright) e seus artefatos ficam fora do lint.
    "e2e/**",
    "e2e-resultados/**",
    "playwright.config.ts",
  ]),
]);

export default eslintConfig;
