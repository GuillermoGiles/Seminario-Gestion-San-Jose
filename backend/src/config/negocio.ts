// Constantes del negocio que NO son parametrizables desde CU-REP-05.
// Los parámetros configurables (horarios, capacidad, anticipaciones) viven en la
// tabla Configuracion (ver services/configuracion.service.ts).

/**
 * Seguridad (RN-05 y RN-07). Son políticas de seguridad del sistema, no del negocio:
 * quedan fijas en el código para que nadie (tampoco el administrador) pueda
 * debilitarlas desde la pantalla de Configuración. Cambiarlas requiere un deploy.
 */
export const SEGURIDAD = {
  inactividadMin: 30, // RN-07: la sesión vence tras 30 minutos sin actividad
  intentosLogin: 5, // RN-05: intentos fallidos antes del bloqueo temporal
  minutosBloqueo: 15, // RN-05: duración del bloqueo temporal de la cuenta
} as const;

/** Valores por defecto de la configuración general (CU-REP-05). */
export const CONFIG_POR_DEFECTO = {
  nombre: "Lavadero y Lubricentro San José",
  direccion: "Calle 7 N.º 1234, La Plata",
  telefono: "2214567890",
  emailContacto: "contacto@sanjose.test",
  capacidad: 2, // relevamiento: 2 empleados, ~2 vehículos a la vez
  intervaloMin: 30,
  anticipacionMaxDias: 60,
  anticipacionMinCancelHoras: 48, // RN-02
};

/** Relevamiento (Minuta N.º 1): lunes a viernes 8 a 17 h, sábados 8 a 12 h. */
export const HORARIOS_POR_DEFECTO: { diaSemana: number; abre: string | null; cierra: string | null; cerrado: boolean }[] = [
  { diaSemana: 0, abre: null, cierra: null, cerrado: true },
  { diaSemana: 1, abre: "08:00", cierra: "17:00", cerrado: false },
  { diaSemana: 2, abre: "08:00", cierra: "17:00", cerrado: false },
  { diaSemana: 3, abre: "08:00", cierra: "17:00", cerrado: false },
  { diaSemana: 4, abre: "08:00", cierra: "17:00", cerrado: false },
  { diaSemana: 5, abre: "08:00", cierra: "17:00", cerrado: false },
  { diaSemana: 6, abre: "08:00", cierra: "12:00", cerrado: false },
];

/** Intervalo del próximo service si ningún insumo usado define el suyo. */
export const SERVICE_CADA_KM = 10_000;
export const SERVICE_CADA_MESES = 6;
/** Margen para avisar que el service está cerca. */
export const AVISO_KM = 1_000;
export const AVISO_DIAS = 30;

/** RN-06: el enlace de recuperación de contraseña vence a los 30 minutos y es de un solo uso. */
export const ENLACE_RECUPERACION_VIGENCIA_MIN = 30;
/** No se manda más de un enlace por minuto a la misma cuenta (evita llenar la casilla). */
export const ENLACE_RECUPERACION_ESPERA_SEG = 60;

/**
 * Recordatorio previo al turno: sale antes de que venza el plazo de 48 h para cancelar o
 * reprogramar online (RN-02). El margen es amplio (entre 72 y 48 h antes) porque GitHub Actions
 * demora las tareas programadas: en la práctica corren cada varias horas, no cada 5 minutos.
 */
export const RECORDATORIO_HORAS = 48;
export const RECORDATORIO_MARGEN_HORAS = 24;

/** CU-AGE-05 A1: reintenta hasta 3 veces, cada 5 minutos. */
export const NOTIF_MAX_INTENTOS = 3;
export const NOTIF_REINTENTO_MIN = 5;

/** CU-REP-02 A1: con menos de 30 turnos los indicadores pueden no ser representativos. */
export const MIN_TURNOS_REPRESENTATIVO = 30;
