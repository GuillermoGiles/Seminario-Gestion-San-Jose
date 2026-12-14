import { Prisma } from "@prisma/client";
import { prisma, num } from "../config/prisma";
import { AppError } from "../errors/AppError";
import type { AjusteInput, IngresoInput, InsumoCreate, InsumoUpdate } from "../validations/insumo.validation";
import { hoyAR } from "../utils/fechas";
import { exigirCantidadValida } from "../utils/unidades";

// ─────────────────────────────────────────────────────────────────────────────
// CU-SER-06 Gestionar Stock de Insumos · CU-SER-07 Registrar Ingreso de Insumos
// ─────────────────────────────────────────────────────────────────────────────

const redondear = (v: number) => Math.round(v * 100) / 100;

/** Estado del insumo: OK, Bajo umbral (A1 / CU-SER-05 A3 "crítico") y pendiente de regularización (stock negativo). */
export function estadoInsumo(i: { stockActual: Prisma.Decimal | number; umbralMinimo: Prisma.Decimal | number }) {
  const stock = num(i.stockActual);
  return {
    estado: stock <= num(i.umbralMinimo) ? ("BAJO_UMBRAL" as const) : ("OK" as const),
    pendienteRegularizacion: stock < 0,
  };
}

export async function findAll(f: { texto?: string; criticos?: boolean; activo?: boolean }) {
  const insumos = await prisma.insumo.findMany({
    where: {
      activo: f.activo,
      OR: f.texto
        ? [{ nombre: { contains: f.texto, mode: "insensitive" } }, { marca: { contains: f.texto, mode: "insensitive" } }]
        : undefined,
    },
    orderBy: [{ nombre: "asc" }, { marca: "asc" }],
  });
  const conEstado = insumos.map((i) => ({ ...i, ...estadoInsumo(i) }));
  return f.criticos ? conEstado.filter((i) => i.estado === "BAJO_UMBRAL") : conEstado;
}

export async function findById(id: number) {
  const i = await prisma.insumo.findUnique({ where: { id } });
  if (!i) throw new AppError(404, "Insumo no encontrado");
  return { ...i, ...estadoInsumo(i) };
}

/** Alta (A3: rechaza si coinciden nombre y marca). El stock inicial queda como movimiento de ingreso. */
export async function create(datos: InsumoCreate, usuarioId: number) {
  const duplicado = await prisma.insumo.findFirst({
    where: { nombre: { equals: datos.nombre, mode: "insensitive" }, marca: { equals: datos.marca, mode: "insensitive" } },
  });
  if (duplicado) throw new AppError(409, "Ya existe un insumo con ese nombre y marca", { campo: "nombre" });
  const { stockInicial, ...resto } = datos;
  const insumo = await prisma.insumo.create({
    data: {
      ...resto,
      stockActual: stockInicial,
      movimientos:
        stockInicial > 0
          ? { create: { tipo: "INGRESO", cantidad: stockInicial, stockResultante: stockInicial, observacion: "Stock inicial", usuarioId, fechaIngreso: hoyAR() } }
          : undefined,
    },
  });
  return findById(insumo.id);
}

/** "Definir umbral" (y los intervalos del próximo service para aceites y filtros). */
export async function update(id: number, datos: InsumoUpdate) {
  const actual = await findById(id);
  exigirCantidadValida(actual.unidad, datos.umbralMinimo, "umbralMinimo", "El umbral mínimo");
  await prisma.insumo.update({ where: { id }, data: datos });
  return findById(id);
}

/** "Ajustar stock": registra un movimiento AJUSTE con el motivo (A2). */
export async function ajustar(id: number, datos: AjusteInput, usuarioId: number) {
  return prisma.$transaction(async (tx) => {
    const i = await tx.insumo.findUnique({ where: { id } });
    if (!i) throw new AppError(404, "Insumo no encontrado");
    exigirCantidadValida(i.unidad, datos.nuevoStock, "nuevoStock", "El nuevo stock");
    const diferencia = redondear(datos.nuevoStock - num(i.stockActual));
    if (diferencia === 0) throw new AppError(400, "El nuevo stock es igual al actual", { campo: "nuevoStock" });
    await tx.insumo.update({ where: { id }, data: { stockActual: datos.nuevoStock } });
    await tx.movimientoStock.create({
      data: {
        insumoId: id,
        tipo: "AJUSTE",
        cantidad: diferencia,
        stockResultante: datos.nuevoStock,
        motivoAjuste: datos.motivo,
        observacion: datos.observacion ?? null,
        usuarioId,
      },
    });
    const actualizado = await tx.insumo.findUniqueOrThrow({ where: { id } });
    return { ...actualizado, ...estadoInsumo(actualizado) };
  });
}

/** CU-SER-07: suma la cantidad, registra el movimiento INGRESO y devuelve el stock resultante. */
export async function ingreso(id: number, datos: IngresoInput, usuarioId: number) {
  if (datos.fechaIngreso > hoyAR()) throw new AppError(400, "La fecha de ingreso no puede ser posterior a hoy", { campo: "fechaIngreso" });
  return prisma.$transaction(async (tx) => {
    const i = await tx.insumo.findUnique({ where: { id } });
    if (!i) throw new AppError(404, "Insumo no encontrado");
    exigirCantidadValida(i.unidad, datos.cantidad, "cantidad", "La cantidad recibida");
    const actualizado = await tx.insumo.update({ where: { id }, data: { stockActual: { increment: datos.cantidad } } });
    await tx.movimientoStock.create({
      data: {
        insumoId: id,
        tipo: "INGRESO",
        cantidad: datos.cantidad,
        stockResultante: actualizado.stockActual,
        fechaIngreso: datos.fechaIngreso,
        proveedor: datos.proveedor ?? null,
        remito: datos.remito ?? null,
        costoUnitario: datos.costoUnitario ?? null,
        usuarioId,
      },
    });
    return { ...actualizado, ...estadoInsumo(actualizado) };
  });
}

/** Movimientos de un insumo (acción "Movimientos" de la grilla). */
export async function movimientos(id: number) {
  await findById(id);
  return prisma.movimientoStock.findMany({
    where: { insumoId: id },
    orderBy: { fecha: "desc" },
    take: 200,
    include: {
      usuario: { select: { nombre: true, apellido: true } },
      detalle: { select: { id: true, vehiculo: { select: { patente: true } } } },
    },
  });
}
