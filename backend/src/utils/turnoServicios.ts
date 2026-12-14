import type { Prisma } from "@prisma/client";

/** Servicios de un turno (uno o más), en el orden en que se eligieron. */
export const serviciosDelTurno = {
  select: {
    servicioId: true,
    precio: true,
    duracionMin: true,
    servicio: { select: { id: true, nombre: true } },
  },
  orderBy: { orden: "asc" },
} satisfies Prisma.Turno$serviciosArgs;

/** "Cambio de aceite + Lavado básico" */
export function nombresServicios(servicios: { servicio: { nombre: string } }[]) {
  return servicios.map((s) => s.servicio.nombre).join(" + ");
}
