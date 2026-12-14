import type { EstadoTurno, Prisma } from "@prisma/client";
import { prisma, num } from "../config/prisma";
import { AppError } from "../errors/AppError";
import { MIN_TURNOS_REPRESENTATIVO } from "../config/negocio";
import { aHora, aMinutos, diaSemana, diasDelMes, fechaDMA, horaActualAR, hoyAR, sumarDias, sumarMeses } from "../utils/fechas";
import * as configuracion from "./configuracion.service";
import { estadoInsumo } from "./insumo.service";
import { nombresServicios, serviciosDelTurno } from "../utils/turnoServicios";

// ─────────────────────────────────────────────────────────────────────────────
// Módulo 5 · Reportes (consultas de solo lectura)
// ─────────────────────────────────────────────────────────────────────────────

const ETIQUETA_ESTADO: Record<EstadoTurno, string> = {
  CONFIRMADO: "Confirmado",
  EN_CURSO: "En curso",
  REALIZADO: "Realizado",
  CANCELADO: "Cancelado",
  A_REPROGRAMAR: "A reprogramar",
};

/** A2 de CU-REP-01 / A3 de CU-REP-03: desde ≤ hasta y como máximo 12 meses. */
function validarRango(desde: string, hasta: string) {
  if (desde > hasta) throw new AppError(400, "La fecha desde debe ser anterior o igual a la fecha hasta", { campo: "hasta" });
  if (hasta > sumarMeses(desde, 12)) throw new AppError(400, "El rango no puede superar los 12 meses", { campo: "hasta" });
}

// ── CSV (UTF-8, separador ";", fechas dd/mm/aaaa, decimales con coma) ────────
const decimalAR = (v: number) => v.toFixed(2).replace(".", ",");
function celda(v: unknown) {
  const s = v === null || v === undefined ? "" : String(v);
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export function aCSV(encabezados: string[], filas: unknown[][]) {
  return "﻿" + [encabezados, ...filas].map((f) => f.map(celda).join(";")).join("\r\n");
}

// ── CU-REP-01 Generar Reporte de Turnos y Servicios ──────────────────────────
export async function turnos(f: { desde: string; hasta: string; estados?: EstadoTurno[]; servicioId?: number }) {
  validarRango(f.desde, f.hasta);
  const where: Prisma.TurnoWhereInput = {
    fecha: { gte: f.desde, lte: f.hasta },
    estado: f.estados?.length ? { in: f.estados } : undefined,
    servicios: f.servicioId ? { some: { servicioId: f.servicioId } } : undefined,
  };
  const [lista, serviciosRealizados] = await Promise.all([
    prisma.turno.findMany({
      where,
      include: {
        cliente: { select: { nombre: true, apellido: true } },
        vehiculo: { select: { patente: true } },
        servicios: serviciosDelTurno,
      },
      orderBy: [{ fecha: "desc" }, { hora: "desc" }],
    }),
    prisma.detalleServicio.count({
      where: {
        fechaRealizacion: { gte: f.desde, lte: f.hasta },
        items: f.servicioId ? { some: { servicioId: f.servicioId } } : undefined,
      },
    }),
  ]);
  const filas = lista.map((t) => ({
    id: t.id,
    fecha: t.fecha,
    hora: t.hora,
    cliente: `${t.cliente.apellido}, ${t.cliente.nombre}`,
    patente: t.vehiculo.patente,
    servicio: nombresServicios(t.servicios),
    estado: t.estado,
    importe: num(t.precio),
  }));
  const realizados = filas.filter((t) => t.estado === "REALIZADO");
  return {
    desde: f.desde,
    hasta: f.hasta,
    totales: {
      totalTurnos: filas.length,
      realizados: realizados.length,
      cancelados: filas.filter((t) => t.estado === "CANCELADO").length,
      serviciosRealizados,
      ingresosEstimados: Math.round(realizados.reduce((a, t) => a + t.importe, 0) * 100) / 100,
    },
    filas,
  };
}

export function turnosCSV(r: Awaited<ReturnType<typeof turnos>>) {
  return aCSV(
    ["N.º turno", "Fecha", "Hora", "Cliente", "Patente", "Servicio", "Estado", "Importe"],
    r.filas.map((t) => [t.id, fechaDMA(t.fecha), t.hora, t.cliente, t.patente, t.servicio, ETIQUETA_ESTADO[t.estado], decimalAR(t.importe)]),
  );
}

// ── CU-REP-02 Visualizar Estadísticas de Ocupación ───────────────────────────
export async function ocupacion(anio: number, mes: number) {
  const mm = String(mes).padStart(2, "0");
  const desde = `${anio}-${mm}-01`;
  const hasta = `${anio}-${mm}-${String(diasDelMes(anio, mes)).padStart(2, "0")}`;
  const [config, lista, bloqueos] = await Promise.all([
    configuracion.obtener(),
    prisma.turno.findMany({
      where: { fecha: { gte: desde, lte: hasta }, estado: { not: "CANCELADO" } },
      include: { servicios: serviciosDelTurno },
    }),
    prisma.bloqueo.findMany({ where: { fechaDesde: { lte: hasta }, fechaHasta: { gte: desde } } }),
  ]);

  // Horas disponibles = (minutos de atención del día − bloqueos) × capacidad, sumado en el mes
  let minutosDisponibles = 0;
  for (let f = desde; f <= hasta; f = sumarDias(f, 1)) {
    const h = config.horarios.find((x) => x.diaSemana === diaSemana(f));
    if (!h || h.cerrado || !h.abre || !h.cierra) continue;
    const abre = aMinutos(h.abre);
    const cierra = aMinutos(h.cierra);
    let libres = cierra - abre;
    for (const b of bloqueos.filter((b) => f >= b.fechaDesde && f <= b.fechaHasta)) {
      if (!b.horaDesde || !b.horaHasta) libres = 0;
      else libres -= Math.max(0, Math.min(cierra, aMinutos(b.horaHasta)) - Math.max(abre, aMinutos(b.horaDesde)));
    }
    minutosDisponibles += Math.max(0, libres) * config.capacidad;
  }
  const minutosReservados = lista.reduce((a, t) => a + t.duracionMin, 0);

  const porHora = new Map<number, number>();
  const porServicio = new Map<string, number>();
  const porDia = new Map<string, number>();
  for (const t of lista) {
    const h = Math.floor(aMinutos(t.hora) / 60);
    porHora.set(h, (porHora.get(h) ?? 0) + 1);
    // Un turno con varios servicios suma uno a cada servicio
    for (const s of t.servicios) porServicio.set(s.servicio.nombre, (porServicio.get(s.servicio.nombre) ?? 0) + 1);
    porDia.set(t.fecha, (porDia.get(t.fecha) ?? 0) + 1);
  }
  const franjas = [...porHora.entries()].sort((a, b) => a[0] - b[0]).map(([h, n]) => ({ franja: `${aHora(h * 60)} – ${aHora((h + 1) * 60)}`, turnos: n }));
  const pico = [...porHora.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
  const servicios = [...porServicio.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([servicio, turnos]) => ({ servicio, turnos }));
  const dias = Array.from({ length: diasDelMes(anio, mes) }, (_, i) => {
    const fecha = `${anio}-${mm}-${String(i + 1).padStart(2, "0")}`;
    return { dia: i + 1, fecha, turnos: porDia.get(fecha) ?? 0 };
  });

  return {
    anio,
    mes,
    totalTurnos: lista.length,
    ocupacion: minutosDisponibles ? Math.round((minutosReservados / minutosDisponibles) * 1000) / 10 : 0,
    horasReservadas: Math.round((minutosReservados / 60) * 10) / 10,
    horasDisponibles: Math.round((minutosDisponibles / 60) * 10) / 10,
    servicioMasSolicitado: servicios[0]?.servicio ?? null,
    horarioPico: pico ? `${aHora(pico[0] * 60)} – ${aHora((pico[0] + 1) * 60)}` : null,
    porFranja: franjas,
    serviciosMasVendidos: servicios,
    porDia: dias,
    representativo: lista.length >= MIN_TURNOS_REPRESENTATIVO, // A1
  };
}

// ── CU-REP-03 Generar Reporte de Stock ───────────────────────────────────────
export async function stock(f: { desde: string; hasta: string; insumoId?: number; soloBajoUmbral?: boolean }) {
  validarRango(f.desde, f.hasta);
  const insumos = await prisma.insumo.findMany({
    where: { id: f.insumoId },
    include: { movimientos: { where: { fecha: { gte: new Date(`${f.desde}T00:00:00-03:00`) } }, orderBy: { fecha: "asc" } } },
    orderBy: [{ nombre: "asc" }, { marca: "asc" }],
  });
  const finRango = new Date(`${sumarDias(f.hasta, 1)}T00:00:00-03:00`);
  const r2 = (v: number) => Math.round(v * 100) / 100;
  let filas = insumos.map((i) => {
    const desdeInicio = i.movimientos; // movimientos desde "desde" hasta hoy
    const posteriores = desdeInicio.filter((m) => m.fecha >= finRango);
    const enRango = desdeInicio.filter((m) => m.fecha < finRango);
    const stockActual = num(i.stockActual);
    const stockFinal = r2(stockActual - posteriores.reduce((a, m) => a + num(m.cantidad), 0));
    const stockInicial = r2(stockFinal - enRango.reduce((a, m) => a + num(m.cantidad), 0));
    const suma = (tipo: string) => r2(enRango.filter((m) => m.tipo === tipo).reduce((a, m) => a + num(m.cantidad), 0));
    const { estado, pendienteRegularizacion } = estadoInsumo({ stockActual: stockFinal, umbralMinimo: i.umbralMinimo });
    return {
      id: i.id,
      insumo: i.nombre,
      marca: i.marca,
      unidad: i.unidad,
      stockInicial,
      ingresos: suma("INGRESO"),
      consumo: r2(-suma("EGRESO")),
      ajustes: suma("AJUSTE"),
      stockActual: stockFinal,
      umbral: num(i.umbralMinimo),
      estado,
      pendienteRegularizacion,
    };
  });
  if (f.soloBajoUmbral) filas = filas.filter((x) => x.estado === "BAJO_UMBRAL");
  const total = (k: "stockInicial" | "ingresos" | "consumo" | "ajustes" | "stockActual") => r2(filas.reduce((a, x) => a + x[k], 0));
  return {
    desde: f.desde,
    hasta: f.hasta,
    filas,
    totales: { stockInicial: total("stockInicial"), ingresos: total("ingresos"), consumo: total("consumo"), ajustes: total("ajustes"), stockActual: total("stockActual") },
    criticos: filas.filter((x) => x.estado === "BAJO_UMBRAL").length,
  };
}

export function stockCSV(r: Awaited<ReturnType<typeof stock>>) {
  return aCSV(
    ["Insumo", "Marca", "Unidad", "Stock inicial", "Ingresos", "Consumo", "Ajustes", "Stock actual", "Umbral", "Estado"],
    [
      ...r.filas.map((x) => [
        x.insumo, x.marca, x.unidad, decimalAR(x.stockInicial), decimalAR(x.ingresos), decimalAR(x.consumo), decimalAR(x.ajustes),
        decimalAR(x.stockActual), decimalAR(x.umbral), x.estado === "BAJO_UMBRAL" ? "Bajo umbral" : "OK",
      ]),
      ["Totales", "", "", decimalAR(r.totales.stockInicial), decimalAR(r.totales.ingresos), decimalAR(r.totales.consumo), decimalAR(r.totales.ajustes), decimalAR(r.totales.stockActual), "", ""],
    ],
  );
}

// ── CU-REP-04 Consultar Panel General ────────────────────────────────────────
export async function panel() {
  const hoy = hoyAR();
  const mes = hoy.slice(0, 7);
  const ahora = horaActualAR();
  const [turnosHoy, insumos, realizadosMes, notifError] = await Promise.all([
    prisma.turno.findMany({
      where: { fecha: hoy, estado: { not: "CANCELADO" } },
      include: { cliente: { select: { nombre: true, apellido: true } }, vehiculo: { select: { patente: true } }, servicios: serviciosDelTurno },
      orderBy: { hora: "asc" },
    }),
    prisma.insumo.findMany({ where: { activo: true } }),
    prisma.turno.aggregate({ where: { fecha: { gte: `${mes}-01`, lte: `${mes}-31` }, estado: "REALIZADO" }, _sum: { precio: true } }),
    prisma.notificacion.count({ where: { resultado: "ERROR" } }),
  ]);
  const estados = insumos.map((i) => estadoInsumo(i));
  return {
    fecha: hoy,
    turnosHoy: turnosHoy.length,
    turnosPendientesHoy: turnosHoy.filter((t) => t.estado === "CONFIRMADO" || t.estado === "EN_CURSO").length,
    insumosBajoUmbral: estados.filter((e) => e.estado === "BAJO_UMBRAL").length,
    insumosPendientesRegularizacion: estados.filter((e) => e.pendienteRegularizacion).length, // CU-SER-05 A1/A2
    ingresosMes: num(realizadosMes._sum.precio ?? 0),
    notificacionesConError: notifError,
    proximosTurnos: turnosHoy
      .filter((t) => (t.estado === "CONFIRMADO" || t.estado === "EN_CURSO") && (t.estado === "EN_CURSO" || t.hora >= ahora))
      .slice(0, 5)
      .map((t) => ({
        id: t.id,
        hora: t.hora,
        patente: t.vehiculo.patente,
        cliente: `${t.cliente.apellido}, ${t.cliente.nombre}`,
        servicio: nombresServicios(t.servicios),
        estado: t.estado,
      })),
  };
}

/** Panel del cliente: próximos turnos, vehículos con próximo service y comprobantes. */
export async function panelCliente(clienteId: number) {
  const hoy = hoyAR();
  const [turnos, vehiculos] = await Promise.all([
    prisma.turno.findMany({
      where: { clienteId, fecha: { gte: hoy }, estado: { in: ["CONFIRMADO", "EN_CURSO", "A_REPROGRAMAR"] } },
      include: { vehiculo: { select: { patente: true } }, servicios: serviciosDelTurno },
      orderBy: [{ fecha: "asc" }, { hora: "asc" }],
      take: 5,
    }),
    prisma.vehiculo.findMany({ where: { clienteId, activo: true }, orderBy: { patente: "asc" } }),
  ]);
  return { proximosTurnos: turnos, vehiculos };
}
