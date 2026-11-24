import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "npx tsx prisma/seed.ts",
  },
  datasource: {
    // Supabase: las migraciones van por la conexión directa (DIRECT_URL); la app usa el pooler (DATABASE_URL)
    url: process.env["DIRECT_URL"] ?? process.env["DATABASE_URL"],
  },
});
