import { z } from "zod";
import { dniSchema, emailSchema, nombrePersonaSchema, telefonoSchema } from "./common.validation";

export { idParamSchema } from "./common.validation";

// CU-CLI-01 Registrar Datos de Cliente (ficha sin cuenta de acceso)
export const clienteCreateSchema = z.object({
  nombre: nombrePersonaSchema("El nombre"),
  apellido: nombrePersonaSchema("El apellido"),
  dni: dniSchema,
  telefono: telefonoSchema,
  email: emailSchema,
});

// CU-CLI-03: el DNI es de solo lectura (evita duplicados)
export const clienteUpdateSchema = clienteCreateSchema.omit({ dni: true });

export const clienteFiltroSchema = z.object({
  texto: z.string().trim().max(100).optional(),
});

export type ClienteCreate = z.infer<typeof clienteCreateSchema>;
export type ClienteUpdate = z.infer<typeof clienteUpdateSchema>;
