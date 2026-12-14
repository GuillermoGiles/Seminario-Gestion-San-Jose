import { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma";
import { AppError } from "../errors/AppError";
import type { ClienteCreate, ClienteUpdate } from "../validations/cliente.validation";
import { hoyAR } from "../utils/fechas";
import { esCliente, verificarAlcance, type Actor } from "./alcance.service";
import { serviciosDelTurno } from "../utils/turnoServicios";

// ─────────────────────────────────────────────────────────────────────────────
// Módulo 2 · Clientes (CU-CLI-01 Registrar Datos de Cliente, CU-CLI-03 Editar Datos)
// ─────────────────────────────────────────────────────────────────────────────

export async function findAll(filtro: { texto?: string }) {
  const where: Prisma.ClienteWhereInput = {};
  const t = filtro.texto;
  if (t) {
    where.OR = [
      { nombre: { contains: t, mode: "insensitive" } },
      { apellido: { contains: t, mode: "insensitive" } },
      { dni: { contains: t.replace(/\D/g, "") || t } },
      { email: { contains: t, mode: "insensitive" } },
      { telefono: { contains: t } },
      { vehiculos: { some: { patente: { contains: t.replace(/[\s-]/g, "").toUpperCase() } } } },
    ];
  }
  const clientes = await prisma.cliente.findMany({
    where,
    include: {
      vehiculos: { where: { activo: true }, select: { id: true, patente: true } },
      usuario: { select: { id: true, activo: true } },
    },
    orderBy: [{ apellido: "asc" }, { nombre: "asc" }],
  });
  return clientes.map(({ usuario, ...c }) => ({ ...c, tieneCuenta: Boolean(usuario) }));
}

/** Ficha del cliente con sus vehículos y próximos turnos. RN-01. */
export async function findById(id: number, actor: Actor) {
  const cliente = await prisma.cliente.findUnique({
    where: { id },
    include: {
      vehiculos: { orderBy: [{ activo: "desc" }, { patente: "asc" }] },
      turnos: {
        where: { fecha: { gte: hoyAR() }, estado: { in: ["CONFIRMADO", "EN_CURSO", "A_REPROGRAMAR"] } },
        include: { servicios: serviciosDelTurno, vehiculo: { select: { patente: true } } },
        orderBy: [{ fecha: "asc" }, { hora: "asc" }],
      },
      usuario: { select: { id: true, email: true, activo: true } },
    },
  });
  if (!cliente) throw new AppError(404, "Cliente no encontrado");
  await verificarAlcance(actor, cliente.id);
  return cliente;
}

/** Ficha del cliente autenticado (o null si todavía no la completó). */
export async function miFicha(actor: Actor) {
  const ficha = await prisma.cliente.findUnique({ where: { usuarioId: actor.id }, select: { id: true } });
  return ficha ? findById(ficha.id, actor) : null;
}

/**
 * CU-CLI-01. Administrador: alta presencial (ficha sin cuenta).
 * Cliente: completa su propia ficha la primera vez (cuentas creadas por el administrador).
 */
export async function create(datos: ClienteCreate, actor: Actor) {
  if (esCliente(actor) && (await prisma.cliente.findUnique({ where: { usuarioId: actor.id } }))) {
    throw new AppError(409, "Ya tenés tus datos de cliente registrados");
  }
  const existente = await prisma.cliente.findUnique({ where: { dni: datos.dni } });
  if (existente) {
    // A1: ofrece abrir la ficha existente en lugar de duplicarla (al cliente no se le revela)
    if (!esCliente(actor)) {
      throw new AppError(409, "El DNI ya está registrado", { campo: "dni", clienteId: existente.id, codigo: "DNI_EXISTENTE" });
    }
    if (existente.usuarioId) throw new AppError(409, "El DNI ya está asociado a otra cuenta", { campo: "dni" });
    // La ficha la había cargado el local: se vincula a la cuenta del cliente
    return prisma.cliente.update({
      where: { id: existente.id },
      data: { usuarioId: actor.id, nombre: datos.nombre, apellido: datos.apellido, telefono: datos.telefono, email: datos.email },
    });
  }
  return prisma.cliente.create({
    data: { ...datos, usuarioId: esCliente(actor) ? actor.id : undefined },
  });
}

/** CU-CLI-03 (Formulario Cliente). El DNI no se modifica. */
export async function update(id: number, datos: ClienteUpdate, actor: Actor) {
  const cliente = await prisma.cliente.findUnique({ where: { id } });
  if (!cliente) throw new AppError(404, "Cliente no encontrado");
  await verificarAlcance(actor, id); // A1
  return prisma.cliente.update({ where: { id }, data: datos });
}
