import type { Prisma, TipoNotificacion } from "@prisma/client";
import { prisma, num } from "../config/prisma";
import { correoConfigurado, obtenerTransporter, remitente } from "../config/mail";
import { NOTIF_MAX_INTENTOS, NOTIF_REINTENTO_MIN, RECORDATORIO_HORAS, RECORDATORIO_MARGEN_HORAS } from "../config/negocio";
import { URL_FRONTEND } from "../config/env";
import { fechaDMA, horasHasta, hoyAR, instanteAR, sumarDias } from "../utils/fechas";
import { nombresServicios, serviciosDelTurno } from "../utils/turnoServicios";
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
  servicios: serviciosDelTurno,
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
    servicio: nombresServicios(turno.servicios),
    servicios: turno.servicios.map((s) => ({ nombre: s.servicio.nombre, duracionMin: s.duracionMin, precio: num(s.precio) })),
    fecha: turno.fecha,
    hora: turno.hora,
    duracionMin: turno.duracionMin,
    precio: num(turno.precio),
    estado,
    motivo: turno.estado === "CANCELADO" ? turno.motivoCancelacion : null,
    local: { nombre: local.nombre, direccion: local.direccion, telefono: local.telefono },
    anticipacionCancelHoras: local.anticipacionMinCancelHoras,
  };
}

/** Fecha y hora límite para cancelar o reprogramar online (RN-02), en texto "dd/mm/aaaa a las HH:mm hs". */
function limiteCancelacion(fecha: string, hora: string, horas: number) {
  const limite = new Date(instanteAR(fecha, hora).getTime() - horas * 3_600_000);
  const partes = new Intl.DateTimeFormat("es-AR", {
    timeZone: "America/Argentina/Buenos_Aires",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(limite);
  const p = (t: string) => partes.find((x) => x.type === t)?.value ?? "";
  return `${p("day")}/${p("month")}/${p("year")} a las ${p("hour")}:${p("minute")} hs`;
}

function textoCorreo(c: Awaited<ReturnType<typeof comprobante>>, tipo: TipoNotificacion) {
  const saludo = `Hola ${c.cliente.split(" ")[0]},`;
  const intro: Record<string, string> = {
    CONFIRMADO: "Tu turno quedó confirmado. Estos son los datos:",
    REPROGRAMADO: "Tu turno fue reprogramado. Los nuevos datos son:",
    CANCELADO: "Tu turno fue cancelado.",
    A_REPROGRAMAR: "Por un cierre de agenda del local tu turno tiene que reprogramarse. Elegí un nuevo horario desde Mis turnos o comunicate con nosotros.",
    RECORDATORIO: "Te recordamos que tenés un turno en los próximos días:",
  };
  const cierre: string[] = [];
  if (tipo === "RECORDATORIO") {
    cierre.push(
      c.anticipacionCancelHoras > 0
        ? `Si no podés venir, cancelalo o reprogramalo desde "Mis turnos" antes del ${limiteCancelacion(c.fecha, c.hora, c.anticipacionCancelHoras)}. Después de ese momento comunicate con el local.`
        : `Si no podés venir, cancelalo o reprogramalo desde "Mis turnos".`,
      "",
    );
  } else if (tipo === "CONFIRMADO" || tipo === "REPROGRAMADO") {
    if (c.anticipacionCancelHoras > 0) {
      cierre.push(`Podés cancelar o reprogramar desde "Mis turnos" hasta ${c.anticipacionCancelHoras} h antes del turno.`, "");
    }
  }
  return [
    saludo,
    "",
    intro[tipo] ?? "",
    "",
    `Turno #${c.numero} – ${c.estado}`,
    c.servicios.length > 1 ? `Servicios: ${c.servicio}` : `Servicio: ${c.servicio}`,
    `Vehículo: ${c.patente}`,
    `Fecha: ${fechaDMA(c.fecha)}  Hora: ${c.hora} hs`,
    ...(c.motivo ? [`Motivo: ${c.motivo}`] : []),
    "",
    ...cierre,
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

/**
 * Recordatorio a los turnos confirmados que empiezan dentro de las próximas 72 h
 * (48 h + un margen de 24 h) y todavía no lo recibieron. Llega antes de que venza el plazo
 * para cancelar o reprogramar online (RN-02) y le indica al cliente hasta cuándo puede hacerlo.
 * Lo dispara la tarea programada (ver .github/workflows/cron.yml).
 */
export async function enviarRecordatorios() {
  const ventana = RECORDATORIO_HORAS + RECORDATORIO_MARGEN_HORAS;
  const hoy = hoyAR();
  const candidatos = await prisma.turno.findMany({
    where: { fecha: { gte: hoy, lte: sumarDias(hoy, Math.ceil(ventana / 24) + 1) }, estado: "CONFIRMADO", recordatorioEnviado: false },
    select: { id: true, fecha: true, hora: true },
  });
  const turnos = candidatos.filter((t) => {
    const h = horasHasta(t.fecha, t.hora);
    return h > 0 && h <= ventana;
  });
  for (const t of turnos) {
    // Se marca antes de enviar: si dos tareas corren a la vez, solo una lo manda
    const { count } = await prisma.turno.updateMany({ where: { id: t.id, recordatorioEnviado: false }, data: { recordatorioEnviado: true } });
    if (count) await notificarTurno(t.id, "RECORDATORIO");
  }
  return { horasAntes: RECORDATORIO_HORAS, enviados: turnos.length };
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
