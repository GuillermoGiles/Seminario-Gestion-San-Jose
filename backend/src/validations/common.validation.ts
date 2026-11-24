import { z } from "zod";
import { normalizarPatente, PATENTE_REGEX } from "../utils/patente";

// ─────────────────────────────────────────────────────────────────────────────
// Catálogo de validaciones de la Actividad N.º 6 (sección 4.0.1).
// Todas las especificaciones de casos de uso referencian estos códigos.
// ─────────────────────────────────────────────────────────────────────────────

/** V-01 Email: formato usuario@dominio.ext, máx. 254, se normaliza a minúsculas y sin espacios. */
export const emailSchema = z
  .string({ message: "El correo electrónico es obligatorio" })
  .trim()
  .toLowerCase()
  .max(254, "El correo no puede superar los 254 caracteres")
  .email("El formato del correo no es válido (usuario@dominio.ext)");

/** V-02 DNI: 7 a 8 dígitos, sin puntos ni espacios (se aceptan al escribir y se quitan). */
export const dniSchema = z
  .string({ message: "El DNI es obligatorio" })
  .trim()
  .transform((v) => v.replace(/[.\s]/g, ""))
  .refine((v) => /^\d{7,8}$/.test(v), "El DNI debe tener 7 u 8 dígitos");

/** V-03 Teléfono: 8 a 15 dígitos; se admite + inicial. Se quitan espacios y guiones. */
export const telefonoSchema = z
  .string({ message: "El teléfono es obligatorio" })
  .trim()
  .transform((v) => v.replace(/[\s\-()]/g, ""))
  .refine((v) => /^\+?\d{8,15}$/.test(v), "El teléfono debe tener entre 8 y 15 dígitos (se admite + inicial)");

/** V-04 Contraseña: 8 a 64, al menos 1 mayúscula, 1 minúscula y 1 número. */
export const passwordSchema = z
  .string({ message: "La contraseña es obligatoria" })
  .min(8, "La contraseña debe tener al menos 8 caracteres")
  .max(64, "La contraseña no puede superar los 64 caracteres")
  .refine((v) => /[A-Z]/.test(v), "La contraseña debe tener al menos una mayúscula")
  .refine((v) => /[a-z]/.test(v), "La contraseña debe tener al menos una minúscula")
  .refine((v) => /\d/.test(v), "La contraseña debe tener al menos un número");

/** V-05 Patente: AAA123 o AB123CD; se convierte a mayúsculas y se quitan espacios y guiones. */
export const patenteSchema = z
  .string({ message: "La patente es obligatoria" })
  .trim()
  .transform(normalizarPatente)
  .refine((p) => p.length >= 6 && p.length <= 7 && PATENTE_REGEX.test(p), "La patente debe tener el formato AAA123 o AB123CD");

/** Capitaliza cada palabra: "juan carlos" → "Juan Carlos", "o'brien" → "O'Brien". */
export function capitalizar(texto: string): string {
  return texto
    .toLowerCase()
    .replace(/(^|[\s'-])(\p{L})/gu, (_m, sep: string, letra: string) => sep + letra.toUpperCase());
}

/** V-06 Nombre / Apellido: 2 a 50, solo letras, espacios, apóstrofe y guion. Salida capitalizada. */
export const nombrePersonaSchema = (campo = "El nombre") =>
  z
    .string({ message: `${campo} es obligatorio` })
    .trim()
    .transform((v) => v.replace(/\s+/g, " "))
    .pipe(
      z
        .string()
        .min(2, `${campo} debe tener al menos 2 caracteres`)
        .max(50, `${campo} no puede superar los 50 caracteres`)
        .refine((v) => /^[\p{L}\s'-]+$/u.test(v), `${campo} solo admite letras, espacios, apóstrofe y guion`),
    )
    .transform(capitalizar);

/** V-07 Año: entre 1950 y (año actual + 1). */
export const anioSchema = z
  .number({ message: "El año es obligatorio" })
  .int("El año debe ser un número entero")
  .refine((v) => v >= 1950 && v <= new Date().getFullYear() + 1, `El año debe estar entre 1950 y ${new Date().getFullYear() + 1}`);

/** V-08 Kilometraje: entero ≥ 0. */
export const kmSchema = z
  .number({ message: "El kilometraje es obligatorio" })
  .int("El kilometraje debe ser un número entero")
  .min(0, "El kilometraje no puede ser negativo");

/** V-09 Fecha: formato ISO AAAA-MM-DD al guardar. */
export const fechaSchema = z
  .string({ message: "La fecha es obligatoria" })
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "La fecha debe tener formato AAAA-MM-DD")
  .refine((v) => !Number.isNaN(new Date(`${v}T12:00:00Z`).getTime()), "La fecha no es válida");

/** V-10 Hora: HH:mm de 24 h. */
export const horaSchema = z
  .string({ message: "La hora es obligatoria" })
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "La hora debe tener formato HH:mm (24 h)");

/** V-11 Monto: decimal(10,2) > 0. */
export const montoSchema = z
  .number({ message: "El monto es obligatorio" })
  .positive("El monto debe ser mayor a 0")
  .max(99_999_999.99, "El monto es demasiado grande")
  .transform((v) => Math.round(v * 100) / 100);

/** Texto opcional con máximo de caracteres ("" → undefined). */
export const textoOpcional = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo ${max} caracteres`)
    .optional()
    .transform((v) => (v ? v : undefined));

export const idParamSchema = z.object({
  id: z.coerce.number().int().positive("El id debe ser un número positivo"),
});

/** Booleano en query string: "true" / "false". */
export const boolQuery = z
  .enum(["true", "false"])
  .optional()
  .transform((v) => (v === undefined ? undefined : v === "true"));
