import type { Bloqueo, Prisma } from "@prisma/client";
import { prisma } from "../config/prisma";
import { AppError } from "../errors/AppError";
import { aHora, aMinutos, diaSemana, horaActualAR, hoyAR, sumarDias } from "../utils/fechas";
import { nombresServicios, serviciosDelTurno } from "../utils/turnoServicios";
import type { BloqueoInput } from "../validations/turno.validation";
import * as configuracion from "./configuracion.service";
import { notificarTurno } from "./notificacion.service";

// ─────────────────────────────────────────────────────────────────────────────
// CU-AGE-01 Consultar Disponibilidad y CU-AGE-06 Gestionar Agenda
// Los horarios libres se calculan según duración del servicio, capacidad (puestos
// simultáneos), horarios de atención por día, intervalo entre franjas y bloqueos.
// ─────────────────────────────────────────────────────────────────────────────

/** Estados que ocupan lugar en la agenda. */
export const ESTADOS_OCUPAN = ["CONFIRMADO", "EN_CURSO"] as const;

type Db = Prisma.TransactionClient | typeof prisma;
type TurnoAgenda = { id: number; fecha: string; hora: string; duracionMin: number; vehiculoId: number };
export type EstadoFranja = "DISPONIBLE" | "OCUPADO" | "BLOQUEADO";
export interface Franja {
  hora: string;
  estado: EstadoFranja;
}

interface Contexto {
  config: Awaited<ReturnType<typeof configuracion.obtener>>;
  turnos: TurnoAgenda[];
  bloqueos: Bloqueo[];
  hoy: string;
  ahora: string;
}

async function cargarContexto(desde: string, hasta: string, db: Db = prisma, excluirTurnoId?: number): Promise<Contexto> {
  const [config, turnos, bloqueos] = await Promise.all([
    configuracion.obtener(),
    db.turno.findMany({
      where: { fecha: { gte: desde, lte: hasta }, estado: { in: [...ESTADOS_OCUPAN] }, id: excluirTurnoId ? { not: excluirTurnoId } : undefined },
      select: { id: true, fecha: true, hora: true, duracionMin: true, vehiculoId: true },
    }),
    db.bloqueo.findMany({ where: { fechaDesde: { lte: hasta }, fechaHasta: { gte: desde } } }),
  ]);
  return { config, turnos, bloqueos, hoy: hoyAR(), ahora: horaActualAR() };
}

const seSuperponen = (a1: number, a2: number, b1: number, b2: number) => a1 < b2 && b1 < a2;

/** ¿El bloqueo cubre la franja [ini, fin) del día? Sin horas = día completo. */
function bloqueoCubre(b: Bloqueo, fecha: string, ini: number, fin: number) {
  if (fecha < b.fechaDesde || fecha > b.fechaHasta) return false;
  if (!b.horaDesde || !b.horaHasta) return true;
  return seSuperponen(ini, fin, aMinutos(b.horaDesde), aMinutos(b.horaHasta));
}

/** Máximo de turnos simultáneos dentro de [ini, fin). */
function maxSimultaneos(turnosDia: TurnoAgenda[], ini: number, fin: number) {
  const puntos = new Set<number>([ini]);
  for (const t of turnosDia) {
    const s = aMinutos(t.hora);
    if (s > ini && s < fin) puntos.add(s);
  }
  let max = 0;
  for (const p of puntos) {
    const n = turnosDia.filter((t) => {
      const s = aMinutos(t.hora);
      return s <= p && p < s + t.duracionMin;
    }).length;
    max = Math.max(max, n);
  }
  return max;
}

export function fueraDeRango(fecha: string, ctx: Pick<Contexto, "hoy" | "config">) {
  return fecha < ctx.hoy || fecha > sumarDias(ctx.hoy, ctx.config.anticipacionMaxDias);
}

/** Franjas de un día para un servicio de `duracion` minutos. */
function franjasDelDia(fecha: string, duracion: number, ctx: Contexto): { cerrado: boolean; franjas: Franja[] } {
  const horario = ctx.config.horarios.find((h) => h.diaSemana === diaSemana(fecha));
  if (!horario || horario.cerrado || !horario.abre || !horario.cierra) return { cerrado: true, franjas: [] };

  const abre = aMinutos(horario.abre);
  const cierra = aMinutos(horario.cierra);
  const turnosDia = ctx.turnos.filter((t) => t.fecha === fecha);
  const franjas: Franja[] = [];
  for (let ini = abre; ini + duracion <= cierra; ini += ctx.config.intervaloMin) {
    const fin = ini + duracion;
    const hora = aHora(ini);
    if (fecha === ctx.hoy && hora <= ctx.ahora) continue; // franjas que ya pasaron
    let estado: EstadoFranja = "DISPONIBLE";
    if (ctx.bloqueos.some((b) => bloqueoCubre(b, fecha, ini, fin))) estado = "BLOQUEADO";
    else if (maxSimultaneos(turnosDia, ini, fin) >= ctx.config.capacidad) estado = "OCUPADO";
    franjas.push({ hora, estado });
  }
  return { cerrado: false, franjas };
}

/**
 * Servicios elegidos para un turno (uno o más). Valida que existan y estén activos, y que no
 * se elija un combo junto con un servicio que ya incluye. La duración del turno es la suma.
 */
export async function serviciosElegidos(ids: number[], db: Db = prisma) {
  const unicos = [...new Set(ids)];
  const encontrados = await db.servicio.findMany({
    where: { id: { in: unicos } },
    include: { incluye: { select: { servicioId: true, servicio: { select: { nombre: true, esLavado: true } } } } },
  });
  const servicios = unicos.map((id) => encontrados.find((s) => s.id === id));
  if (servicios.some((s) => !s || !s.activo)) {
    throw new AppError(400, "Algún servicio elegido no existe o no está activo", { campo: "servicioIds" });
  }
  const lista = servicios as NonNullable<(typeof servicios)[number]>[];
  for (const combo of lista.filter((s) => s.tipo === "COMBO")) {
    const repetido = lista.find((s) => combo.incluye.some((i) => i.servicioId === s.id));
    if (repetido) {
      throw new AppError(400, `"${repetido.nombre}" ya está incluido en el combo "${combo.nombre}"`, { campo: "servicioIds" });
    }
  }
  // Un solo lavado por turno: el elegido suelto o el que trae un combo
  const lavados = lista.filter((s) => s.esLavado || s.incluye.some((i) => i.servicio.esLavado));
  if (lavados.length > 1) {
    const combo = lavados.find((s) => s.tipo === "COMBO");
    throw new AppError(
      400,
      combo ? `El combo "${combo.nombre}" ya incluye un lavado: no se puede sumar otro` : "Elegí un solo lavado por turno",
      { campo: "servicioIds" },
    );
  }
  return { servicios: lista, duracionMin: lista.reduce((acc, s) => acc + s.duracionMin, 0) };
}

/** CU-AGE-01. A1: sin horarios → sugiere las 3 próximas fechas con disponibilidad. */
export async function disponibilidad(servicioIds: number[], fecha: string) {
  const { servicios, duracionMin } = await serviciosElegidos(servicioIds);
  const hoy = hoyAR();
  const config = await configuracion.obtener();
  const limite = sumarDias(hoy, config.anticipacionMaxDias);
  if (fueraDeRango(fecha, { hoy, config })) {
    // A2: fecha pasada o posterior al máximo configurado
    throw new AppError(400, `Elegí una fecha entre hoy y el ${limite.split("-").reverse().join("/")}`, { campo: "fecha" });
  }
  const ctx = await cargarContexto(fecha, limite);
  const { cerrado, franjas } = franjasDelDia(fecha, duracionMin, ctx);
  const libres = franjas.filter((f) => f.estado === "DISPONIBLE").length;

  let sugerencias: { fecha: string; horarios: number }[] = [];
  if (libres === 0) {
    for (let f = sumarDias(fecha, 1); f <= limite && sugerencias.length < 3; f = sumarDias(f, 1)) {
      const n = franjasDelDia(f, duracionMin, ctx).franjas.filter((x) => x.estado === "DISPONIBLE").length;
      if (n > 0) sugerencias.push({ fecha: f, horarios: n });
    }
  }
  return {
    servicios: servicios.map((s) => ({ id: s.id, nombre: s.nombre, duracionMin: s.duracionMin })),
    duracionMin,
    fecha,
    cerrado,
    franjas,
    disponibles: libres,
    sugerencias,
  };
}

/** Calendario mensual: cantidad de horarios libres por día (los días sin disponibilidad se atenúan). */
export async function disponibilidadMes(servicioIds: number[], mes: string) {
  const { duracionMin } = await serviciosElegidos(servicioIds);
  const desde = `${mes}-01`;
  const [a, m] = mes.split("-").map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const hasta = `${mes}-${String(ultimo).padStart(2, "0")}`;
  const ctx = await cargarContexto(desde, hasta);
  const dias = [];
  for (let f = desde; f <= hasta; f = sumarDias(f, 1)) {
    if (fueraDeRango(f, ctx)) {
      dias.push({ fecha: f, estado: "FUERA_DE_RANGO", disponibles: 0 });
      continue;
    }
    const { cerrado, franjas } = franjasDelDia(f, duracionMin, ctx);
    const n = franjas.filter((x) => x.estado === "DISPONIBLE").length;
    dias.push({ fecha: f, estado: cerrado ? "CERRADO" : n > 0 ? "DISPONIBLE" : "SIN_DISPONIBILIDAD", disponibles: n });
  }
  return { mes, dias };
}

/**
 * Verificación dentro de la transacción de reserva/reprogramación (CU-AGE-02 paso 5).
 * Se toma un lock por fecha (pg_advisory_xact_lock) para que dos reservas simultáneas
 * de la misma franja no superen la capacidad (A1 "horario tomado en simultáneo").
 */
export async function validarFranja(
  tx: Prisma.TransactionClient,
  datos: { fecha: string; hora: string; duracionMin: number; vehiculoId: number; excluirTurnoId?: number },
) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"agenda:" + datos.fecha}))`;
  const ctx = await cargarContexto(datos.fecha, datos.fecha, tx, datos.excluirTurnoId);
  if (fueraDeRango(datos.fecha, ctx)) throw new AppError(400, "La fecha está fuera del rango permitido", { campo: "fecha" });

  const ini = aMinutos(datos.hora);
  const fin = ini + datos.duracionMin;
  // A2: el vehículo ya tiene un turno en esa franja
  const delVehiculo = ctx.turnos.some(
    (t) => t.vehiculoId === datos.vehiculoId && t.fecha === datos.fecha && seSuperponen(ini, fin, aMinutos(t.hora), aMinutos(t.hora) + t.duracionMin),
  );
  if (delVehiculo) {
    throw new AppError(409, "El vehículo ya tiene un turno confirmado en esa franja", { codigo: "VEHICULO_SUPERPUESTO" });
  }
  const franja = franjasDelDia(datos.fecha, datos.duracionMin, ctx).franjas.find((f) => f.hora === datos.hora);
  if (!franja || franja.estado !== "DISPONIBLE") {
    throw new AppError(409, "El horario elegido ya no está disponible. Elegí otro", { codigo: "HORARIO_NO_DISPONIBLE" });
  }
}

// ── CU-AGE-06 Gestionar Agenda ───────────────────────────────────────────────

/** Vista semanal (filas = horas, columnas = días): celdas Libre, Ocupada y Bloqueada. */
export async function semana(desde: string) {
  const hasta = sumarDias(desde, 6);
  const config = await configuracion.obtener();
  const [turnos, bloqueos] = await Promise.all([
    prisma.turno.findMany({
      where: { fecha: { gte: desde, lte: hasta }, estado: { in: ["CONFIRMADO", "EN_CURSO", "REALIZADO", "A_REPROGRAMAR"] } },
      include: {
        vehiculo: { select: { patente: true } },
        servicios: serviciosDelTurno,
        cliente: { select: { nombre: true, apellido: true } },
      },
      orderBy: [{ fecha: "asc" }, { hora: "asc" }],
    }),
    prisma.bloqueo.findMany({ where: { fechaDesde: { lte: hasta }, fechaHasta: { gte: desde } }, orderBy: { fechaDesde: "asc" } }),
  ]);
  const dias = Array.from({ length: 7 }, (_, i) => {
    const fecha = sumarDias(desde, i);
    const h = config.horarios.find((x) => x.diaSemana === diaSemana(fecha))!;
    return { fecha, cerrado: h.cerrado, abre: h.abre, cierra: h.cierra };
  });
  const abiertos = dias.filter((d) => !d.cerrado && d.abre && d.cierra);
  const min = abiertos.length ? Math.min(...abiertos.map((d) => aMinutos(d.abre!))) : 8 * 60;
  const max = abiertos.length ? Math.max(...abiertos.map((d) => aMinutos(d.cierra!))) : 17 * 60;
  const horas: string[] = [];
  for (let m = min; m < max; m += config.intervaloMin) horas.push(aHora(m));
  return { desde, hasta, capacidad: config.capacidad, intervaloMin: config.intervaloMin, dias, horas, turnos, bloqueos };
}

export async function listarBloqueos(desde?: string) {
  return prisma.bloqueo.findMany({
    where: { fechaHasta: { gte: desde ?? hoyAR() } },
    orderBy: [{ fechaDesde: "asc" }, { horaDesde: "asc" }],
  });
}

/** Turnos confirmados que quedarían dentro del bloqueo. */
async function turnosEnBloqueo(b: BloqueoInput) {
  const turnos = await prisma.turno.findMany({
    where: { fecha: { gte: b.fechaDesde, lte: b.fechaHasta }, estado: "CONFIRMADO" },
    include: {
      cliente: { select: { nombre: true, apellido: true } },
      vehiculo: { select: { patente: true } },
      servicios: serviciosDelTurno,
    },
    orderBy: [{ fecha: "asc" }, { hora: "asc" }],
  });
  const ficticio = { ...b, horaDesde: b.horaDesde ?? null, horaHasta: b.horaHasta ?? null } as Bloqueo;
  return turnos.filter((t) => bloqueoCubre(ficticio, t.fecha, aMinutos(t.hora), aMinutos(t.hora) + t.duracionMin));
}

/** CU-AGE-06 pasos 2-5. A1: hay turnos confirmados → se listan; al confirmar pasan a "a reprogramar". */
export async function crearBloqueo(datos: BloqueoInput & { confirmar?: boolean }) {
  const { confirmar, ...b } = datos;
  const afectados = await turnosEnBloqueo(b);
  if (afectados.length > 0 && !confirmar) {
    throw new AppError(409, `El bloqueo afecta ${afectados.length} turno${afectados.length === 1 ? "" : "s"} confirmado${afectados.length === 1 ? "" : "s"}. Si confirmás, pasan a "a reprogramar"`, {
      codigo: "TURNOS_AFECTADOS",
      turnos: afectados.map((t) => ({
        id: t.id,
        fecha: t.fecha,
        hora: t.hora,
        cliente: `${t.cliente.apellido}, ${t.cliente.nombre}`,
        patente: t.vehiculo.patente,
        servicio: nombresServicios(t.servicios),
      })),
    });
  }
  const bloqueo = await prisma.$transaction(async (tx) => {
    const creado = await tx.bloqueo.create({ data: { ...b, horaDesde: b.horaDesde ?? null, horaHasta: b.horaHasta ?? null } });
    if (afectados.length) {
      await tx.turno.updateMany({ where: { id: { in: afectados.map((t) => t.id) } }, data: { estado: "A_REPROGRAMAR" } });
    }
    return creado;
  });
  for (const t of afectados) await notificarTurno(t.id, "A_REPROGRAMAR");
  return { bloqueo, turnosAReprogramar: afectados.length };
}

/** A2: desbloqueo. La franja vuelve a estar libre. */
export async function eliminarBloqueo(id: number) {
  const b = await prisma.bloqueo.findUnique({ where: { id } });
  if (!b) throw new AppError(404, "Bloqueo no encontrado");
  await prisma.bloqueo.delete({ where: { id } });
}
