import { z } from "zod";
import { dniSchema, emailSchema, nombrePersonaSchema, passwordSchema, telefonoSchema } from "./common.validation";

const coinciden = (a: string, b: string) => a === b;

// CU-AUT-01 Registrar Cuenta. ⚠ Sin campo "rol": el registro público siempre crea un CLIENTE.
export const registroSchema = z
  .object({
    nombre: nombrePersonaSchema("El nombre"),
    apellido: nombrePersonaSchema("El apellido"),
    dni: dniSchema,
    email: emailSchema,
    telefono: telefonoSchema,
    password: passwordSchema,
    confirmarPassword: z.string({ message: "Confirmá la contraseña" }),
  })
  .refine((d) => coinciden(d.password, d.confirmarPassword), {
    path: ["confirmarPassword"],
    message: "Las contraseñas no coinciden",
  });

// CU-AUT-02 Iniciar Sesión
export const loginSchema = z.object({
  email: emailSchema,
  password: z.string({ message: "La contraseña es obligatoria" }).min(1, "La contraseña es obligatoria"),
});

// CU-AUT-04 P1 Solicitud del enlace
export const solicitarEnlaceSchema = z.object({ email: emailSchema });

const tokenSchema = z.string({ message: "Falta el enlace de recuperación" }).trim().min(20, "El enlace no es válido").max(100, "El enlace no es válido");

export const validarEnlaceSchema = z.object({ token: tokenSchema });

// CU-AUT-04 P2 Restablecer (desde el enlace del correo)
export const restablecerSchema = z
  .object({
    token: tokenSchema,
    password: passwordSchema,
    confirmarPassword: z.string({ message: "Confirmá la contraseña" }),
  })
  .refine((d) => coinciden(d.password, d.confirmarPassword), {
    path: ["confirmarPassword"],
    message: "Las contraseñas no coinciden",
  });

// CU-AUT-04 A3 Cambio de contraseña con sesión activa (y cambio obligatorio de la temporal)
export const cambiarPasswordSchema = z
  .object({
    actual: z.string({ message: "Ingresá tu contraseña actual" }).min(1, "Ingresá tu contraseña actual"),
    password: passwordSchema,
    confirmarPassword: z.string({ message: "Confirmá la contraseña" }),
  })
  .refine((d) => coinciden(d.password, d.confirmarPassword), {
    path: ["confirmarPassword"],
    message: "Las contraseñas no coinciden",
  })
  .refine((d) => d.actual !== d.password, { path: ["password"], message: "La nueva contraseña debe ser distinta de la actual" });

export type RegistroInput = z.infer<typeof registroSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RestablecerInput = z.infer<typeof restablecerSchema>;
export type CambiarPasswordInput = z.infer<typeof cambiarPasswordSchema>;
