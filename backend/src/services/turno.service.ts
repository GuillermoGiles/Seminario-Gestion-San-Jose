import type { Prisma, Turno } from "@prisma/client";
import { prisma } from "../config/prisma";
import { AppError } from "../errors/AppError";
import { horasHasta, hoyAR, yaPaso } from "../utils/fechas";
import { serviciosDelTurno } from "../utils/turnoServicios";
import { RECORDATORIO_HORAS, RECORDATORIO_MARGEN_HORAS } from "../config/negocio";
import type { ReservaInput, TurnoFiltro, TurnoManualInput } from "../validations/turno.validation";
import { clienteDelActor, esCliente, SIN_PERMISO, verificarAlcance, type Actor } from "./alcance.service";
import { serviciosElegidos, validarFranja } from "./agenda.service";
import * as configuracion from "./configuracion.service";
import { comprobante, notificarTurno } from "./notificacion.service";
import { precioVigente } from "./precio.service";

// ─────────────────────────────────────────────────────────────────────────────
// Módulo 3 · Turnos: CU-AGE-02 Reservar, CU-AGE-03 Cancelar, CU-AGE-04 Reprogramar,
// CU-AGE-07 Asignar Manualmente. Cada uno invoca CU-AGE-05 (notificación).
// ─────────────────────────────────────────────────────────────────────────────

const turnoInclude = {
  cliente: { select: { id: true, nombre: true, apellido: true, dni: true, telefono: true, email: true } },
  vehiculo: { select: { id: true, patente: true, marca: true, modelo: true } },
  servicios: serviciosDelTurno,
  detalle: { select: { id: true } },
} satisfies Prisma.TurnoInclude;

/**
 * RN-02: el Cliente cancela o reprograma con al menos N horas de anticipación
 * (parametrizable). El personal (Administrador o Empleado) no tiene restricción.
 * Un turno "a reprogramar" lo generó el local (bloqueo de agenda): no aplica RN-02.
 */
function acciones(t: Pick<Turno, "estado" | "fecha" | "hora">, actor: Actor, anticipacionHoras: number) {
  const vigente = (t.estado === "CONFIRMADO" || t.estado === "A_REPROGRAMAR") && !yaPaso(t.fecha, t.hora);
  const enPlazo = !esCliente(actor) || t.estado === "A_REPROGRAMAR" || horasHasta(t.fecha, t.hora) >= anticipacionHoras;
  return {
    puedeCancelar: vigente && enPlazo,
    puedeReprogramar: vigente && enPlazo,
    fueraDePlazo: vigente && !enPlazo, // A1: debe solicitarse al local
  };
}

/** Grilla de turnos (CU-AGE-03 / CU-AGE-04). RN-01: el cliente ve solo los suyos. */
export async function findAll(f: TurnoFiltro, actor: Actor) {
  const propio = await clienteDelActor(actor);
  const where: Prisma.TurnoWhereInput = {
    clienteId: propio ?? undefined,
    vehiculoId: f.vehiculoId,
    estado: f.estado,
    fecha: f.desde || f.hasta ? { gte: f.desde, lte: f.hasta } : undefined,
  };
  if (f.texto && propio === null) {
    const t = f.texto;
    where.OR = [
      { cliente: { apellido: { contains: t, mode: "insensitive" } } },
      { cliente: { nombre: { contains: t, mode: "insensitive" } } },
      { cliente: { dni: { contains: t } } },
      { vehiculo: { patente: { contains: t.replace(/[\s-]/g, "").toUpperCase() } } },
    ];
  }
  const { anticipacionMinCancelHoras } = await configuracion.obtener();
  const turnos = await prisma.turno.findMany({ where, include: turnoInclude, orderBy: [{ fecha: "asc" }, { hora: "asc" }] });
  return turnos.map((t) => ({ ...t, ...acciones(t, actor, anticipacionMinCancelHoras) }));
}

async function obtenerConAlcance(id: number, actor: Actor) {
  const t = await prisma.turno.findUnique({ where: { id }, include: turnoInclude });
  if (!t) throw new AppError(404, "Turno no encontrado");
  await verificarAlcance(actor, t.clienteId);
  return t;
}

/** Detalle del turno con el historial de notificaciones (CU-AGE-05 paso 3). */
export async function findById(id: number, actor: Actor) {
  const t = await obtenerConAlcance(id, actor);
  const { anticipacionMinCancelHoras } = await configuracion.obtener();
  const notificaciones = await prisma.notificacion.findMany({
    where: { turnoId: id },
    orderBy: { createdAt: "desc" },
    select: { id: true, tipo: true, resultado: true, intentos: true, fechaEnvio: true, observacion: true, createdAt: true },
  });
  return { ...t, ...acciones(t, actor, anticipacionMinCancelHoras), notificaciones };
}

/** Comprobante del turno (A1 de CU-AGE-05: siempre disponible en el panel del cliente). */
export async function comprobanteDe(id: number, actor: Actor) {
  await obtenerConAlcance(id, actor);
  const t = await prisma.turno.findUniqueOrThrow({ where: { id }, include: { cliente: true, vehiculo: true, servicios: serviciosDelTurno } });
  return comprobante(t);
}

/**
 * ¿El turno ya está dentro de la ventana del recordatorio de 48 h? Entonces no se manda:
 * el cliente acaba de recibir el correo de confirmación o reprogramación.
 */
function dentroDelRecordatorio(fecha: string, hora: string) {
  return horasHasta(fecha, hora) <= RECORDATORIO_HORAS + RECORDATORIO_MARGEN_HORAS;
}

/** Alta común a CU-AGE-02 y CU-AGE-07. */
async function registrar(datos: ReservaInput & { clienteId: number; canal: "WEB" | "TELEFONO" | "PRESENCIAL" }) {
  const vehiculo = await prisma.vehiculo.findUnique({ where: { id: datos.vehiculoId } });
  if (!vehiculo || vehiculo.clienteId !== datos.clienteId) {
    throw new AppError(400, "El vehículo no pertenece al cliente", { campo: "vehiculoId" });
  }
  if (!vehiculo.activo) throw new AppError(400, "El vehículo está inactivo y no admite nuevas reservas", { campo: "vehiculoId" });
  const { servicios, duracionMin } = await serviciosElegidos(datos.servicioIds);
  const items: { servicioId: number; precio: number; duracionMin: number; orden: number }[] = [];
  for (const [orden, s] of servicios.entries()) {
    const precio = await precioVigente(s.id);
    if (precio === null) throw new AppError(400, `"${s.nombre}" todavía no tiene un precio vigente`, { campo: "servicioIds" });
    items.push({ servicioId: s.id, precio, duracionMin: s.duracionMin, orden });
  }
  const precio = Math.round(items.reduce((acc, i) => acc + i.precio, 0) * 100) / 100;

  const turno = await prisma.$transaction(async (tx) => {
    await validarFranja(tx, { fecha: datos.fecha, hora: datos.hora, duracionMin, vehiculoId: vehiculo.id });
    return tx.turno.create({
      data: {
        fecha: datos.fecha,
        hora: datos.hora,
        duracionMin,
        precio, // RN-04 precio pactado (suma de los servicios)
        canal: datos.canal,
        observaciones: datos.observaciones ?? null,
        clienteId: datos.clienteId,
        vehiculoId: vehiculo.id,
        servicios: { create: items },
        // Reservado con menos anticipación que el recordatorio: ya recibe la confirmación
        recordatorioEnviado: dentroDelRecordatorio(datos.fecha, datos.hora),
      },
    });
  });
  await notificarTurno(turno.id, "CONFIRMADO");
  return prisma.turno.findUniqueOrThrow({ where: { id: turno.id }, include: turnoInclude });
}

/** CU-AGE-02 Reservar Turno (Cliente). */
export async function reservar(datos: ReservaInput, actor: Actor) {
  const clienteId = await clienteDelActor(actor);
  if (clienteId === null) throw new AppError(403, "La reserva en línea es para clientes. Usá \"Asignar turno\"");
  const vehiculo = await prisma.vehiculo.findUnique({ where: { id: datos.vehiculoId }, select: { clienteId: true } });
  if (!vehiculo || vehiculo.clienteId !== clienteId) throw new AppError(403, SIN_PERMISO); // A3
  return registrar({ ...datos, clienteId, canal: "WEB" });
}

/** CU-AGE-07 Asignar Turno Manualmente (Administrador o Empleado). */
export async function asignarManual(datos: TurnoManualInput) {
  return registrar(datos);
}

function exigirVigente(t: Turno, actor: Actor, anticipacionHoras: number, accion: "cancelar" | "reprogramar") {
  const a = acciones(t, actor, anticipacionHoras);
  if (a.fueraDePlazo) {
    throw new AppError(
      400,
      `Solo podés ${accion} con al menos ${anticipacionHoras} h de anticipación. Comunicate con el local para hacerlo`,
      { codigo: "FUERA_DE_PLAZO" },
    );
  }
  if (!a.puedeCancelar) throw new AppError(400, `El turno no se puede ${accion}: ya fue cancelado, realizado o su horario pasó`);
}

/** CU-AGE-03 Cancelar Turno. */
export async function cancelar(id: number, motivo: string, actor: Actor) {
  const t = await obtenerConAlcance(id, actor);
  const { anticipacionMinCancelHoras } = await configuracion.obtener();
  exigirVigente(t, actor, anticipacionMinCancelHoras, "cancelar");
  await prisma.turno.update({
    where: { id },
    data: { estado: "CANCELADO", motivoCancelacion: motivo, fechaCancelacion: new Date() },
  });
  await notificarTurno(id, "CANCELADO");
  return findById(id, actor);
}

/** CU-AGE-04 Reprogramar Turno: mismo turno, nueva fecha y hora. */
export async function reprogramar(id: number, datos: { fecha: string; hora: string }, actor: Actor) {
  const t = await obtenerConAlcance(id, actor);
  const { anticipacionMinCancelHoras } = await configuracion.obtener();
  exigirVigente(t, actor, anticipacionMinCancelHoras, "reprogramar");
  if (t.fecha === datos.fecha && t.hora === datos.hora && t.estado === "CONFIRMADO") {
    throw new AppError(400, "Elegí una franja distinta a la actual", { campo: "hora" }); // A3
  }
  await prisma.$transaction(async (tx) => {
    await validarFranja(tx, { ...datos, duracionMin: t.duracionMin, vehiculoId: t.vehiculoId, excluirTurnoId: id }); // A1
    await tx.turno.update({
      where: { id },
      data: {
        fecha: datos.fecha,
        hora: datos.hora,
        estado: "CONFIRMADO",
        reprogramado: true,
        recordatorioEnviado: dentroDelRecordatorio(datos.fecha, datos.hora),
      },
    });
  });
  await notificarTurno(id, "REPROGRAMADO");
  return findById(id, actor);
}

/** El personal marca que el vehículo ingresó al taller (estado "en curso"). */
export async function iniciar(id: number) {
  const t = await prisma.turno.findUnique({ where: { id } });
  if (!t) throw new AppError(404, "Turno no encontrado");
  if (t.estado !== "CONFIRMADO") throw new AppError(400, "Solo se puede iniciar un turno confirmado");
  if (t.fecha > hoyAR()) throw new AppError(400, "El turno es de una fecha futura");
  return prisma.turno.update({ where: { id }, data: { estado: "EN_CURSO" }, include: turnoInclude });
}

/** Turnos del día para el personal (punto de partida de CU-SER-01). */
export async function delDia(fecha: string = hoyAR()) {
  return prisma.turno.findMany({
    where: { fecha, estado: { in: ["CONFIRMADO", "EN_CURSO", "REALIZADO"] } },
    include: turnoInclude,
    orderBy: { hora: "asc" },
  });
}
