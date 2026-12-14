import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Testes de integração contra o banco real (DIRECT_URL do .env).
// Ficam fora do `npm test` e da CI, que não têm banco: rodar com `npm run test:integracao`.
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["tests/integracao/**/*.test.ts"],
    setupFiles: ["tests/integracao/setup.ts"],
    // Um arquivo por vez: os dois usam o mesmo banco.
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
});
