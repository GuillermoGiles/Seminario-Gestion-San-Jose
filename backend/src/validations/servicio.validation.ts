import { z } from "zod";
import { boolQuery, fechaSchema, kmSchema, montoSchema, textoOpcional } from "./common.validation";

export { idParamSchema } from "./common.validation";

const cantidadSchema = z.number({ message: "Indicá la cantidad" }).positive("La cantidad debe ser mayor a 0").max(999_999.99);

// CU-SER-03 Gestionar Catálogo de Servicios y Combos
const servicioBase = z.object({
  nombre: z.string({ message: "El nombre es obligatorio" }).trim().min(3, "El nombre debe tener entre 3 y 60 caracteres").max(60, "El nombre debe tener entre 3 y 60 caracteres"),
  descripcion: textoOpcional(300),
  tipo: z.enum(["SERVICIO", "COMBO"], { message: "Elegí el tipo" }),
  duracionMin: z.number({ message: "La duración es obligatoria" }).int("La duración debe ser un número entero").min(5, "La duración debe estar entre 5 y 480 minutos").max(480, "La duración debe estar entre 5 y 480 minutos"),
  incluye: z.array(z.number().int().positive()).default([]),
  insumos: z
    .array(z.object({ insumoId: z.number().int().positive(), cantidad: cantidadSchema }))
    .default([])
    .refine((xs) => new Set(xs.map((x) => x.insumoId)).size === xs.length, "Hay insumos repetidos"),
  activo: z.boolean().default(true),
  esLavado: z.boolean().default(false),
  confirmar: z.boolean().optional(),
});

const reglaCombo = (s: { tipo: string; incluye: number[] }, ctx: z.RefinementCtx) => {
  if (s.tipo === "COMBO" && new Set(s.incluye).size < 2) {
    ctx.addIssue({ code: "custom", path: ["incluye"], message: "Un combo debe incluir al menos 2 servicios" }); // A3
  }
};

export const servicioCreateSchema = servicioBase.extend({ precio: montoSchema.refine((v) => v <= 9_999_999.99, "Máximo $ 9.999.999,99") }).superRefine(reglaCombo);
export const servicioUpdateSchema = servicioBase.superRefine(reglaCombo);
export const servicioEstadoSchema = z.object({ activo: z.boolean(), confirmar: z.boolean().optional() });

export const servicioFiltroSchema = z.object({
  texto: z.string().trim().max(60).optional(),
  tipo: z.enum(["SERVICIO", "COMBO"]).optional(),
  activo: boolQuery,
});

// CU-SER-04 Actualizar Precios
const vigenciaSchema = fechaSchema;
export const precioIndividualSchema = z.object({
  servicioId: z.number().int().positive(),
  precio: montoSchema.refine((v) => v <= 9_999_999.99, "Máximo $ 9.999.999,99"),
  vigenteDesde: vigenciaSchema,
});
export const precioPorcentualSchema = z.object({
  servicioIds: z.array(z.number().int().positive()).min(1, "Elegí al menos un servicio"),
  porcentaje: z.number({ message: "Indicá el porcentaje" }).positive("El porcentaje debe ser mayor a 0").max(200, "El porcentaje no puede superar el 200 %"),
  vigenteDesde: vigenciaSchema,
});

// CU-SER-01 Registrar Servicio Realizado
export const detalleServicioSchema = z.object({
  vehiculoId: z.number({ message: "Elegí el vehículo" }).int().positive(),
  turnoId: z.number().int().positive().optional().nullable(),
  fechaRealizacion: fechaSchema,
  kmAlMomento: kmSchema,
  servicioIds: z
    .array(z.number().int().positive())
    .min(1, "Seleccioná al menos un servicio") // A2
    .refine((ids) => new Set(ids).size === ids.length, "Hay servicios repetidos"),
  insumos: z
    .array(z.object({ insumoId: z.number().int().positive(), cantidad: cantidadSchema }))
    .default([])
    .refine((xs) => new Set(xs.map((x) => x.insumoId)).size === xs.length, "Hay insumos repetidos"),
  empleadoId: z.number().int().positive().optional(),
  observaciones: textoOpcional(500),
  confirmar: z.boolean().optional(),
});

// CU-SER-02 Consultar Historial del Vehículo
export const historialFiltroSchema = z
  .object({
    desde: fechaSchema.optional(),
    hasta: fechaSchema.optional(),
    servicioId: z.coerce.number().int().positive().optional(),
  })
  .refine((f) => !f.desde || !f.hasta || f.desde <= f.hasta, { path: ["hasta"], message: "La fecha desde debe ser anterior o igual a la fecha hasta" });

export type ServicioCreate = z.infer<typeof servicioCreateSchema>;
export type ServicioUpdate = z.infer<typeof servicioUpdateSchema>;
export type DetalleServicioInput = z.infer<typeof detalleServicioSchema>;
