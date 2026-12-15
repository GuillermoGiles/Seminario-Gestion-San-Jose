// Tipos de las respuestas de la API (Sistema de Gestión Integral San José)

export type Rol = 'CLIENTE' | 'EMPLEADO' | 'ADMIN';
export type EstadoTurno = 'CONFIRMADO' | 'EN_CURSO' | 'REALIZADO' | 'CANCELADO' | 'A_REPROGRAMAR';
export type TipoVehiculo = 'AUTO' | 'CAMIONETA' | 'UTILITARIO' | 'MOTO' | 'OTRO';
export type TipoServicio = 'SERVICIO' | 'COMBO';
export type Unidad = 'L' | 'UNIDAD' | 'KG';

export interface FichaClienteResumen {
  id: number;
  nombre: string;
  apellido: string;
  dni: string;
  telefono: string;
  email: string;
}

export interface Usuario {
  id: number;
  nombre: string;
  apellido: string;
  email: string;
  rol: Rol;
  legajo: string | null;
  debeCambiarPassword: boolean;
  debeCompletarFicha: boolean;
  cliente: FichaClienteResumen | null;
}

export interface Sesion {
  token: string;
  expiraEnMin: number;
  usuario: Usuario;
}

export interface UsuarioAdmin {
  id: number;
  nombre: string;
  apellido: string;
  email: string;
  rol: Rol;
  legajo: string | null;
  activo: boolean;
  debeCambiarPassword: boolean;
  bloqueadoHasta: string | null;
  createdAt: string;
}

export interface Vehiculo {
  id: number;
  patente: string;
  marca: string;
  modelo: string;
  anio: number;
  tipo: TipoVehiculo;
  km: number;
  observaciones: string | null;
  activo: boolean;
  motivoBaja: string | null;
  observacionBaja: string | null;
  fechaBaja: string | null;
  kmProximoService: number | null;
  fechaProximoService: string | null;
  clienteId: number;
  cliente?: FichaClienteResumen;
}

/** Un servicio dentro de un turno (un turno puede tener varios). */
export interface ServicioDeTurno {
  servicioId: number;
  precio: number | string;
  duracionMin: number;
  servicio: { id: number; nombre: string };
}

export interface TurnoResumen {
  id: number;
  fecha: string;
  hora: string;
  servicios: ServicioDeTurno[];
  vehiculo?: { id?: number; patente: string; marca?: string; modelo?: string };
  estado?: EstadoTurno;
}

export interface Cliente extends FichaClienteResumen {
  createdAt: string;
  usuarioId: number | null;
  tieneCuenta?: boolean;
  vehiculos: Vehiculo[];
  turnos?: (TurnoResumen & { estado: EstadoTurno })[];
  usuario?: { id: number; email: string; activo: boolean } | null;
}

export interface FichaVehiculo extends Vehiculo {
  cliente: FichaClienteResumen;
  totalServicios: number;
  ultimosServicios: { id: number; fecha: string; servicio: string; km: number; realizadoPor: string }[];
  turnosFuturos: TurnoResumen[];
}

export interface Turno {
  id: number;
  fecha: string;
  hora: string;
  duracionMin: number;
  estado: EstadoTurno;
  precio: number;
  canal: 'WEB' | 'TELEFONO' | 'PRESENCIAL';
  observaciones: string | null;
  motivoCancelacion: string | null;
  reprogramado: boolean;
  cliente: FichaClienteResumen;
  vehiculo: { id: number; patente: string; marca: string; modelo: string };
  servicios: ServicioDeTurno[];
  detalle: { id: number } | null;
  puedeCancelar?: boolean;
  puedeReprogramar?: boolean;
  fueraDePlazo?: boolean;
  notificaciones?: Notificacion[];
}

export interface Notificacion {
  id: number;
  tipo: string;
  destinatario?: string | null;
  asunto?: string;
  resultado: 'PENDIENTE' | 'ENVIADO' | 'ERROR' | 'OMITIDO';
  intentos: number;
  fechaEnvio: string | null;
  observacion: string | null;
  createdAt: string;
  turno?: { id: number; fecha: string; hora: string } | null;
}

export interface Franja {
  hora: string;
  estado: 'DISPONIBLE' | 'OCUPADO' | 'BLOQUEADO';
}

export interface Disponibilidad {
  servicios: { id: number; nombre: string; duracionMin: number }[];
  duracionMin: number;
  fecha: string;
  cerrado: boolean;
  franjas: Franja[];
  disponibles: number;
  sugerencias: { fecha: string; horarios: number }[];
}

export interface DiaMes {
  fecha: string;
  estado: 'FUERA_DE_RANGO' | 'CERRADO' | 'DISPONIBLE' | 'SIN_DISPONIBILIDAD';
  disponibles: number;
}

export interface Bloqueo {
  id: number;
  fechaDesde: string;
  fechaHasta: string;
  horaDesde: string | null;
  horaHasta: string | null;
  motivo: 'FERIADO' | 'MANTENIMIENTO' | 'OTRO';
  descripcion: string | null;
}

export interface InsumoRef {
  id: number;
  nombre: string;
  marca: string;
  unidad: Unidad;
  stockActual: number;
}

export interface Servicio {
  id: number;
  nombre: string;
  descripcion: string | null;
  tipo: TipoServicio;
  duracionMin: number;
  activo: boolean;
  /** Un turno admite un solo lavado (también contando el que trae un combo). */
  esLavado: boolean;
  precio: number | null;
  incluye: { servicioId: number; servicio: { id: number; nombre: string; esLavado: boolean } }[];
  insumos: { insumoId: number; cantidad: number; insumo: InsumoRef }[];
}

export interface Insumo extends InsumoRef {
  umbralMinimo: number;
  intervaloKm: number | null;
  intervaloMeses: number | null;
  activo: boolean;
  estado: 'OK' | 'BAJO_UMBRAL';
  pendienteRegularizacion: boolean;
}

export interface HorarioAtencion {
  diaSemana: number;
  abre: string | null;
  cierra: string | null;
  cerrado: boolean;
}

export interface Configuracion {
  nombre: string;
  direccion: string;
  telefono: string;
  emailContacto: string | null;
  horarios: HorarioAtencion[];
  capacidad: number;
  intervaloMin: 15 | 30 | 60;
  anticipacionMaxDias: number;
  anticipacionMinCancelHoras: number;
}

/** La seguridad (RN-05, RN-07) es fija en el código; la API informa solo la inactividad. */
export type ConfigPublica = Pick<
  Configuracion,
  'nombre' | 'direccion' | 'telefono' | 'emailContacto' | 'horarios' | 'anticipacionMaxDias' | 'anticipacionMinCancelHoras'
> & { inactividadMin: number };

/** Turno afectado que la API devuelve en las confirmaciones (409). */
export interface TurnoAfectado {
  id: number;
  fecha: string;
  hora: string;
  cliente?: string;
  patente?: string;
  servicio: string | { nombre: string };
}
