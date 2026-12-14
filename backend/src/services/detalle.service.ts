import { Prisma } from "@prisma/client";
import { prisma, num } from "../config/prisma";
import { AppError } from "../errors/AppError";
import { hoyAR, sumarMeses } from "../utils/fechas";
import type { DetalleServicioInput } from "../validations/servicio.validation";
import { verificarAlcance, type Actor } from "./alcance.service";
import { estadoInsumo } from "./insumo.service";
import { precioVigente } from "./precio.service";
import { serviciosDelTurno } from "../utils/turnoServicios";
import { exigirCantidadValida } from "../utils/unidades";

// ─────────────────────────────────────────────────────────────────────────────
// CU-SER-01 Registrar Servicio Realizado (incluye CU-SER-05 Descontar Insumos del Stock)
// CU-SER-02 Consultar Historial del Vehículo
// ─────────────────────────────────────────────────────────────────────────────

type Tx = Prisma.TransactionClient;
const redondear = (v: number) => Math.round(v * 100) / 100;

/** Personal que puede figurar como "Empleado responsable" (usuarios con legajo). */
export async function empleados() {
  return prisma.usuario.findMany({
    where: { activo: true, legajo: { not: null }, rol: { in: ["EMPLEADO", "ADMIN"] } },
    select: { id: true, nombre: true, apellido: true, legajo: true, rol: true },
    orderBy: [{ apellido: "asc" }, { nombre: "asc" }],
  });
}

/** Datos para el formulario: vehículo, turnos del día y sugerencia de insumos habituales. */
export async function preparar(vehiculoId: number) {
  const v = await prisma.vehiculo.findUnique({
    where: { id: vehiculoId },
    include: { cliente: { select: { nombre: true, apellido: true } } },
  });
  if (!v) throw new AppError(404, "Vehículo no registrado");
  const turnos = await prisma.turno.findMany({
    where: { vehiculoId, fecha: hoyAR(), estado: { in: ["CONFIRMADO", "EN_CURSO"] }, detalle: null },
    include: { servicios: serviciosDelTurno },
    orderBy: { hora: "asc" },
  });
  return { vehiculo: v, turnos };
}

/**
 * CU-SER-05: descuenta del inventario, registra un movimiento EGRESO por insumo y
 * marca "pendiente de regularización" si el stock quedó negativo (A2).
 */
async function descontarInsumos(tx: Tx, detalleId: number, insumos: { insumoId: number; cantidad: number }[], usuarioId: number) {
  const criticos: string[] = [];
  for (const item of insumos) {
    const actualizado = await tx.insumo.update({
      where: { id: item.insumoId },
      data: { stockActual: { decrement: item.cantidad } },
    });
    const { estado, pendienteRegularizacion } = estadoInsumo(actualizado);
    await tx.movimientoStock.create({
      data: {
        insumoId: item.insumoId,
        tipo: "EGRESO",
        cantidad: -item.cantidad,
        stockResultante: actualizado.stockActual,
        detalleId,
        usuarioId,
        observacion: pendienteRegularizacion ? "Stock insuficiente: pendiente de regularización" : null,
      },
    });
    await tx.detalleInsumo.create({
      data: { detalleId, insumoId: item.insumoId, cantidad: item.cantidad, pendienteRegularizacion },
    });
    if (estado === "BAJO_UMBRAL") criticos.push(`${actualizado.nombre}${actualizado.marca ? ` ${actualizado.marca}` : ""}`); // A3
  }
  return criticos;
}

/**
 * Próximo service estimado "según el tipo de aceite o filtro" (Act. 2): el menor de los
 * intervalos (km / meses) de los insumos utilizados que los tengan definidos.
 */
function proximoService(insumos: { intervaloKm: number | null; intervaloMeses: number | null }[], km: number, fecha: string) {
  const kms = insumos.map((i) => i.intervaloKm).filter((x): x is number => x !== null);
  const meses = insumos.map((i) => i.intervaloMeses).filter((x): x is number => x !== null);
  return {
    kmProximoService: kms.length ? km + Math.min(...kms) : null,
    fechaProximoService: meses.length ? sumarMeses(fecha, Math.min(...meses)) : null,
  };
}

export async function registrar(datos: DetalleServicioInput, actor: Actor) {
  // Precondición: vehículo registrado y activo
  const vehiculo = await prisma.vehiculo.findUnique({ where: { id: datos.vehiculoId } });
  if (!vehiculo) throw new AppError(404, "Vehículo no registrado", { campo: "vehiculoId" });
  if (!vehiculo.activo) throw new AppError(400, "El vehículo está inactivo", { campo: "vehiculoId" });
  if (datos.fechaRealizacion > hoyAR()) throw new AppError(400, "La fecha de realización no puede ser posterior a hoy", { campo: "fechaRealizacion" });

  // Turno asociado (opcional): del vehículo, confirmado o en curso y sin servicio registrado
  const turno = datos.turnoId
    ? await prisma.turno.findUnique({ where: { id: datos.turnoId }, include: { detalle: { select: { id: true } }, servicios: true } })
    : null;
  if (datos.turnoId) {
    if (!turno || turno.vehiculoId !== vehiculo.id) throw new AppError(400, "El turno no corresponde al vehículo", { campo: "turnoId" });
    if (!["CONFIRMADO", "EN_CURSO"].includes(turno.estado) || turno.detalle) {
      throw new AppError(400, "El turno debe estar confirmado o en curso", { campo: "turnoId" });
    }
  }

  // Empleado responsable: por defecto el usuario de la sesión (debe tener legajo)
  const empleadoId = datos.empleadoId ?? actor.id;
  const empleado = await prisma.usuario.findUnique({ where: { id: empleadoId } });
  if (!empleado || !empleado.activo || !empleado.legajo) {
    throw new AppError(400, "Elegí un empleado responsable con legajo", { campo: "empleadoId" });
  }

  const servicios = await prisma.servicio.findMany({ where: { id: { in: datos.servicioIds } } });
  if (servicios.length !== datos.servicioIds.length) throw new AppError(400, "Algún servicio no existe", { campo: "servicioIds" });
  const insumos = await prisma.insumo.findMany({ where: { id: { in: datos.insumos.map((i) => i.insumoId) } } });
  if (insumos.length !== datos.insumos.length) throw new AppError(400, "Algún insumo no existe", { campo: "insumos" });
  for (const item of datos.insumos) {
    const i = insumos.find((x) => x.id === item.insumoId)!;
    exigirCantidadValida(i.unidad, item.cantidad, "insumos", "La cantidad", i.nombre);
  }

  // Advertencias que el Actor puede confirmar (A1 stock insuficiente, A3 km menor)
  const advertencias: { codigo: string; mensaje: string }[] = [];
  if (datos.kmAlMomento < vehiculo.km) {
    advertencias.push({ codigo: "KM_MENOR", mensaje: `El kilometraje (${datos.kmAlMomento}) es menor al último registrado (${vehiculo.km})` });
  }
  for (const item of datos.insumos) {
    const i = insumos.find((x) => x.id === item.insumoId)!;
    if (num(i.stockActual) < item.cantidad) {
      advertencias.push({
        codigo: "STOCK_INSUFICIENTE",
        mensaje: `Stock insuficiente de ${i.nombre}${i.marca ? ` ${i.marca}` : ""}: hay ${num(i.stockActual)} y se usan ${item.cantidad}. Quedará pendiente de regularización`,
      });
    }
  }
  if (advertencias.length && !datos.confirmar) {
    throw new AppError(409, "Revisá las advertencias antes de guardar", { codigo: "ADVERTENCIAS", advertencias });
  }

  // Precio de cada servicio: el pactado en el turno (RN-04) o el vigente a la fecha
  const items: { servicioId: number; precio: number }[] = [];
  for (const s of servicios) {
    const pactado = turno?.servicios.find((x) => x.servicioId === s.id);
    const precio = pactado ? num(pactado.precio) : ((await precioVigente(s.id, datos.fechaRealizacion)) ?? 0);
    items.push({ servicioId: s.id, precio });
  }
  const total = redondear(items.reduce((acc, i) => acc + i.precio, 0));
  const proximo = proximoService(insumos, datos.kmAlMomento, datos.fechaRealizacion);

  const { detalle, criticos } = await prisma.$transaction(async (tx) => {
    const detalle = await tx.detalleServicio.create({
      data: {
        fechaRealizacion: datos.fechaRealizacion,
        kmAlMomento: datos.kmAlMomento,
        observaciones: datos.observaciones ?? null,
        total,
        ...proximo,
        vehiculoId: vehiculo.id,
        empleadoId,
        turnoId: turno?.id ?? null,
        items: { create: items },
      },
    });
    const criticos = await descontarInsumos(tx, detalle.id, datos.insumos, actor.id); // paso 6
    // Paso 7: actualiza el kilometraje (y el próximo service) y pasa el turno a "realizado"
    await tx.vehiculo.update({
      where: { id: vehiculo.id },
      data: {
        km: datos.kmAlMomento,
        ...(proximo.kmProximoService !== null ? { kmProximoService: proximo.kmProximoService } : {}),
        ...(proximo.fechaProximoService !== null ? { fechaProximoService: proximo.fechaProximoService } : {}),
      },
    });
    if (turno) await tx.turno.update({ where: { id: turno.id }, data: { estado: "REALIZADO" } });
    return { detalle, criticos };
  });

  return { detalle: await obtener(detalle.id), insumosCriticos: criticos, advertencias };
}

const detalleInclude = {
  items: { include: { servicio: { select: { id: true, nombre: true } } } },
  insumos: { include: { insumo: { select: { id: true, nombre: true, marca: true, unidad: true } } } },
  empleado: { select: { id: true, nombre: true, apellido: true } },
  vehiculo: { select: { id: true, patente: true, marca: true, modelo: true, clienteId: true } },
  turno: { select: { id: true, fecha: true, hora: true } },
} satisfies Prisma.DetalleServicioInclude;

async function obtener(id: number) {
  return prisma.detalleServicio.findUniqueOrThrow({ where: { id }, include: detalleInclude });
}

/** CU-SER-02: grilla cronológica (más reciente primero) con filtros de fechas y servicio. RN-01. */
export async function historial(vehiculoId: number, f: { desde?: string; hasta?: string; servicioId?: number }, actor: Actor) {
  const v = await prisma.vehiculo.findUnique({
    where: { id: vehiculoId },
    include: { cliente: { select: { id: true, nombre: true, apellido: true } } },
  });
  if (!v) throw new AppError(404, "Vehículo no registrado");
  await verificarAlcance(actor, v.clienteId); // A2
  const registros = await prisma.detalleServicio.findMany({
    where: {
      vehiculoId,
      fechaRealizacion: f.desde || f.hasta ? { gte: f.desde, lte: f.hasta } : undefined,
      items: f.servicioId ? { some: { servicioId: f.servicioId } } : undefined,
    },
    include: detalleInclude,
    orderBy: [{ fechaRealizacion: "desc" }, { id: "desc" }],
  });
  return {
    vehiculo: v,
    registros: registros.map((r) => ({
      id: r.id,
      fecha: r.fechaRealizacion,
      km: r.kmAlMomento,
      servicios: r.items.map((i) => i.servicio.nombre).join(", "),
      insumos: r.insumos
        .map((i) => `${i.insumo.nombre}${i.insumo.marca ? ` ${i.insumo.marca}` : ""} × ${num(i.cantidad)} ${i.insumo.unidad === "UNIDAD" ? "u." : i.insumo.unidad}`)
        .join(", "),
      realizadoPor: `${r.empleado.nombre} ${r.empleado.apellido}`,
      observaciones: r.observaciones,
      total: num(r.total),
      kmProximoService: r.kmProximoService,
      fechaProximoService: r.fechaProximoService,
      pendienteRegularizacion: r.insumos.some((i) => i.pendienteRegularizacion),
    })),
  };
}
