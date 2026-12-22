import { enviarRecordatorios, procesarPendientes } from "./notificacion.service";

/**
 * Tareas programadas: reintentos de notificaciones (CU-AGE-05 A1: hasta 3 intentos cada
 * 5 minutos) y recordatorios previos al turno. En Vercel las dispara un workflow de
 * GitHub Actions contra /api/cron/tareas; en local, un setInterval.
 */
export async function ejecutarTareas() {
  const reintentos = await procesarPendientes();
  const recordatorios = await enviarRecordatorios();
  return { reintentos, recordatorios, ejecutado: new Date().toISOString() };
}
