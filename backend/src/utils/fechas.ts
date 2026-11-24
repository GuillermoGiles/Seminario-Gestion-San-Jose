// El negocio está en La Plata: "hoy" se calcula en la hora de Argentina,
// no en la del servidor (en un deploy en la nube el servidor suele estar en UTC).
const ZONA = "America/Argentina/Buenos_Aires";

/** Fecha de hoy en Argentina con formato YYYY-MM-DD. */
export function hoyAR(base: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(base);
}

/** Suma (o resta) días a una fecha YYYY-MM-DD. */
export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Inicio y fin (exclusivo) de un día de Argentina, como Date para filtrar DateTime. */
export function rangoDelDia(fecha: string): { desde: Date; hasta: Date } {
  return {
    desde: new Date(`${fecha}T00:00:00-03:00`),
    hasta: new Date(`${sumarDias(fecha, 1)}T00:00:00-03:00`),
  };
}

/** Hora actual en Argentina con formato HH:MM. */
export function horaActualAR(base: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: ZONA,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(base);
}

/** ¿El día y horario ya pasaron (en hora de Argentina)? */
export function yaPaso(fecha: string, hora: string, base: Date = new Date()): boolean {
  const hoy = hoyAR(base);
  return fecha < hoy || (fecha === hoy && hora <= horaActualAR(base));
}

/** El taller atiende de lunes a sábado. */
export function esDomingo(fecha: string): boolean {
  return new Date(`${fecha}T12:00:00Z`).getUTCDay() === 0;
}

/** "08:30" → 510 (minutos desde la medianoche). */
export function aMinutos(hora: string): number {
  const [h, m] = hora.split(":").map(Number);
  return h * 60 + m;
}

/** 510 → "08:30" */
export function aHora(minutos: number): string {
  return `${String(Math.floor(minutos / 60)).padStart(2, "0")}:${String(minutos % 60).padStart(2, "0")}`;
}

/** Día de la semana de una fecha AAAA-MM-DD (0 = domingo … 6 = sábado). */
export function diaSemana(fecha: string): number {
  return new Date(`${fecha}T12:00:00Z`).getUTCDay();
}

/** Instante (Date) de una fecha y hora de Argentina. */
export function instanteAR(fecha: string, hora: string): Date {
  return new Date(`${fecha}T${hora}:00-03:00`);
}

/** Horas que faltan (pueden ser negativas) hasta un turno. RN-02. */
export function horasHasta(fecha: string, hora: string, base: Date = new Date()): number {
  return (instanteAR(fecha, hora).getTime() - base.getTime()) / 3_600_000;
}

/** Suma meses a una fecha AAAA-MM-DD. */
export function sumarMeses(fecha: string, meses: number): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + meses);
  return d.toISOString().slice(0, 10);
}

/** Días entre dos fechas AAAA-MM-DD (b - a). */
export function diasEntre(a: string, b: string): number {
  return Math.round((new Date(`${b}T12:00:00Z`).getTime() - new Date(`${a}T12:00:00Z`).getTime()) / 86_400_000);
}

/** Cantidad de días de un mes ("2026-11" → 30). */
export function diasDelMes(anio: number, mes: number): number {
  return new Date(Date.UTC(anio, mes, 0)).getUTCDate();
}

/** "2026-11-24" → "24/11/2026" (formato de salida de V-09). */
export function fechaDMA(fecha: string): string {
  return `${fecha.slice(8, 10)}/${fecha.slice(5, 7)}/${fecha.slice(0, 4)}`;
}
