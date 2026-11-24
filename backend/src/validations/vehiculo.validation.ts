import { z } from "zod";
import { anioSchema, boolQuery, kmSchema, patenteSchema, textoOpcional } from "./common.validation";

export { idParamSchema } from "./common.validation";

const tipoSchema = z.enum(["AUTO", "CAMIONETA", "UTILITARIO", "MOTO", "OTRO"], { message: "Elegí el tipo de vehículo" });

// CU-CLI-02 Registrar Vehículo · especificación de datos
const datosTecnicos = {
  marca: z.string({ message: "La marca es obligatoria" }).trim().min(2, "La marca debe tener entre 2 y 30 caracteres").max(30, "La marca debe tener entre 2 y 30 caracteres"),
  modelo: z.string({ message: "El modelo es obligatorio" }).trim().min(1, "El modelo es obligatorio").max(40, "El modelo no puede superar los 40 caracteres"),
  anio: anioSchema,
  tipo: tipoSchema,
  km: kmSchema,
  observaciones: textoOpcional(250),
};

export const vehiculoCreateSchema = z.object({
  patente: patenteSchema,
  clienteId: z.number({ message: "Indicá el propietario" }).int().positive().optional(), // un CLIENTE siempre carga a su nombre
  ...datosTecnicos,
});

// CU-CLI-03: la patente es de solo lectura (es la clave). A3: km menor al actual pide confirmación.
export const vehiculoUpdateSchema = z.object({ ...datosTecnicos, confirmar: z.boolean().optional() });

// CU-CLI-06 Desactivar Vehículo
export const vehiculoBajaSchema = z
  .object({
    motivo: z.enum(["VENDIDO", "BAJA_DEFINITIVA", "ERROR_DE_CARGA", "OTRO"], { message: "Elegí el motivo de la baja" }),
    observacion: textoOpcional(250),
    confirmar: z.boolean().optional(),
  })
  .refine((d) => d.motivo !== "OTRO" || !!d.observacion, {
    path: ["observacion"],
    message: "La observación es obligatoria cuando el motivo es \"Otro\"",
  });

export const vehiculoFiltroSchema = z.object({
  texto: z.string().trim().max(50).optional(),
  activo: boolQuery,
  clienteId: z.coerce.number().int().positive().optional(),
});

// CU-CLI-05 Buscar Vehículo por Patente
export const buscarPatenteSchema = z.object({ patente: patenteSchema });

export type VehiculoCreate = z.infer<typeof vehiculoCreateSchema>;
export type VehiculoUpdate = z.infer<typeof vehiculoUpdateSchema>;
export type VehiculoBaja = z.infer<typeof vehiculoBajaSchema>;
export type VehiculoFiltro = z.infer<typeof vehiculoFiltroSchema>;
