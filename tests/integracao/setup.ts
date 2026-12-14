import { config } from "dotenv";

config({ quiet: true });
if (!process.env.DIRECT_URL) {
  throw new Error("Defina DIRECT_URL no .env para rodar os testes de integração.");
}
// A aplicação lê DATABASE_URL; nos testes, a conexão é a direta, sem pooler.
process.env.DATABASE_URL = process.env.DIRECT_URL;
