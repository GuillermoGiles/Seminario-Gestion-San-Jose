import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Modal, Spinner } from 'react-bootstrap';
import { FiAlertTriangle, FiCalendar, FiCheckCircle, FiClock, FiMinusCircle, FiPlayCircle, FiRefreshCw, FiXCircle } from 'react-icons/fi';
import type { EstadoTurno, Notificacion, TurnoAfectado } from '../types';
import { fecha, TEXTO_ESTADO } from '../utils/formato';
import { Grilla } from './Grilla';

const ESTADO: Record<EstadoTurno, { clase: string; icono: ReactNode }> = {
  CONFIRMADO: { clase: 'estado-confirmado', icono: <FiCalendar aria-hidden /> },
  EN_CURSO: { clase: 'estado-proceso', icono: <FiPlayCircle aria-hidden /> },
  REALIZADO: { clase: 'estado-completado', icono: <FiCheckCircle aria-hidden /> },
  CANCELADO: { clase: 'estado-cancelado', icono: <FiXCircle aria-hidden /> },
  A_REPROGRAMAR: { clase: 'estado-pendiente', icono: <FiRefreshCw aria-hidden /> },
};

/** Estado del turno: etiqueta con ícono (CU-AGE-03). */
export function EstadoTurnoBadge({ estado }: { estado: EstadoTurno }) {
  const e = ESTADO[estado];
  return <span className={`estado ${e.clase}`}>{e.icono} {TEXTO_ESTADO[estado]}</span>;
}

/** Etiqueta Activo / Inactivo. */
export function EtiquetaActivo({ activo, textos = ['Activo', 'Inactivo'] }: { activo: boolean; textos?: [string, string] }) {
  return activo ? (
    <span className="estado estado-confirmado"><FiCheckCircle aria-hidden /> {textos[0]}</span>
  ) : (
    <span className="estado estado-sin-datos"><FiXCircle aria-hidden /> {textos[1]}</span>
  );
}

/** Etiqueta de alerta (bajo umbral, pendiente, etc.). */
export function EtiquetaAlerta({ children, tipo = 'aviso' }: { children: ReactNode; tipo?: 'aviso' | 'peligro' }) {
  return (
    <span className={`estado ${tipo === 'peligro' ? 'estado-vencido' : 'estado-pendiente'}`}>
      <FiAlertTriangle aria-hidden /> {children}
    </span>
  );
}

export function Patente({ patente, a }: { patente: string; a?: string }) {
  return a ? <Link to={a} className="patente text-decoration-none">{patente}</Link> : <span className="patente">{patente}</span>;
}

export function Kpi({ etiqueta, valor, nota, icono, a }: { etiqueta: string; valor: ReactNode; nota?: ReactNode; icono?: ReactNode; a?: string }) {
  const contenido = (
    <div className="kpi h-100">
      <div className="d-flex justify-content-between align-items-start">
        <span className="kpi-label">{etiqueta}</span>
        {icono && <span className="text-muted">{icono}</span>}
      </div>
      <div className="kpi-value">{valor}</div>
      {nota && <div className="kpi-note">{nota}</div>}
    </div>
  );
  return a ? <Link to={a} className="text-decoration-none text-reset d-block h-100 kpi-link">{contenido}</Link> : contenido;
}

export function BotonCarga({ cargando, children, className = 'btn-sgi', ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { cargando?: boolean }) {
  return (
    <button className={className} disabled={cargando || props.disabled} {...props}>
      {cargando && <Spinner size="sm" animation="border" className="me-1" />}
      {children}
    </button>
  );
}

/** Lista de turnos afectados (confirmaciones de CU-CLI-06, CU-AGE-06, CU-REP-05). */
export function TablaTurnosAfectados({ turnos }: { turnos: TurnoAfectado[] }) {
  return (
    <Grilla
      titulo="Turnos afectados"
      porPagina={5}
      clave={(t) => t.id}
      filas={turnos}
      columnas={[
        { titulo: 'N.º', celda: (t) => `#${t.id}` },
        { titulo: 'Fecha', celda: (t) => fecha(t.fecha), orden: (t) => t.fecha },
        { titulo: 'Hora', celda: (t) => t.hora },
        ...(turnos.some((t) => t.cliente) ? [{ titulo: 'Cliente', celda: (t: TurnoAfectado) => t.cliente ?? '—' }] : []),
        ...(turnos.some((t) => t.patente) ? [{ titulo: 'Patente', celda: (t: TurnoAfectado) => (t.patente ? <Patente patente={t.patente} /> : '—') }] : []),
        { titulo: 'Servicio', celda: (t) => (typeof t.servicio === 'string' ? t.servicio : t.servicio.nombre) },
      ]}
    />
  );
}

/** Modal de confirmación cuando la API pide confirmar una operación (respuesta 409 con código). */
export function ModalConfirmacion({
  abierto, titulo, mensaje, children, textoConfirmar = 'Confirmar', peligro = false, cargando = false, onConfirmar, onCancelar,
}: {
  abierto: boolean; titulo: string; mensaje?: ReactNode; children?: ReactNode; textoConfirmar?: string; peligro?: boolean;
  cargando?: boolean; onConfirmar: () => void; onCancelar: () => void;
}) {
  return (
    <Modal show={abierto} onHide={onCancelar} centered size={children ? 'lg' : undefined}>
      <Modal.Header closeButton>
        <Modal.Title className="d-flex align-items-center gap-2 fs-5">
          <FiAlertTriangle className={peligro ? 'text-danger' : 'text-warning'} aria-hidden /> {titulo}
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {mensaje && <p className="mb-3">{mensaje}</p>}
        {children}
      </Modal.Body>
      <Modal.Footer>
        <button type="button" className="btn-sgi-ghost" onClick={onCancelar}>Cancelar</button>
        <BotonCarga type="button" className={peligro ? 'btn-sgi-danger' : 'btn-sgi'} cargando={cargando} onClick={onConfirmar}>
          {textoConfirmar}
        </BotonCarga>
      </Modal.Footer>
    </Modal>
  );
}

export function SinDatos({ children = 'Sin resultados' }: { children?: ReactNode }) {
  return (
    <div className="text-center text-muted py-5">
      <FiClock size={28} className="mb-2 opacity-50" aria-hidden />
      <div>{children}</div>
    </div>
  );
}

/** Resultado del envío de una notificación (CU-AGE-05). */
export function ResultadoNotificacion({ resultado }: { resultado: Notificacion['resultado'] }) {
  const m = {
    ENVIADO: ['estado-completado', <FiCheckCircle key="i" aria-hidden />, 'Enviado'],
    PENDIENTE: ['estado-proceso', <FiClock key="i" aria-hidden />, 'Pendiente (reintento)'],
    ERROR: ['estado-vencido', <FiAlertTriangle key="i" aria-hidden />, 'Error'],
    OMITIDO: ['estado-sin-datos', <FiMinusCircle key="i" aria-hidden />, 'Omitido (sin correo)'],
  } as const;
  const [clase, icono, texto] = m[resultado];
  return <span className={`estado ${clase}`}>{icono} {texto}</span>;
}
