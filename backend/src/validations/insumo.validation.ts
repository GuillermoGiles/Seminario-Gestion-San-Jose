import { z } from "zod";
import { boolQuery, fechaSchema, textoOpcional } from "./common.validation";

export { idParamSchema } from "./common.validation";

const decimal = (campo: string) =>
  z
    .number({ message: `${campo} es obligatorio` })
    .min(0, `${campo} no puede ser negativo`)
    .max(99_999_999.99)
    .transform((v) => Math.round(v * 100) / 100);

const intervalo = (max: number, campo: string) =>
  z.number().int(`${campo} debe ser entero`).positive(`${campo} debe ser mayor a 0`).max(max).nullable().optional();

// CU-SER-06 Gestionar Stock de Insumos · alta
export const insumoCreateSchema = z.object({
  nombre: z.string({ message: "El nombre es obligatorio" }).trim().min(2, "El nombre debe tener entre 2 y 60 caracteres").max(60, "El nombre debe tener entre 2 y 60 caracteres"),
  marca: z.string().trim().max(40, "La marca no puede superar los 40 caracteres").default(""),
  unidad: z.enum(["L", "UNIDAD", "KG"], { message: "Elegí la unidad" }),
  stockInicial: decimal("El stock inicial"),
  umbralMinimo: decimal("El umbral mínimo"),
  // Alcance (Act. 2): próximo service según el tipo de aceite o filtro
  intervaloKm: intervalo(100_000, "El intervalo en km"),
  intervaloMeses: intervalo(36, "El intervalo en meses"),
}).superRefine((d, ctx) => {
  // Un filtro no se cuenta en fracciones: con unidad "UNIDAD" las cantidades son enteras
  if (d.unidad !== "UNIDAD") return;
  if (!Number.isInteger(d.stockInicial)) ctx.addIssue({ code: "custom", path: ["stockInicial"], message: "El stock inicial debe ser un número entero: se cuenta por unidades" });
  if (!Number.isInteger(d.umbralMinimo)) ctx.addIssue({ code: "custom", path: ["umbralMinimo"], message: "El umbral mínimo debe ser un número entero: se cuenta por unidades" });
});

export const insumoUpdateSchema = z.object({
  umbralMinimo: decimal("El umbral mínimo"),
  intervaloKm: intervalo(100_000, "El intervalo en km"),
  intervaloMeses: intervalo(36, "El intervalo en meses"),
  activo: z.boolean().optional(),
});

// Ajuste de stock (A2: el motivo es obligatorio)
export const ajusteSchema = z.object({
  nuevoStock: decimal("El nuevo stock"),
  motivo: z.enum(["INVENTARIO_FISICO", "MERMA", "CORRECCION"], { message: "Elegí el motivo del ajuste" }),
  observacion: textoOpcional(250),
});

// CU-SER-07 Registrar Ingreso de Insumos
export const ingresoSchema = z.object({
  cantidad: z.number({ message: "Indicá la cantidad recibida" }).positive("La cantidad debe ser mayor a 0").max(99_999_999.99).transform((v) => Math.round(v * 100) / 100),
  fechaIngreso: fechaSchema,
  proveedor: textoOpcional(60),
  remito: textoOpcional(30),
  costoUnitario: decimal("El costo unitario").nullable().optional(),
});

export const insumoFiltroSchema = z.object({
  texto: z.string().trim().max(60).optional(),
  criticos: boolQuery,
  activo: boolQuery,
});

export type InsumoCreate = z.infer<typeof insumoCreateSchema>;
export type InsumoUpdate = z.infer<typeof insumoUpdateSchema>;
export type AjusteInput = z.infer<typeof ajusteSchema>;
export type IngresoInput = z.infer<typeof ingresoSchema>;
