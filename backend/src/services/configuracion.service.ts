import type { Configuracion, HorarioAtencion } from "@prisma/client";
import { prisma } from "../config/prisma";
import { AppError } from "../errors/AppError";
import { CONFIG_POR_DEFECTO, HORARIOS_POR_DEFECTO, SEGURIDAD } from "../config/negocio";
import { aMinutos, hoyAR } from "../utils/fechas";
import type { ConfiguracionInput } from "../validations/configuracion.validation";
import { nombresServicios, serviciosDelTurno } from "../utils/turnoServicios";

export type ConfigCompleta = Configuracion & { horarios: HorarioAtencion[] };

/** Configuración general (CU-REP-05). Si todavía no existe, se crea con los valores por defecto. */
export async function obtener(): Promise<ConfigCompleta> {
  let config = await prisma.configuracion.findUnique({ where: { id: 1 } });
  if (!config) {
    config = await prisma.configuracion.upsert({ where: { id: 1 }, update: {}, create: { id: 1, ...CONFIG_POR_DEFECTO } });
  }
  let horarios = await prisma.horarioAtencion.findMany({ orderBy: { diaSemana: "asc" } });
  if (horarios.length < 7) {
    for (const h of HORARIOS_POR_DEFECTO) {
      await prisma.horarioAtencion.upsert({ where: { diaSemana: h.diaSemana }, update: {}, create: h });
    }
    horarios = await prisma.horarioAtencion.findMany({ orderBy: { diaSemana: "asc" } });
  }
  return { ...config, horarios };
}

/** Datos públicos del local (los usa el sitio y los comprobantes). */
export async function publica() {
  const c = await obtener();
  return {
    nombre: c.nombre,
    direccion: c.direccion,
    telefono: c.telefono,
    emailContacto: c.emailContacto,
    horarios: c.horarios,
    anticipacionMaxDias: c.anticipacionMaxDias,
    anticipacionMinCancelHoras: c.anticipacionMinCancelHoras,
    inactividadMin: SEGURIDAD.inactividadMin,
  };
}

type TurnoAfectado = { id: number; fecha: string; hora: string; duracionMin: number; cliente: string; patente: string; servicio: string };

/**
 * CU-REP-05 A1: un cambio que achica la agenda (menos capacidad, horario más corto,
 * día cerrado) puede dejar turnos futuros fuera. Se listan para pedir confirmación.
 */
async function turnosAfectados(datos: ConfiguracionInput): Promise<TurnoAfectado[]> {
  const futuros = await prisma.turno.findMany({
    where: { fecha: { gte: hoyAR() }, estado: { in: ["CONFIRMADO", "EN_CURSO"] } },
    include: { cliente: true, vehiculo: true, servicios: serviciosDelTurno },
    orderBy: [{ fecha: "asc" }, { hora: "asc" }],
  });
  const afectados: TurnoAfectado[] = [];
  const aceptados = new Map<string, { ini: number; fin: number }[]>(); // por fecha
  for (const t of futuros) {
    const h = datos.horarios.find((x) => x.diaSemana === new Date(`${t.fecha}T12:00:00Z`).getUTCDay());
    const inicio = aMinutos(t.hora);
    const fin = inicio + t.duracionMin;
    let fuera = !h || h.cerrado || !h.abre || !h.cierra || inicio < aMinutos(h.abre) || fin > aMinutos(h.cierra);
    // Capacidad: turnos ya ubicados que se superponen con este en algún momento de su franja
    const delDia = aceptados.get(t.fecha) ?? [];
    if (!fuera) {
      const puntos = [inicio, ...delDia.map((x) => x.ini).filter((x) => x > inicio && x < fin)];
      const max = Math.max(...puntos.map((p) => delDia.filter((x) => x.ini <= p && p < x.fin).length));
      if (max >= datos.capacidad) fuera = true;
    }
    if (fuera) {
      afectados.push({
        id: t.id, fecha: t.fecha, hora: t.hora, duracionMin: t.duracionMin,
        cliente: `${t.cliente.apellido}, ${t.cliente.nombre}`, patente: t.vehiculo.patente, servicio: nombresServicios(t.servicios),
      });
    } else {
      delDia.push({ ini: inicio, fin });
      aceptados.set(t.fecha, delDia);
    }
  }
  return afectados;
}

export async function guardar(datos: ConfiguracionInput, confirmar: boolean) {
  const afectados = await turnosAfectados(datos);
  if (afectados.length > 0 && !confirmar) {
    throw new AppError(409, "La nueva configuración deja turnos existentes fuera del horario o de la capacidad", {
      codigo: "TURNOS_AFECTADOS",
      turnos: afectados,
    });
  }
  const { horarios, ...config } = datos;
  await prisma.$transaction([
    prisma.configuracion.upsert({ where: { id: 1 }, update: config, create: { id: 1, ...config } }),
    ...horarios.map((h) =>
      prisma.horarioAtencion.upsert({
        where: { diaSemana: h.diaSemana },
        update: { abre: h.cerrado ? null : h.abre, cierra: h.cerrado ? null : h.cierra, cerrado: h.cerrado },
        create: { diaSemana: h.diaSemana, abre: h.cerrado ? null : h.abre, cierra: h.cerrado ? null : h.cierra, cerrado: h.cerrado },
      }),
    ),
  ]);
  return { configuracion: await obtener(), turnosAfectados: afectados };
}
