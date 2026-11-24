import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "@prisma/client";
import { Pool } from "pg";

// Validación temprana de la variable crítica
const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error(
    "DATABASE_URL no está definida. Copiá backend/.env.example a backend/.env y completá los valores."
  );
}

// Los montos y cantidades se guardan como decimal(10,2) (Act. 6, V-11). Prisma los devuelve
// como Decimal, que por defecto se serializa como texto: se envían como número a la API.
(Prisma.Decimal.prototype as unknown as { toJSON: () => number }).toJSON = function (this: Prisma.Decimal) {
  return this.toNumber();
};

// En Vercel (serverless) cada instancia abre pocas conexiones: Supabase recomienda su pooler.
const pool = new Pool({ connectionString, max: process.env.VERCEL ? 3 : 10 });
const adapter = new PrismaPg(pool);

export const prisma = new PrismaClient({ adapter });

/** Decimal | number | null → number (para cálculos). */
export const num = (v: Prisma.Decimal | number | null | undefined): number =>
  v === null || v === undefined ? 0 : typeof v === "number" ? v : v.toNumber();
