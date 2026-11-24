import { defineConfig } from "vitest/config";
import { loadEnv } from "vite";

// Lee backend/.env. Las pruebas de integración (*.db.test.ts) usan una base APARTE,
// DATABASE_URL_TEST, para no tocar los datos de desarrollo. Si no está definida, se saltean.
//   1) createdb sgi_test (o crearla desde pgAdmin / Supabase)
//   2) DATABASE_URL=<url de sgi_test> npx prisma migrate deploy && npx prisma db seed
//   3) DATABASE_URL_TEST=<url de sgi_test> en backend/.env → npm test
const env = loadEnv("test", process.cwd(), "");

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    fileParallelism: false, // las pruebas de integración comparten la base
    testTimeout: 20_000,
    env: {
      JWT_SECRET: "secreto-solo-para-tests", // nunca el real
      CRON_SECRET: "",
      // Sin base de prueba, una URL de mentira: alcanza para importar app; los tests sin DB nunca se conectan.
      DATABASE_URL: env.DATABASE_URL_TEST || "postgresql://test:test@localhost:5432/test",
      DATABASE_URL_TEST: env.DATABASE_URL_TEST ?? "",
    },
  },
});
