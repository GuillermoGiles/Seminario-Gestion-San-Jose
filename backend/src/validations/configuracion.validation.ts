import { z } from "zod";
import { emailSchema, horaSchema, telefonoSchema } from "./common.validation";

// CU-REP-05 · Especificación de datos e interfaz
const horarioSchema = z
  .object({
    diaSemana: z.number().int().min(0).max(6),
    cerrado: z.boolean(),
    abre: horaSchema.nullable().optional(),
    cierra: horaSchema.nullable().optional(),
  })
  .superRefine((h, ctx) => {
    if (h.cerrado) return;
    if (!h.abre) ctx.addIssue({ code: "custom", path: ["abre"], message: "Indicá la hora de apertura" });
    if (!h.cierra) ctx.addIssue({ code: "custom", path: ["cierra"], message: "Indicá la hora de cierre" });
    if (h.abre && h.cierra && h.cierra <= h.abre) {
      ctx.addIssue({ code: "custom", path: ["cierra"], message: "La hora de cierre debe ser posterior a la de apertura" });
    }
  });

export const configuracionSchema = z.object({
  // Establecimiento
  nombre: z.string().trim().min(3, "Entre 3 y 80 caracteres").max(80, "Entre 3 y 80 caracteres"),
  direccion: z.string().trim().min(1, "La dirección es obligatoria").max(120, "Máximo 120 caracteres"),
  telefono: telefonoSchema,
  emailContacto: emailSchema.nullable().optional().or(z.literal("").transform(() => null)),
  // Horarios (tabla de 7 filas)
  horarios: z
    .array(horarioSchema)
    .length(7, "Se deben indicar los 7 días")
    .refine((hs) => new Set(hs.map((h) => h.diaSemana)).size === 7, "Hay días repetidos"),
  // Agenda
  capacidad: z.number().int().min(1, "Entre 1 y 20").max(20, "Entre 1 y 20"),
  intervaloMin: z.union([z.literal(15), z.literal(30), z.literal(60)], { message: "El intervalo debe ser 15, 30 o 60 minutos" }),
  anticipacionMaxDias: z.number().int().min(1, "Entre 1 y 180").max(180, "Entre 1 y 180"),
  anticipacionMinCancelHoras: z.number().int().min(0, "Entre 0 y 168").max(168, "Entre 0 y 168"),
  // Seguridad
  inactividadMin: z.number().int().min(5, "Entre 5 y 120").max(120, "Entre 5 y 120"),
  intentosLogin: z.number().int().min(3, "Entre 3 y 10").max(10, "Entre 3 y 10"),
  minutosBloqueo: z.number().int().min(5, "Entre 5 y 60").max(60, "Entre 5 y 60"),
  // CU-REP-05 A1: confirmación explícita cuando hay turnos afectados
  confirmar: z.boolean().optional(),
});

export type ConfiguracionInput = Omit<z.infer<typeof configuracionSchema>, "confirmar">;
