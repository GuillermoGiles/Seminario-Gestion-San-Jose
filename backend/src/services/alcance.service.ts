import type { Request } from "express";
import { prisma } from "../config/prisma";
import { AppError } from "../errors/AppError";

/**
 * RN-01 Aislamiento de datos: un Actor con rol Cliente solo accede a los registros
 * vinculados a su idCliente. El Administrador (y el Empleado) acceden a todos.
 */
export const SIN_PERMISO = "No tenés permiso sobre este registro";

export type Actor = NonNullable<Request["usuario"]>;

export const esCliente = (actor: Actor) => actor.rol === "CLIENTE";

/** idCliente del actor si es CLIENTE; null si es personal del local. */
export async function clienteDelActor(actor: Actor): Promise<number | null> {
  if (!esCliente(actor)) return null;
  const ficha = await prisma.cliente.findUnique({ where: { usuarioId: actor.id }, select: { id: true } });
  if (!ficha) throw new AppError(409, "Completá tus datos de cliente para continuar", { codigo: "SIN_FICHA" });
  return ficha.id;
}

/** Lanza 403 si el actor es un cliente y el registro pertenece a otro. */
export async function verificarAlcance(actor: Actor, clienteIdDelRegistro: number) {
  const propio = await clienteDelActor(actor);
  if (propio !== null && propio !== clienteIdDelRegistro) throw new AppError(403, SIN_PERMISO);
}
