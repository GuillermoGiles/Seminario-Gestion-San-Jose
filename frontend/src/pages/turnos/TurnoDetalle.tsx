import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Alert, Col, Row } from 'react-bootstrap';
import { FiClipboard, FiFileText, FiRefreshCw, FiXCircle } from 'react-icons/fi';
import { EncabezadoPagina } from '../../components/Formulario';
import { Grilla } from '../../components/Grilla';
import { Cargando, ErrorCarga } from '../../components/Estado';
import { EstadoTurnoBadge, Patente, ResultadoNotificacion } from '../../components/Ui';
import { useFetch } from '../../hooks/useFetch';
import { useAuth } from '../../hooks/useAuth';
import { apellidoNombre, diaYFecha, fechaHora, nombresServicios, pesos, TEXTO_NOTIFICACION } from '../../utils/formato';
import type { Turno } from '../../types';
import { ModalCancelar } from './AccionesTurno';

const CANAL = { WEB: 'Web', TELEFONO: 'Teléfono', PRESENCIAL: 'Presencial' };

/** Detalle del turno con el historial de notificaciones (CU-AGE-05 paso 3). */
export function TurnoDetalle() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { tieneRol } = useAuth();
  const esCliente = tieneRol('CLIENTE');
  const esAdmin = tieneRol('ADMIN', 'EMPLEADO'); // personal del local
  const { data: t, loading, error, recargar } = useFetch<Turno>(`/turnos/${id}`);
  const [cancelando, setCancelando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  if (loading && !t) return <Cargando />;
  if (error || !t) return <div className="page"><ErrorCarga mensaje={error ?? 'Turno no encontrado'} /></div>;

  return (
    <div className="page">
      <EncabezadoPagina
        eyebrow={`TURNO #${t.id}`}
        titulo={nombresServicios(t.servicios)}
        texto={<><span className="text-capitalize">{diaYFecha(t.fecha)}</span> · {t.hora} hs · <EstadoTurnoBadge estado={t.estado} /></>}
        acciones={
          <>
            <Link to={`/turnos/${t.id}/comprobante`} className="btn-sgi-outline"><FiFileText /> Comprobante</Link>
            {!esCliente && ['CONFIRMADO', 'EN_CURSO'].includes(t.estado) && (
              <Link to={`/servicios-realizados/nuevo?vehiculoId=${t.vehiculo.id}&turnoId=${t.id}`} className="btn-sgi-outline"><FiClipboard /> Registrar servicio</Link>
            )}
            {t.puedeReprogramar && (esCliente || esAdmin) && <button type="button" className="btn-sgi-outline" onClick={() => navigate(`/turnos/${t.id}/reprogramar`)}><FiRefreshCw /> Reprogramar</button>}
            {t.puedeCancelar && (esCliente || esAdmin) && <button type="button" className="btn-sgi-danger btn-sgi-ghost" onClick={() => setCancelando(true)}><FiXCircle /> Cancelar</button>}
          </>
        }
      />
      {aviso && <Alert variant="success">{aviso}</Alert>}
      {t.estado === 'A_REPROGRAMAR' && <Alert variant="warning">El local cerró la agenda en ese horario. El turno debe reprogramarse.</Alert>}
      {t.fueraDePlazo && <Alert variant="info">Faltan menos horas que el mínimo permitido para modificar el turno. Comunicate con el local.</Alert>}

      <Row className="g-3 mb-3">
        <Col md={6}>
          <div className="card-sgi h-100">
            <div className="card-sgi-header"><h5>Datos del turno</h5></div>
            <div className="card-sgi-body">
              <dl className="mb-0">
                <dt className="small text-muted">Vehículo</dt>
                <dd><Patente patente={t.vehiculo.patente} a={`/vehiculos/${t.vehiculo.id}`} /> {t.vehiculo.marca} {t.vehiculo.modelo}</dd>
                <dt className="small text-muted">Duración</dt><dd>{t.duracionMin} min</dd>
                <dt className="small text-muted">Precio pactado</dt><dd>{pesos(t.precio)}</dd>
                <dt className="small text-muted">Canal</dt><dd>{CANAL[t.canal]}{t.reprogramado ? ' · Reprogramado' : ''}</dd>
                <dt className="small text-muted">Observaciones</dt><dd>{t.observaciones || '—'}</dd>
                {t.motivoCancelacion && <><dt className="small text-muted">Motivo de cancelación</dt><dd className="mb-0">{t.motivoCancelacion}</dd></>}
              </dl>
            </div>
          </div>
        </Col>
        <Col md={6}>
          <div className="card-sgi h-100">
            <div className="card-sgi-header"><h5>Cliente</h5></div>
            <div className="card-sgi-body">
              <div className="fw-bold fs-5">{esCliente ? apellidoNombre(t.cliente) : <Link to={`/clientes/${t.cliente.id}`}>{apellidoNombre(t.cliente)}</Link>}</div>
              <div className="text-muted">DNI {t.cliente.dni}</div>
              <div>{t.cliente.telefono}</div>
              <div className="text-break">{t.cliente.email}</div>
            </div>
          </div>
        </Col>
      </Row>

      <div className="card-sgi">
        <div className="card-sgi-header"><h5>Notificaciones enviadas</h5></div>
        <Grilla
          titulo="Notificaciones del turno"
          filas={t.notificaciones ?? []}
          clave={(n) => n.id}
          vacio="Sin notificaciones"
          columnas={[
            { titulo: 'Fecha', celda: (n) => fechaHora(n.createdAt) },
            { titulo: 'Tipo', celda: (n) => TEXTO_NOTIFICACION[n.tipo] ?? n.tipo },
            { titulo: 'Resultado', celda: (n) => <ResultadoNotificacion resultado={n.resultado} /> },
            { titulo: 'Intentos', celda: (n) => n.intentos, ocultarMovil: true },
            { titulo: 'Observación', celda: (n) => n.observacion ?? '—', ocultarMovil: true },
          ]}
        />
      </div>

      {cancelando && (
        <ModalCancelar
          turno={t}
          onCerrar={() => setCancelando(false)}
          onHecho={() => { setCancelando(false); setAviso('Turno cancelado. Se envió el aviso por correo.'); recargar(); }}
        />
      )}
    </div>
  );
}
