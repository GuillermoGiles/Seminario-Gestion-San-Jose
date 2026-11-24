import { z } from "zod";
import { boolQuery, fechaSchema } from "./common.validation";

const rango = { desde: fechaSchema, hasta: fechaSchema };
const formato = z.enum(["json", "csv"]).default("json");

// CU-REP-01
export const reporteTurnosSchema = z.object({
  ...rango,
  // multi-selección: ?estados=CONFIRMADO,REALIZADO
  estados: z
    .string()
    .optional()
    .transform((v) => (v ? v.split(",").filter(Boolean) : undefined))
    .pipe(z.array(z.enum(["CONFIRMADO", "EN_CURSO", "REALIZADO", "CANCELADO", "A_REPROGRAMAR"])).optional()),
  servicioId: z.coerce.number().int().positive().optional(),
  formato,
});

// CU-REP-02
export const ocupacionSchema = z.object({
  anio: z.coerce.number().int().min(2000, "Año inválido").max(2100, "Año inválido"),
  mes: z.coerce.number().int().min(1, "Mes inválido").max(12, "Mes inválido"),
});

// CU-REP-03
export const reporteStockSchema = z.object({
  ...rango,
  insumoId: z.coerce.number().int().positive().optional(),
  soloBajoUmbral: boolQuery,
  formato,
});
