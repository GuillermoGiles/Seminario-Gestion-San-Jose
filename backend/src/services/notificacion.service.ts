import type { Prisma, TipoNotificacion } from "@prisma/client";
import { prisma, num } from "../config/prisma";
import { correoConfigurado, obtenerTransporter, remitente } from "../config/mail";
import { NOTIF_MAX_INTENTOS, NOTIF_REINTENTO_MIN } from "../config/negocio";
import { URL_FRONTEND } from "../config/env";
import { fechaDMA, hoyAR, sumarDias } from "../utils/fechas";
import { emailSchema } from "../validations/common.validation";
import * as configuracion from "./configuracion.service";

// ─────────────────────────────────────────────────────────────────────────────
// CU-AGE-05 Enviar Notificación de Turno (caso de uso incluido por CU-AGE-02,
// CU-AGE-03, CU-AGE-04 y CU-AGE-07). Actor secundario: Servicio de Correo Electrónico.
//   1. Genera el comprobante con los datos del turno y su estado.
//   2. Envía el correo al cliente.
//   3. Registra el envío en el historial del turno.
//   A1 Falla: mantiene el turno, reintenta hasta 3 veces (cada 5 minutos) y deja el
//      comprobante disponible en el panel del cliente.
//   A2 Cliente sin correo válido: omite el envío y registra la observación.
// ─────────────────────────────────────────────────────────────────────────────

const ETIQUETA_ESTADO: Record<string, string> = {
  CONFIRMADO: "Confirmado",
  REPROGRAMADO: "Reprogramado",
  CANCELADO: "Cancelado",
  A_REPROGRAMAR: "A reprogramar",
  RECORDATORIO: "Recordatorio",
};

/** Envío por SMTP. Sin SMTP configurado el envío se simula (queda registrado igual). */
async function enviarCorreo(destinatario: string, asunto: string, cuerpo: string): Promise<{ ok: boolean; error?: string }> {
  const transporter = obtenerTransporter();
  if (!transporter) return { ok: true };
  try {
    await transporter.sendMail({ from: remitente, to: destinatario, subject: asunto, text: cuerpo });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

const observacionSimulada = () => (correoConfigurado ? undefined : "Envío simulado: no hay servidor SMTP configurado");

/**
 * Crea el registro y hace el primer intento. Si falla queda PENDIENTE para los reintentos.
 * `cuerpoReal` permite enviar un texto distinto del que se guarda (ej. el código de
 * recuperación nunca queda escrito en la base).
 */
export async function registrarYEnviar(datos: {
  tipo: TipoNotificacion;
  destinatario: string | null;
  asunto: string;
  cuerpo: string;
  turnoId?: number;
  cuerpoReal?: string;
}) {
  const { cuerpoReal, ...registro } = datos;
  const destinoValido = registro.destinatario && emailSchema.safeParse(registro.destinatario).success;
  if (!destinoValido) {
    // A2: cliente sin correo válido
    return prisma.notificacion.create({
      data: { ...registro, resultado: "OMITIDO", observacion: "El cliente no tiene un correo electrónico válido: no se envió" },
    });
  }
  const r = await enviarCorreo(registro.destinatario!, registro.asunto, cuerpoReal ?? registro.cuerpo);
  if (r.ok) {
    return prisma.notificacion.create({
      data: { ...registro, resultado: "ENVIADO", intentos: 1, fechaEnvio: new Date(), observacion: observacionSimulada() },
    });
  }
  return prisma.notificacion.create({
    data: {
      ...registro,
      resultado: "PENDIENTE",
      intentos: 1,
      observacion: r.error,
      proximoIntento: new Date(Date.now() + NOTIF_REINTENTO_MIN * 60_000),
    },
  });
}

const turnoComprobanteInclude = {
  cliente: true,
  vehiculo: true,
  servicio: true,
} satisfies Prisma.TurnoInclude;

type TurnoComprobante = Prisma.TurnoGetPayload<{ include: typeof turnoComprobanteInclude }>;

/**
 * Comprobante (especificación de datos): N.º turno, nombre del cliente, patente, servicio,
 * fecha (dd/mm/aaaa), hora (HH:mm), estado (Confirmado, Reprogramado, Cancelado),
 * motivo (solo si es cancelación) y dirección del local.
 */
export async function comprobante(turno: TurnoComprobante, tipo?: TipoNotificacion) {
  const local = await configuracion.obtener();
  const estado =
    tipo && tipo !== "RECORDATORIO"
      ? ETIQUETA_ESTADO[tipo]
      : turno.estado === "CANCELADO"
        ? "Cancelado"
        : turno.estado === "A_REPROGRAMAR"
          ? "A reprogramar"
          : turno.reprogramado
            ? "Reprogramado"
            : "Confirmado";
  return {
    numero: turno.id,
    cliente: `${turno.cliente.nombre} ${turno.cliente.apellido}`,
    patente: turno.vehiculo.patente,
    servicio: turno.servicio.nombre,
    fecha: turno.fecha,
    hora: turno.hora,
    duracionMin: turno.duracionMin,
    precio: num(turno.precio),
    estado,
    motivo: turno.estado === "CANCELADO" ? turno.motivoCancelacion : null,
    local: { nombre: local.nombre, direccion: local.direccion, telefono: local.telefono },
  };
}

function textoCorreo(c: Awaited<ReturnType<typeof comprobante>>, tipo: TipoNotificacion) {
  const saludo = `Hola ${c.cliente.split(" ")[0]},`;
  const intro: Record<string, string> = {
    CONFIRMADO: "Tu turno quedó confirmado. Estos son los datos:",
    REPROGRAMADO: "Tu turno fue reprogramado. Los nuevos datos son:",
    CANCELADO: "Tu turno fue cancelado.",
    A_REPROGRAMAR: "Por un cierre de agenda del local tu turno tiene que reprogramarse. Elegí un nuevo horario desde Mis turnos o comunicate con nosotros.",
    RECORDATORIO: "Te recordamos tu turno de mañana:",
  };
  return [
    saludo,
    "",
    intro[tipo] ?? "",
    "",
    `Turno #${c.numero} – ${c.estado}`,
    `Servicio: ${c.servicio}`,
    `Vehículo: ${c.patente}`,
    `Fecha: ${fechaDMA(c.fecha)}  Hora: ${c.hora} hs`,
    ...(c.motivo ? [`Motivo: ${c.motivo}`] : []),
    "",
    `${c.local.nombre} · ${c.local.direccion} · Tel. ${c.local.telefono}`,
    `Comprobante: ${URL_FRONTEND}/turnos/${c.numero}/comprobante`,
  ].join("\n");
}

/** CU-AGE-05: genera el comprobante y notifica al cliente. Nunca hace fallar la operación del turno. */
export async function notificarTurno(turnoId: number, tipo: TipoNotificacion) {
  try {
    const turno = await prisma.turno.findUnique({ where: { id: turnoId }, include: turnoComprobanteInclude });
    if (!turno) return null;
    const c = await comprobante(turno, tipo);
    return await registrarYEnviar({
      tipo,
      destinatario: turno.cliente.email,
      asunto: `Turno #${turno.id} – ${c.estado}`, // Asunto: "Turno #N.º – Estado"
      cuerpo: textoCorreo(c, tipo),
      turnoId,
    });
  } catch (e) {
    console.error("[notificaciones]", e);
    return null;
  }
}

/** A1: reintentos de los envíos que fallaron (hasta 3 intentos, cada 5 minutos). */
export async function procesarPendientes() {
  const pendientes = await prisma.notificacion.findMany({
    where: { resultado: "PENDIENTE", proximoIntento: { lte: new Date() } },
    take: 50,
  });
  let enviados = 0;
  for (const n of pendientes) {
    // Los correos de recuperación no se reintentan: su cuerpo real (con el código) no se guarda
    if (n.tipo === "RECUPERACION" || !n.destinatario) {
      await prisma.notificacion.update({ where: { id: n.id }, data: { resultado: "ERROR", proximoIntento: null } });
      continue;
    }
    const r = await enviarCorreo(n.destinatario, n.asunto, n.cuerpo);
    const intentos = n.intentos + 1;
    if (r.ok) {
      enviados++;
      await prisma.notificacion.update({
        where: { id: n.id },
        data: { resultado: "ENVIADO", intentos, fechaEnvio: new Date(), proximoIntento: null, observacion: observacionSimulada() ?? null },
      });
    } else {
      const agotado = intentos >= NOTIF_MAX_INTENTOS;
      await prisma.notificacion.update({
        where: { id: n.id },
        data: {
          intentos,
          observacion: r.error,
          resultado: agotado ? "ERROR" : "PENDIENTE",
          proximoIntento: agotado ? null : new Date(Date.now() + NOTIF_REINTENTO_MIN * 60_000),
        },
      });
    }
  }
  return { procesados: pendientes.length, enviados };
}

/** Recordatorio automático a los turnos confirmados de mañana que todavía no lo recibieron. */
export async function enviarRecordatorios() {
  const manana = sumarDias(hoyAR(), 1);
  const turnos = await prisma.turno.findMany({
    where: { fecha: manana, estado: "CONFIRMADO", recordatorioEnviado: false },
    select: { id: true },
  });
  for (const t of turnos) {
    await notificarTurno(t.id, "RECORDATORIO");
    await prisma.turno.update({ where: { id: t.id }, data: { recordatorioEnviado: true } });
  }
  return { fecha: manana, enviados: turnos.length };
}

/** Panel de notificaciones (Administrador): últimos envíos y totales por resultado. */
export async function listado(filtros: { resultado?: "PENDIENTE" | "ENVIADO" | "ERROR" | "OMITIDO" } = {}) {
  const [notificaciones, porResultado] = await Promise.all([
    prisma.notificacion.findMany({
      where: { resultado: filtros.resultado },
      orderBy: { createdAt: "desc" },
      take: 200,
      include: { turno: { select: { id: true, fecha: true, hora: true } } },
    }),
    prisma.notificacion.groupBy({ by: ["resultado"], _count: { _all: true } }),
  ]);
  const cuenta = (r: string) => porResultado.find((p) => p.resultado === r)?._count._all ?? 0;
  return {
    smtpConfigurado: correoConfigurado,
    totales: { enviados: cuenta("ENVIADO"), pendientes: cuenta("PENDIENTE"), errores: cuenta("ERROR"), omitidos: cuenta("OMITIDO") },
    notificaciones,
  };
}
