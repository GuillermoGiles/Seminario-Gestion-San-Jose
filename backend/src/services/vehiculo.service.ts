import { Prisma } from "@prisma/client";
import { prisma } from "../config/prisma";
import { AppError } from "../errors/AppError";
import type { VehiculoBaja, VehiculoCreate, VehiculoFiltro, VehiculoUpdate } from "../validations/vehiculo.validation";
import { horaActualAR, hoyAR } from "../utils/fechas";
import { clienteDelActor, esCliente, SIN_PERMISO, verificarAlcance, type Actor } from "./alcance.service";
import { notificarTurno } from "./notificacion.service";
import { serviciosDelTurno } from "../utils/turnoServicios";

// ─────────────────────────────────────────────────────────────────────────────
// Módulo 2 · Vehículos (CU-CLI-02 a CU-CLI-06)
// ─────────────────────────────────────────────────────────────────────────────

const propietarioSelect = { id: true, nombre: true, apellido: true, dni: true, telefono: true, email: true } as const;

/** Turnos futuros pendientes de un vehículo (los que se cancelan al desactivarlo). */
async function turnosFuturos(vehiculoId: number) {
  const hoy = hoyAR();
  const ahora = horaActualAR();
  return prisma.turno.findMany({
    where: {
      vehiculoId,
      estado: { in: ["CONFIRMADO", "A_REPROGRAMAR"] },
      OR: [{ fecha: { gt: hoy } }, { fecha: hoy, hora: { gte: ahora } }],
    },
    select: { id: true, fecha: true, hora: true, servicios: serviciosDelTurno },
    orderBy: [{ fecha: "asc" }, { hora: "asc" }],
  });
}

export async function findAll(filtro: VehiculoFiltro, actor: Actor) {
  const propio = await clienteDelActor(actor);
  const where: Prisma.VehiculoWhereInput = {
    clienteId: propio ?? filtro.clienteId,
    activo: filtro.activo,
  };
  if (filtro.texto) {
    const t = filtro.texto;
    where.OR = [
      { patente: { contains: t.replace(/[\s-]/g, "").toUpperCase() } },
      { marca: { contains: t, mode: "insensitive" } },
      { modelo: { contains: t, mode: "insensitive" } },
      { cliente: { apellido: { contains: t, mode: "insensitive" } } },
    ];
  }
  return prisma.vehiculo.findMany({
    where,
    include: { cliente: { select: propietarioSelect } },
    orderBy: [{ activo: "desc" }, { patente: "asc" }],
  });
}

/**
 * CU-CLI-04 Consultar Ficha de Vehículo: datos del vehículo, propietario y
 * últimos 5 servicios (A3: "Sin historial disponible" lo resuelve el frontend).
 */
export async function ficha(id: number, actor: Actor) {
  const v = await prisma.vehiculo.findUnique({
    where: { id },
    include: {
      cliente: { select: propietarioSelect },
      servicios: {
        take: 5,
        orderBy: [{ fechaRealizacion: "desc" }, { id: "desc" }],
        include: {
          items: { include: { servicio: { select: { nombre: true } } } },
          empleado: { select: { nombre: true, apellido: true } },
        },
      },
      _count: { select: { servicios: true } },
    },
  });
  if (!v) throw new AppError(404, "Vehículo no registrado");
  await verificarAlcance(actor, v.clienteId); // A1
  const { servicios, _count, ...vehiculo } = v;
  return {
    ...vehiculo,
    totalServicios: _count.servicios,
    ultimosServicios: servicios.map((s) => ({
      id: s.id,
      fecha: s.fechaRealizacion,
      servicio: s.items.map((i) => i.servicio.nombre).join(" + "),
      km: s.kmAlMomento,
      realizadoPor: `${s.empleado.nombre} ${s.empleado.apellido}`,
    })),
    turnosFuturos: await turnosFuturos(id),
  };
}

/** CU-CLI-05 Buscar Vehículo por Patente (incluye CU-CLI-04). */
export async function buscarPorPatente(patente: string, actor: Actor) {
  const v = await prisma.vehiculo.findUnique({ where: { patente }, select: { id: true } });
  if (!v) throw new AppError(404, "Vehículo no registrado", { codigo: "NO_REGISTRADO", patente }); // A1
  return ficha(v.id, actor);
}

/** CU-CLI-02 Registrar Vehículo. */
export async function create(datos: VehiculoCreate, actor: Actor) {
  const propio = await clienteDelActor(actor);
  const clienteId = propio ?? datos.clienteId;
  if (!clienteId) throw new AppError(400, "Indicá el propietario del vehículo", { campo: "clienteId" });
  if (propio !== null && datos.clienteId && datos.clienteId !== propio) throw new AppError(403, SIN_PERMISO); // A3
  if (!(await prisma.cliente.findUnique({ where: { id: clienteId } }))) throw new AppError(404, "Cliente no encontrado");

  // A1: patente ya registrada
  if (await prisma.vehiculo.findUnique({ where: { patente: datos.patente } })) {
    throw new AppError(409, "La patente ya está registrada. Verificá el dato", { campo: "patente" });
  }
  const { clienteId: _omit, ...resto } = datos;
  return prisma.vehiculo.create({ data: { ...resto, clienteId } });
}

/** CU-CLI-03 (Formulario Vehículo). La patente no se modifica. */
export async function update(id: number, datos: VehiculoUpdate, actor: Actor) {
  const v = await prisma.vehiculo.findUnique({ where: { id } });
  if (!v) throw new AppError(404, "Vehículo no registrado");
  await verificarAlcance(actor, v.clienteId); // A1
  if (!v.activo) throw new AppError(400, "El vehículo está inactivo: su ficha es de solo lectura");

  const { confirmar, ...cambios } = datos;
  // A3: kilometraje menor al actual → advertir y pedir confirmación explícita
  if (cambios.km < v.km && !confirmar) {
    throw new AppError(409, `El kilometraje ingresado (${cambios.km}) es menor al actual (${v.km}). ¿Confirmás el cambio?`, {
      codigo: "KM_MENOR",
      kmActual: v.km,
    });
  }
  return prisma.vehiculo.update({ where: { id }, data: { ...cambios, observaciones: cambios.observaciones ?? null } });
}

/** CU-CLI-06 paso 2: datos del diálogo de confirmación. */
export async function previaBaja(id: number) {
  const v = await prisma.vehiculo.findUnique({ where: { id }, select: { id: true, patente: true, marca: true, modelo: true, activo: true } });
  if (!v) throw new AppError(404, "Vehículo no registrado");
  const turnos = await turnosFuturos(id);
  return { ...v, cantidadTurnosFuturos: turnos.length, turnosFuturos: turnos };
}

/** CU-CLI-06 Desactivar Vehículo (RN-03: baja lógica, conserva el historial). */
export async function desactivar(id: number, datos: VehiculoBaja, actor: Actor) {
  if (esCliente(actor)) throw new AppError(403, SIN_PERMISO);
  const v = await prisma.vehiculo.findUnique({ where: { id } });
  if (!v) throw new AppError(404, "Vehículo no registrado");
  if (!v.activo) throw new AppError(400, "El vehículo ya está inactivo");

  const turnos = await turnosFuturos(id);
  // A1: turnos pendientes → se listan y se pide confirmación
  if (turnos.length > 0 && !datos.confirmar) {
    throw new AppError(409, `El vehículo tiene ${turnos.length} turno${turnos.length === 1 ? "" : "s"} futuro${turnos.length === 1 ? "" : "s"}. Si confirmás, se cancelan`, {
      codigo: "TURNOS_PENDIENTES",
      turnos,
    });
  }

  await prisma.$transaction([
    prisma.turno.updateMany({
      where: { id: { in: turnos.map((t) => t.id) } },
      data: { estado: "CANCELADO", motivoCancelacion: "Baja del vehículo", fechaCancelacion: new Date() },
    }),
    prisma.vehiculo.update({
      where: { id },
      data: { activo: false, motivoBaja: datos.motivo, observacionBaja: datos.observacion ?? null, fechaBaja: new Date() },
    }),
  ]);
  for (const t of turnos) await notificarTurno(t.id, "CANCELADO");
  return { mensaje: "Vehículo desactivado", turnosCancelados: turnos.length };
}
