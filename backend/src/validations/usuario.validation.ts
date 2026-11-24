import { z } from "zod";
import { emailSchema, nombrePersonaSchema, passwordSchema } from "./common.validation";

export { idParamSchema } from "./common.validation";

const rolSchema = z.enum(["ADMIN", "EMPLEADO", "CLIENTE"], { message: "Elegí un rol válido" });
const legajoSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{3,10}$/, "El legajo debe ser alfanumérico de 3 a 10 caracteres")
  .optional()
  .or(z.literal("").transform(() => undefined));

/** El legajo es obligatorio para EMPLEADO (CU-AUT-05, especificación de datos). */
const exigirLegajo = (d: { rol?: string; legajo?: string | null }, ctx: z.RefinementCtx) => {
  if (d.rol === "EMPLEADO" && !d.legajo) {
    ctx.addIssue({ code: "custom", path: ["legajo"], message: "El legajo es obligatorio para un empleado" });
  }
};

// CU-AUT-05 Gestionar Usuarios · Alta: el administrador define una contraseña temporal
// (V-04) que el usuario debe cambiar en su primer ingreso
export const usuarioCreateSchema = z
  .object({
    nombre: nombrePersonaSchema("El nombre"),
    apellido: nombrePersonaSchema("El apellido"),
    email: emailSchema,
    rol: rolSchema,
    legajo: legajoSchema,
    password: passwordSchema,
    activo: z.boolean().default(true),
  })
  .superRefine(exigirLegajo);

// Modificación: el correo no se edita (identifica la cuenta)
export const usuarioUpdateSchema = z
  .object({
    nombre: nombrePersonaSchema("El nombre"),
    apellido: nombrePersonaSchema("El apellido"),
    rol: rolSchema,
    legajo: legajoSchema,
    activo: z.boolean().optional(),
  })
  .superRefine(exigirLegajo);

export const usuarioEstadoSchema = z.object({ activo: z.boolean({ message: "Indicá el estado" }) });

export const usuarioFiltroSchema = z.object({
  texto: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || v.length >= 3, "Ingresá al menos 3 caracteres para buscar"),
  rol: rolSchema.optional(),
  estado: z.enum(["activo", "inactivo"]).optional(),
});

export type UsuarioCreate = z.infer<typeof usuarioCreateSchema>;
export type UsuarioUpdate = z.infer<typeof usuarioUpdateSchema>;
export type UsuarioFiltro = z.infer<typeof usuarioFiltroSchema>;
