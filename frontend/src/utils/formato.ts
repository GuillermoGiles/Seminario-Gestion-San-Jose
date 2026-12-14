import type { EstadoTurno, TipoVehiculo, Unidad } from '../types';
import { ApiError } from '../services/api';

const ZONA = 'America/Argentina/Buenos_Aires';

/** Fecha de hoy en Argentina, AAAA-MM-DD (la que usa la API). */
export function hoyAR(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

/** Hora actual en Argentina, HH:mm. */
export function horaActualAR(): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: ZONA, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
}

/** V-09 / RN-08: "2026-11-24" → "24/11/2026". También acepta ISO con hora. */
export function fecha(valor: string | null | undefined): string {
  if (!valor) return '—';
  if (/^\d{4}-\d{2}-\d{2}$/.test(valor)) return `${valor.slice(8, 10)}/${valor.slice(5, 7)}/${valor.slice(0, 4)}`;
  return new Date(valor).toLocaleDateString('es-AR', { timeZone: ZONA, day: '2-digit', month: '2-digit', year: 'numeric' });
}

/** ISO → "24/11/2026 14:35" */
export function fechaHora(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return `${fecha(iso)} ${d.toLocaleTimeString('es-AR', { timeZone: ZONA, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}`;
}

/** "2026-11-24" → "martes 24/11" */
export function diaYFecha(valor: string): string {
  const d = new Date(`${valor}T12:00:00Z`);
  const dia = d.toLocaleDateString('es-AR', { weekday: 'long', timeZone: 'UTC' });
  return `${dia} ${valor.slice(8, 10)}/${valor.slice(5, 7)}`;
}

/** V-11: $ 1.234,56 */
export function pesos(monto: number | null | undefined): string {
  if (monto === null || monto === undefined) return '—';
  return `$ ${Number(monto).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** V-08: 123.456 km */
export function km(valor: number | null | undefined): string {
  if (valor === null || valor === undefined) return '—';
  return `${valor.toLocaleString('es-AR')} km`;
}

/** Decimal con dos dígitos: 12,50 */
export function decimal(valor: number | null | undefined): string {
  if (valor === null || valor === undefined) return '—';
  return Number(valor).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** V-05: "ab 123-cd" → "AB123CD" */
export function normalizarPatente(patente: string): string {
  return patente.replace(/[\s-]/g, '').toUpperCase();
}

/** "Apellido, Nombre" */
export function apellidoNombre(p: { nombre: string; apellido: string } | null | undefined): string {
  return p ? `${p.apellido}, ${p.nombre}` : '—';
}

export function iniciales(nombre: string, apellido = ''): string {
  return `${nombre[0] ?? ''}${apellido[0] ?? ''}`.toUpperCase();
}

export function sumarDias(f: string, dias: number): string {
  const d = new Date(`${f}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Lunes de la semana de una fecha. */
export function lunesDe(f: string): string {
  const dia = new Date(`${f}T12:00:00Z`).getUTCDay();
  return sumarDias(f, dia === 0 ? -6 : 1 - dia);
}

export function mensajeDeError(err: unknown, porDefecto = 'Ocurrió un error inesperado'): string {
  return err instanceof Error ? err.message : porDefecto;
}

/** Datos extra de un error de la API (409 con "codigo", "turnos", "campo", etc.). */
export function datosDeError<T = Record<string, unknown>>(err: unknown): (T & { error?: string; codigo?: string; campo?: string }) | null {
  return err instanceof ApiError && err.data && typeof err.data === 'object' ? (err.data as T & { error?: string }) : null;
}

export const TEXTO_ESTADO: Record<EstadoTurno, string> = {
  CONFIRMADO: 'Confirmado',
  EN_CURSO: 'En curso',
  REALIZADO: 'Realizado',
  CANCELADO: 'Cancelado',
  A_REPROGRAMAR: 'A reprogramar',
};

export const TEXTO_TIPO_VEHICULO: Record<TipoVehiculo, string> = {
  AUTO: 'Auto',
  CAMIONETA: 'Camioneta',
  UTILITARIO: 'Utilitario',
  MOTO: 'Moto',
  OTRO: 'Otro',
};

export const TEXTO_UNIDAD: Record<Unidad, string> = { L: 'L', UNIDAD: 'u.', KG: 'kg' };

/** Los insumos por unidad (filtros, etc.) se cuentan con enteros; litros y kilos admiten 2 decimales. */
export const esEntera = (u: Unidad) => u === 'UNIDAD';

/** Paso de los campos numéricos de cantidad: 1 por unidad, 0,01 en litros y kilos. */
export const pasoCantidad = (u: Unidad) => (esEntera(u) ? '1' : '0.01');

/** Número sin la unidad: entero por unidad ("3"), con 2 decimales en litros y kilos ("4,50"). */
export function numeroSegunUnidad(valor: number | string, unidad: Unidad): string {
  const n = Number(valor);
  return esEntera(unidad) && Number.isInteger(n) ? n.toLocaleString('es-AR') : decimal(n);
}

/** Cantidad con su unidad: "3 u." (por unidad, sin decimales) o "4,50 L". */
export function cantidad(valor: number | string, unidad: Unidad): string {
  return `${numeroSegunUnidad(valor, unidad)} ${TEXTO_UNIDAD[unidad]}`;
}

/** "Cambio de aceite + Lavado básico": servicios de un turno. */
export function nombresServicios(servicios: { servicio: { nombre: string } }[] | undefined): string {
  return (servicios ?? []).map((s) => s.servicio.nombre).join(' + ');
}

export const TEXTO_ROL = { ADMIN: 'Administrador', EMPLEADO: 'Empleado', CLIENTE: 'Cliente' } as const;

export const DIAS_SEMANA = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
export const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

export const TEXTO_NOTIFICACION: Record<string, string> = {
  CONFIRMADO: 'Confirmación',
  REPROGRAMADO: 'Reprogramación',
  CANCELADO: 'Cancelación',
  A_REPROGRAMAR: 'A reprogramar',
  RECORDATORIO: 'Recordatorio',
  RECUPERACION: 'Recuperación de contraseña',
};

/** Rango máximo: 12 meses. */
export function validarRango(desde: string, hasta: string): string | null {
  if (!desde || !hasta) return 'Indicá las fechas desde y hasta';
  if (desde > hasta) return 'La fecha desde debe ser anterior o igual a la fecha hasta';
  const d = new Date(`${desde}T12:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() + 1);
  if (hasta > d.toISOString().slice(0, 10)) return 'El rango no puede superar los 12 meses';
  return null;
}
