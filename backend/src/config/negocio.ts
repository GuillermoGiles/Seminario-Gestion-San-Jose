// Constantes del negocio que NO son parametrizables desde CU-REP-05.
// Los parámetros configurables (horarios, capacidad, anticipaciones, seguridad)
// viven en la tabla Configuracion (ver services/configuracion.service.ts).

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
  inactividadMin: 30, // RN-07
  intentosLogin: 5, // RN-05
  minutosBloqueo: 15, // RN-05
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

/** RN-06: código de recuperación de 6 dígitos con vigencia de 15 minutos. */
export const CODIGO_VIGENCIA_MIN = 15;
/** CU-AUT-04 A2: tras 5 códigos incorrectos consecutivos se bloquea el proceso 15 minutos. */
export const CODIGO_MAX_INTENTOS = 5;
export const CODIGO_BLOQUEO_MIN = 15;

/** CU-AGE-05 A1: reintenta hasta 3 veces, cada 5 minutos. */
export const NOTIF_MAX_INTENTOS = 3;
export const NOTIF_REINTENTO_MIN = 5;

/** CU-REP-02 A1: con menos de 30 turnos los indicadores pueden no ser representativos. */
export const MIN_TURNOS_REPRESENTATIVO = 30;
