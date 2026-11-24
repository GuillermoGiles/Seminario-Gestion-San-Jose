import type { Prisma } from "@prisma/client";
import { prisma, num } from "../config/prisma";
import { hoyAR } from "../utils/fechas";

type Db = Prisma.TransactionClient | typeof prisma;

/**
 * Precio vigente de un servicio en una fecha (CU-SER-04: historial de precios con fecha
 * de vigencia). RN-04: el turno guarda el precio vigente al momento de la reserva.
 */
export async function precioVigente(servicioId: number, fecha: string = hoyAR(), db: Db = prisma): Promise<number | null> {
  const p = await db.precioServicio.findFirst({
    where: { servicioId, vigenteDesde: { lte: fecha } },
    orderBy: [{ vigenteDesde: "desc" }, { id: "desc" }],
  });
  return p ? num(p.precio) : null;
}

/** Precios vigentes de varios servicios a la vez. */
export async function preciosVigentes(fecha: string = hoyAR()): Promise<Map<number, number>> {
  const precios = await prisma.precioServicio.findMany({
    where: { vigenteDesde: { lte: fecha } },
    orderBy: [{ vigenteDesde: "desc" }, { id: "desc" }],
  });
  const mapa = new Map<number, number>();
  for (const p of precios) if (!mapa.has(p.servicioId)) mapa.set(p.servicioId, num(p.precio));
  return mapa;
}
