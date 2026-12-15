import { defineConfig, devices } from "@playwright/test";

// Testes de ponta a ponta em um Chromium real, contra o site publicado (banco de produção).
// Ficam fora do `npm test`, do tsc, do eslint, do build e da CI.
// `npm run e2e` roda tudo menos o teste de 31 minutos; `npm run e2e:sessao` roda só ele.
export default defineConfig({
  testDir: "e2e",
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  // Traces, capturas e relatórios ficam em e2e-resultados/, ignorada pelo git.
  outputDir: "e2e-resultados/artefatos",
  reporter: [["list"], ["html", { outputFolder: "e2e-resultados/relatorio", open: "never" }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "https://erp-ecot11a.vercel.app",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
