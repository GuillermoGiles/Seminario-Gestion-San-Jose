import { z } from "zod";
import { fechaSchema, horaSchema, textoOpcional } from "./common.validation";

export { idParamSchema } from "./common.validation";

const id = (msg: string) => z.number({ message: msg }).int().positive(msg);

/** Un turno puede incluir varios servicios (máximo 5, sin repetir). */
export const MAX_SERVICIOS_TURNO = 5;
const servicioIdsSchema = z
  .array(id("Elegí al menos un servicio"), { message: "Elegí al menos un servicio" })
  .min(1, "Elegí al menos un servicio")
  .max(MAX_SERVICIOS_TURNO, `Podés elegir hasta ${MAX_SERVICIOS_TURNO} servicios por turno`)
  .refine((ids) => new Set(ids).size === ids.length, "Hay servicios repetidos");

/** En la URL: ?servicioIds=1,3 (o el parámetro repetido). */
const servicioIdsQuery = z.preprocess(
  (v) => (Array.isArray(v) ? v : typeof v === "string" ? v.split(",") : v),
  z.array(z.coerce.number().int().positive("Elegí al menos un servicio"), { message: "Elegí al menos un servicio" }),
).pipe(servicioIdsSchema);

// CU-AGE-01 Consultar Disponibilidad
export const disponibilidadQuerySchema = z.object({
  servicioIds: servicioIdsQuery,
  fecha: fechaSchema,
});

export const disponibilidadMesQuerySchema = z.object({
  servicioIds: servicioIdsQuery,
  mes: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "El mes debe tener formato AAAA-MM"),
});

// CU-AGE-02 Reservar Turno (Cliente)
export const reservaSchema = z.object({
  vehiculoId: id("Elegí el vehículo"),
  servicioIds: servicioIdsSchema,
  fecha: fechaSchema,
  hora: horaSchema,
  observaciones: textoOpcional(250),
});

// CU-AGE-07 Asignar Turno Manualmente (Administrador)
export const turnoManualSchema = reservaSchema.extend({
  clienteId: id("Elegí el cliente"),
  canal: z.enum(["TELEFONO", "PRESENCIAL"], { message: "Elegí el canal de contacto" }),
});

// CU-AGE-03 Cancelar Turno
export const cancelarSchema = z.object({
  motivo: z.string({ message: "Indicá el motivo" }).trim().min(3, "Indicá el motivo de la cancelación").max(250, "Máximo 250 caracteres"),
});

// CU-AGE-04 Reprogramar Turno
export const reprogramarSchema = z.object({ fecha: fechaSchema, hora: horaSchema });

// Grilla de turnos (compartida por CU-AGE-03 y CU-AGE-04)
export const turnoFiltroSchema = z.object({
  desde: fechaSchema.optional(),
  hasta: fechaSchema.optional(),
  estado: z.enum(["CONFIRMADO", "EN_CURSO", "REALIZADO", "CANCELADO", "A_REPROGRAMAR"]).optional(),
  texto: z.string().trim().max(50).optional(),
  vehiculoId: z.coerce.number().int().positive().optional(),
});

// CU-AGE-06 Gestionar Agenda · bloqueo de horarios
export const bloqueoSchema = z
  .object({
    fechaDesde: fechaSchema,
    fechaHasta: fechaSchema,
    horaDesde: horaSchema.optional().or(z.literal("").transform(() => undefined)),
    horaHasta: horaSchema.optional().or(z.literal("").transform(() => undefined)),
    motivo: z.enum(["FERIADO", "MANTENIMIENTO", "OTRO"], { message: "Elegí el motivo" }),
    descripcion: textoOpcional(100),
    confirmar: z.boolean().optional(),
  })
  .superRefine((b, ctx) => {
    if (b.fechaHasta < b.fechaDesde) {
      ctx.addIssue({ code: "custom", path: ["fechaHasta"], message: "La fecha hasta debe ser igual o posterior a la fecha desde" });
    }
    if (!!b.horaDesde !== !!b.horaHasta) {
      ctx.addIssue({ code: "custom", path: [b.horaDesde ? "horaHasta" : "horaDesde"], message: "Completá ambas horas o dejalas vacías para bloquear el día completo" });
    }
    if (b.horaDesde && b.horaHasta && b.horaHasta <= b.horaDesde) {
      ctx.addIssue({ code: "custom", path: ["horaHasta"], message: "La hora hasta debe ser posterior a la hora desde" });
    }
  });

export const semanaQuerySchema = z.object({ desde: fechaSchema });

export type BloqueoInput = Omit<z.infer<typeof bloqueoSchema>, "confirmar">;
export type ReservaInput = z.infer<typeof reservaSchema>;
export type TurnoManualInput = z.infer<typeof turnoManualSchema>;
export type TurnoFiltro = z.infer<typeof turnoFiltroSchema>;
