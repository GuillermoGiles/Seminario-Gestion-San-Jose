import { Prisma } from "@prisma/client";
import { prisma, num } from "../config/prisma";
import { AppError } from "../errors/AppError";
import { hoyAR } from "../utils/fechas";
import { exigirCantidadValida } from "../utils/unidades";
import type { ServicioCreate, ServicioUpdate } from "../validations/servicio.validation";
import { precioVigente, preciosVigentes } from "./precio.service";

// ─────────────────────────────────────────────────────────────────────────────
// CU-SER-03 Gestionar Catálogo de Servicios y Combos · CU-SER-04 Actualizar Precios
// ─────────────────────────────────────────────────────────────────────────────

const detalleInclude = {
  incluye: { include: { servicio: { select: { id: true, nombre: true, esLavado: true } } } },
  insumos: { include: { insumo: { select: { id: true, nombre: true, marca: true, unidad: true, stockActual: true } } } },
} satisfies Prisma.ServicioInclude;

export async function findAll(f: { texto?: string; tipo?: "SERVICIO" | "COMBO"; activo?: boolean }) {
  const servicios = await prisma.servicio.findMany({
    where: {
      tipo: f.tipo,
      activo: f.activo,
      nombre: f.texto ? { contains: f.texto, mode: "insensitive" } : undefined,
    },
    include: detalleInclude,
    orderBy: { nombre: "asc" },
  });
  const precios = await preciosVigentes();
  return servicios.map((s) => ({ ...s, precio: precios.get(s.id) ?? null }));
}

export async function findById(id: number) {
  const s = await prisma.servicio.findUnique({
    where: { id },
    include: { ...detalleInclude, precios: { orderBy: [{ vigenteDesde: "desc" }, { id: "desc" }] } },
  });
  if (!s) throw new AppError(404, "Servicio no encontrado");
  return { ...s, precio: await precioVigente(id) };
}

async function validarRelaciones(datos: ServicioUpdate, id?: number) {
  const nombre = await prisma.servicio.findFirst({ where: { nombre: { equals: datos.nombre, mode: "insensitive" }, id: id ? { not: id } : undefined } });
  if (nombre) throw new AppError(409, "Ya existe un servicio con ese nombre", { campo: "nombre" }); // A2

  if (datos.tipo === "COMBO") {
    const componentes = await prisma.servicio.findMany({ where: { id: { in: datos.incluye } } });
    if (componentes.length !== new Set(datos.incluye).size) throw new AppError(400, "Algún servicio del combo no existe", { campo: "incluye" });
    if (componentes.some((c) => c.tipo === "COMBO" || c.id === id)) {
      throw new AppError(400, "Un combo solo puede incluir servicios simples", { campo: "incluye" });
    }
  }
  if (datos.insumos.length) {
    const insumos = await prisma.insumo.findMany({ where: { id: { in: datos.insumos.map((i) => i.insumoId) } } });
    if (insumos.length !== datos.insumos.length) throw new AppError(400, "Algún insumo no existe", { campo: "insumos" });
    for (const item of datos.insumos) {
      const i = insumos.find((x) => x.id === item.insumoId)!;
      exigirCantidadValida(i.unidad, item.cantidad, "insumos", "La cantidad", i.nombre);
    }
  }
}

export async function create(datos: ServicioCreate, usuarioId: number) {
  await validarRelaciones(datos);
  const s = await prisma.servicio.create({
    data: {
      nombre: datos.nombre,
      descripcion: datos.descripcion ?? null,
      tipo: datos.tipo,
      duracionMin: datos.duracionMin,
      activo: datos.activo,
      esLavado: datos.tipo === "SERVICIO" && datos.esLavado,
      precios: { create: { precio: datos.precio, vigenteDesde: hoyAR(), usuarioId } },
      incluye: datos.tipo === "COMBO" ? { create: datos.incluye.map((servicioId) => ({ servicioId })) } : undefined,
      insumos: { create: datos.insumos.map((i) => ({ insumoId: i.insumoId, cantidad: i.cantidad })) },
    },
  });
  return findById(s.id);
}

async function turnosFuturos(servicioId: number) {
  return prisma.turno.count({ where: { servicios: { some: { servicioId } }, fecha: { gte: hoyAR() }, estado: { in: ["CONFIRMADO", "A_REPROGRAMAR"] } } });
}

/** A1: desactivar un servicio con turnos futuros pide confirmación (los turnos se conservan). */
async function confirmarDesactivacion(id: number, confirmar?: boolean) {
  const pendientes = await turnosFuturos(id);
  if (pendientes > 0 && !confirmar) {
    throw new AppError(409, `El servicio tiene ${pendientes} turno${pendientes === 1 ? "" : "s"} futuro${pendientes === 1 ? "" : "s"}. Se conservan, pero no se podrán hacer nuevas reservas. ¿Confirmás?`, {
      codigo: "TURNOS_FUTUROS",
      cantidad: pendientes,
    });
  }
}

export async function update(id: number, datos: ServicioUpdate) {
  const actual = await prisma.servicio.findUnique({ where: { id } });
  if (!actual) throw new AppError(404, "Servicio no encontrado");
  await validarRelaciones(datos, id);
  if (actual.activo && !datos.activo) await confirmarDesactivacion(id, datos.confirmar);
  if (actual.tipo === "SERVICIO" && datos.tipo === "COMBO" && (await prisma.comboServicio.count({ where: { servicioId: id } }))) {
    throw new AppError(400, "El servicio forma parte de un combo: no puede convertirse en combo", { campo: "tipo" });
  }
  await prisma.$transaction([
    prisma.comboServicio.deleteMany({ where: { comboId: id } }),
    prisma.servicioInsumo.deleteMany({ where: { servicioId: id } }),
    prisma.servicio.update({
      where: { id },
      data: {
        nombre: datos.nombre,
        descripcion: datos.descripcion ?? null,
        tipo: datos.tipo,
        duracionMin: datos.duracionMin, // los turnos existentes guardaron su propia duración
        activo: datos.activo,
        esLavado: datos.tipo === "SERVICIO" && datos.esLavado,
        incluye: datos.tipo === "COMBO" ? { create: datos.incluye.map((servicioId) => ({ servicioId })) } : undefined,
        insumos: { create: datos.insumos.map((i) => ({ insumoId: i.insumoId, cantidad: i.cantidad })) },
      },
    }),
  ]);
  return findById(id);
}

export async function cambiarEstado(id: number, activo: boolean, confirmar?: boolean) {
  const actual = await prisma.servicio.findUnique({ where: { id } });
  if (!actual) throw new AppError(404, "Servicio no encontrado");
  if (!activo) await confirmarDesactivacion(id, confirmar);
  await prisma.servicio.update({ where: { id }, data: { activo } });
  return findById(id);
}

// ── CU-SER-04 Actualizar Precios ─────────────────────────────────────────────

/** Grilla de precios con el historial de cada servicio. */
export async function grillaPrecios() {
  const servicios = await prisma.servicio.findMany({
    include: { precios: { orderBy: [{ vigenteDesde: "desc" }, { id: "desc" }], include: { usuario: { select: { nombre: true, apellido: true } } } } },
    orderBy: { nombre: "asc" },
  });
  const hoy = hoyAR();
  return servicios.map((s) => {
    const vigente = s.precios.find((p) => p.vigenteDesde <= hoy) ?? null;
    const programado = s.precios.find((p) => p.vigenteDesde > hoy) ?? null;
    return {
      id: s.id,
      nombre: s.nombre,
      tipo: s.tipo,
      activo: s.activo,
      precioVigente: vigente ? num(vigente.precio) : null,
      vigenteDesde: vigente?.vigenteDesde ?? null,
      programado: programado ? { precio: num(programado.precio), vigenteDesde: programado.vigenteDesde } : null,
      historial: s.precios,
    };
  });
}

function validarVigencia(vigenteDesde: string) {
  if (vigenteDesde < hoyAR()) throw new AppError(400, "La fecha de vigencia no puede ser anterior a hoy", { campo: "vigenteDesde" }); // A3
}

/** Modo individual. Paso 3 (comparación) lo hace el frontend con la grilla; A2: precio igual al vigente. */
export async function actualizarPrecio(datos: { servicioId: number; precio: number; vigenteDesde: string }, usuarioId: number) {
  validarVigencia(datos.vigenteDesde);
  if (!(await prisma.servicio.findUnique({ where: { id: datos.servicioId } }))) throw new AppError(404, "Servicio no encontrado");
  const actual = await precioVigente(datos.servicioId, datos.vigenteDesde);
  if (actual !== null && actual === datos.precio) throw new AppError(400, "El precio es igual al vigente: no hay cambios", { campo: "precio" });
  await prisma.precioServicio.create({ data: { ...datos, usuarioId } });
  return { servicioId: datos.servicioId, anterior: actual, nuevo: datos.precio, vigenteDesde: datos.vigenteDesde };
}

/** Modo masivo: ajuste porcentual (> 0 y ≤ 200 %) sobre los servicios seleccionados. */
export async function ajustePorcentual(datos: { servicioIds: number[]; porcentaje: number; vigenteDesde: string }, usuarioId: number) {
  validarVigencia(datos.vigenteDesde);
  const cambios: { servicioId: number; anterior: number; nuevo: number }[] = [];
  for (const servicioId of new Set(datos.servicioIds)) {
    const anterior = await precioVigente(servicioId, datos.vigenteDesde);
    if (anterior === null) continue;
    const nuevo = Math.round(anterior * (1 + datos.porcentaje / 100) * 100) / 100;
    cambios.push({ servicioId, anterior, nuevo });
  }
  if (cambios.length === 0) throw new AppError(400, "Ninguno de los servicios seleccionados tiene precio vigente");
  await prisma.precioServicio.createMany({
    data: cambios.map((c) => ({ servicioId: c.servicioId, precio: c.nuevo, vigenteDesde: datos.vigenteDesde, usuarioId })),
  });
  return { vigenteDesde: datos.vigenteDesde, cambios };
}
